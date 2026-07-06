/**
 * Shared exit-code contract (see workspace CLAUDE.md).
 */
export const EXIT = {
  OK: 0,
  /** Generic runtime failure. */
  ERROR: 1,
  /** Bad flags, malformed input, schema violations. */
  VALIDATION: 2,
  /** Missing/invalid credentials or insufficient scopes. */
  AUTH: 3,
  /** Network errors, 5xx, rate-limit exhaustion after retries. */
  TRANSPORT: 4,
  /** A policy check blocked the operation. */
  POLICY: 5,
} as const;

export type ExitCode = (typeof EXIT)[keyof typeof EXIT];

export class CliError extends Error {
  constructor(
    message: string,
    readonly exitCode: ExitCode,
  ) {
    super(message);
    this.name = "CliError";
  }
}
