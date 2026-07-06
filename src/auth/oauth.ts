/**
 * Linear OAuth2 authorization-code flow (completes LNX-01).
 *
 * A local loopback server receives the redirect; the state parameter is
 * random and strictly checked; the client secret comes from the
 * LINEAR_OAUTH_CLIENT_SECRET env var, never a flag.
 */
import { randomBytes } from "node:crypto";
import { createServer, type Server } from "node:http";
import { CliError, EXIT } from "../exit-codes.js";

const AUTHORIZE_URL = "https://linear.app/oauth/authorize";
const TOKEN_URL = "https://api.linear.app/oauth/token";

export interface OAuthConfig {
  clientId: string;
  clientSecret: string;
  redirectUri: string;
  scope?: string;
}

export function buildAuthorizeUrl(cfg: OAuthConfig, state: string): string {
  const params = new URLSearchParams({
    client_id: cfg.clientId,
    redirect_uri: cfg.redirectUri,
    response_type: "code",
    scope: cfg.scope ?? "read,write",
    state,
  });
  return `${AUTHORIZE_URL}?${params}`;
}

export function newState(): string {
  return randomBytes(16).toString("hex");
}

type FetchLike = (
  url: string,
  init: { method: string; headers: Record<string, string>; body: string },
) => Promise<{ status: number; json(): Promise<unknown> }>;

export async function exchangeCode(
  cfg: OAuthConfig,
  code: string,
  fetchImpl: FetchLike = fetch as unknown as FetchLike,
): Promise<{ accessToken: string; scope: string }> {
  const res = await fetchImpl(TOKEN_URL, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: cfg.clientId,
      client_secret: cfg.clientSecret,
      redirect_uri: cfg.redirectUri,
      grant_type: "authorization_code",
    }).toString(),
  });
  if (res.status !== 200) {
    throw new CliError(`OAuth token exchange failed (${res.status})`, EXIT.AUTH);
  }
  const body = (await res.json()) as { access_token?: string; scope?: string };
  if (!body.access_token) {
    throw new CliError("OAuth token exchange returned no access_token", EXIT.AUTH);
  }
  return { accessToken: body.access_token, scope: body.scope ?? "" };
}

/**
 * One-shot loopback callback server: resolves with the code once a request
 * with the matching state arrives; requests with a wrong state get 400 and
 * are ignored (CSRF protection).
 */
export function awaitCallback(
  server: Server,
  expectedState: string,
): Promise<string> {
  return new Promise((resolve) => {
    server.on("request", (req, res) => {
      const url = new URL(req.url ?? "/", "http://localhost");
      if (url.pathname !== "/callback") {
        res.writeHead(404).end();
        return;
      }
      const state = url.searchParams.get("state");
      const code = url.searchParams.get("code");
      if (state !== expectedState || !code) {
        res.writeHead(400).end("state mismatch");
        return;
      }
      res.writeHead(200, { "content-type": "text/plain" });
      res.end("linx: authorization received — you can close this tab.");
      resolve(code);
    });
  });
}

export function createLoopbackServer(): Server {
  return createServer();
}
