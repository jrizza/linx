#!/usr/bin/env node
/**
 * linx — Operator-grade Linear workflow CLI with agent support
 *
 * Global flags: --json, --profile <name>. Exit codes per shared contract.
 */
import { parseArgs } from "node:util";
import { CliError, EXIT } from "./exit-codes.js";
import { emit, fail, type OutputOptions } from "./output.js";
import { registry } from "./commands/registry.js";

async function main(): Promise<number> {
  const { values, positionals } = parseArgs({
    args: process.argv.slice(2),
    options: {
      json: { type: "boolean", default: false },
      profile: { type: "string" },
      help: { type: "boolean", short: "h", default: false },
      version: { type: "boolean", default: false },
    },
    allowPositionals: true,
    strict: false,
  });

  const opts: OutputOptions = { json: Boolean(values.json) };

  if (values.version) {
    emit(opts, { name: "linx", version: VERSION }, () => `linx ${VERSION}`);
    return EXIT.OK;
  }

  const [command, ...rest] = positionals.map(String);
  if (values.help || !command) {
    printHelp();
    return command || values.help ? EXIT.OK : EXIT.VALIDATION;
  }

  const handler = registry[command];
  if (!handler) {
    fail(opts, `unknown command "${command}" — run \`linx --help\``);
    return EXIT.VALIDATION;
  }

  try {
    return await handler.run(rest, {
      json: opts.json,
      profile: typeof values.profile === "string" ? values.profile : undefined,
    });
  } catch (err) {
    if (err instanceof CliError) {
      fail(opts, err.message);
      return err.exitCode;
    }
    fail(opts, err instanceof Error ? err.message : String(err));
    return EXIT.ERROR;
  }
}

const VERSION = "0.0.1";

function printHelp(): void {
  const lines = [
    `linx ${VERSION} — Operator-grade Linear workflow CLI with agent support`,
    "",
    "Usage: linx <command> [args] [--json] [--profile <name>]",
    "",
    "Commands:",
    ...Object.entries(registry).map(
      ([name, h]) => `  ${name.padEnd(12)} ${h.summary}`,
    ),
  ];
  process.stdout.write(lines.join("\n") + "\n");
}

main().then(
  (code) => process.exit(code),
  (err) => {
    process.stderr.write(String(err) + "\n");
    process.exit(EXIT.ERROR);
  },
);
