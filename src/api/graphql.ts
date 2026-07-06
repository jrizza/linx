/**
 * Typed Linear GraphQL client (LNX-02).
 *
 * Normalizes transport, auth, rate-limit, and GraphQL-level errors into the
 * shared CliError taxonomy. A 200 response carrying `errors` is a failure.
 * Rate-limit headers are parsed on every response so a scheduler can budget
 * calls. Operations are hand-typed for now; schema codegen with a deprecation
 * guard is tracked as LNX-09.
 */
import { CliError, EXIT } from "../exit-codes.js";

const LINEAR_ENDPOINT = "https://api.linear.app/graphql";

export interface RateLimitInfo {
  limit?: number;
  remaining?: number;
  /** Unix epoch (ms) when the request budget resets. */
  resetAt?: number;
}

export interface GraphQLResult<T> {
  data: T;
  rateLimit: RateLimitInfo;
}

type FetchLike = (
  url: string,
  init: {
    method: string;
    headers: Record<string, string>;
    body: string;
  },
) => Promise<{
  status: number;
  headers: { get(name: string): string | null };
  json(): Promise<unknown>;
  text(): Promise<string>;
}>;

export class LinearClient {
  #token: string;
  #fetch: FetchLike;
  /** Last rate-limit reading, for budget-aware callers. */
  lastRateLimit: RateLimitInfo = {};

  constructor(token: string, fetchImpl: FetchLike = fetch as unknown as FetchLike) {
    this.#token = token;
    this.#fetch = fetchImpl;
  }

  async request<T>(
    query: string,
    variables: Record<string, unknown> = {},
  ): Promise<GraphQLResult<T>> {
    let res: Awaited<ReturnType<FetchLike>>;
    try {
      res = await this.#fetch(LINEAR_ENDPOINT, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          // Linear accepts the personal API key directly in Authorization;
          // OAuth access tokens use the Bearer scheme (LNX-01 follow-up).
          authorization: this.#token.startsWith("lin_oauth_")
            ? `Bearer ${this.#token}`
            : this.#token,
        },
        body: JSON.stringify({ query, variables }),
      });
    } catch (err) {
      throw new CliError(
        `network error reaching Linear: ${err instanceof Error ? err.message : String(err)}`,
        EXIT.TRANSPORT,
      );
    }

    const rateLimit = parseRateLimit(res.headers);
    this.lastRateLimit = rateLimit;

    if (res.status === 400) {
      const body = await res.text();
      throw new CliError(`Linear rejected the request (400): ${truncate(body)}`, EXIT.VALIDATION);
    }
    if (res.status === 401 || res.status === 403) {
      throw new CliError(
        "Linear rejected the credentials — check LINEAR_API_KEY or `linx auth login`",
        EXIT.AUTH,
      );
    }
    if (res.status === 429) {
      const reset = rateLimit.resetAt
        ? ` (resets ${new Date(rateLimit.resetAt).toISOString()})`
        : "";
      throw new CliError(`Linear rate limit exhausted${reset}`, EXIT.TRANSPORT);
    }
    if (res.status >= 500) {
      throw new CliError(`Linear server error (${res.status})`, EXIT.TRANSPORT);
    }

    const payload = (await res.json()) as {
      data?: T;
      errors?: Array<{ message: string; extensions?: { code?: string } }>;
    };

    if (payload.errors?.length) {
      const authError = payload.errors.some(
        (e) => e.extensions?.code === "AUTHENTICATION_ERROR",
      );
      const messages = payload.errors.map((e) => e.message).join("; ");
      throw new CliError(
        `Linear GraphQL error: ${messages}`,
        authError ? EXIT.AUTH : EXIT.ERROR,
      );
    }
    if (payload.data === undefined || payload.data === null) {
      throw new CliError("Linear returned an empty response body", EXIT.TRANSPORT);
    }
    return { data: payload.data, rateLimit };
  }
}

export function parseRateLimit(headers: { get(name: string): string | null }): RateLimitInfo {
  const num = (name: string): number | undefined => {
    const raw = headers.get(name);
    if (raw === null) return undefined;
    const n = Number(raw);
    return Number.isFinite(n) ? n : undefined;
  };
  const reset = num("x-ratelimit-requests-reset");
  return {
    limit: num("x-ratelimit-requests-limit"),
    remaining: num("x-ratelimit-requests-remaining"),
    // Linear documents reset as a unix timestamp in milliseconds.
    resetAt: reset,
  };
}

function truncate(s: string, max = 200): string {
  return s.length > max ? s.slice(0, max) + "…" : s;
}
