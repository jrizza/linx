#!/usr/bin/env node
/**
 * linx — Operator-grade Linear workflow CLI with agent support
 *
 * Global flags: --json, --profile <name>. Exit codes per shared contract.
 */
import { CliError, EXIT } from "./exit-codes.js";
import { emit, fail, type OutputOptions } from "./output.js";
import { registry } from "./commands/registry.js";

async function main(): Promise<number> {
  // Manual global-flag scan: parseArgs(strict:false) would swallow the
  // values of unknown string flags meant for subcommands.
  const argv = process.argv.slice(2);
  const rest: string[] = [];
  let json = false;
  let help = false;
  let version = false;
  let profile: string | undefined;
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--json") json = true;
    else if (arg === "--help" || arg === "-h") help = true;
    else if (arg === "--version") version = true;
    else if (arg === "--profile") profile = argv[++i];
    else if (arg.startsWith("--profile=")) profile = arg.slice("--profile=".length);
    else rest.push(arg);
  }

  const opts: OutputOptions = { json };

  if (version) {
    emit(opts, { name: "linx", version: VERSION }, () => `linx ${VERSION}`);
    return EXIT.OK;
  }

  const [command, ...args] = rest;
  if (help || !command) {
    printHelp();
    return command || help ? EXIT.OK : EXIT.VALIDATION;
  }

  const handler = registry[command];
  if (!handler) {
    fail(opts, `unknown command "${command}" — run \`linx --help\``);
    return EXIT.VALIDATION;
  }

  try {
    return await handler.run(args, { json, profile });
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
