/**
 * Human/JSON output formatter. Every --json payload carries schemaVersion.
 */
export const SCHEMA_VERSION = "0.1.0";

export interface OutputOptions {
  json: boolean;
}

export function emit(
  opts: OutputOptions,
  data: unknown,
  human: (data: never) => string,
): void {
  if (opts.json) {
    process.stdout.write(
      JSON.stringify({ schemaVersion: SCHEMA_VERSION, data }, null, 2) + "\n",
    );
  } else {
    process.stdout.write(human(data as never) + "\n");
  }
}

export function fail(opts: OutputOptions, message: string): void {
  if (opts.json) {
    process.stderr.write(
      JSON.stringify({ schemaVersion: SCHEMA_VERSION, error: message }) + "\n",
    );
  } else {
    process.stderr.write("error: " + message + "\n");
  }
}
