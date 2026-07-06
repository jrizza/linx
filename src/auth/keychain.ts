/**
 * OS-keychain credential backend (macOS `security` CLI), with the 0600
 * profile file as the documented fallback on other platforms. The command
 * runner is injectable so tests never touch the real keychain.
 */
import { execFileSync } from "node:child_process";
import { platform } from "node:os";

export type Runner = (cmd: string, args: string[], input?: string) => string;

const defaultRunner: Runner = (cmd, args, input) =>
  execFileSync(cmd, args, { encoding: "utf8", ...(input !== undefined ? { input } : {}), stdio: ["pipe", "pipe", "pipe"] });

const SERVICE = "linx";

export class Keychain {
  #run: Runner;

  constructor(runner: Runner = defaultRunner) {
    this.#run = runner;
  }

  static available(os: string = platform()): boolean {
    return os === "darwin";
  }

  set(account: string, token: string): void {
    // -U updates in place; token passed via -w (argv of a local, short-lived
    // process — the standard mechanism security(1) provides).
    this.#run("security", [
      "add-generic-password", "-U",
      "-s", SERVICE,
      "-a", account,
      "-w", token,
    ]);
  }

  get(account: string): string | undefined {
    try {
      return this.#run("security", [
        "find-generic-password",
        "-s", SERVICE,
        "-a", account,
        "-w",
      ]).trim();
    } catch {
      return undefined;
    }
  }

  delete(account: string): void {
    try {
      this.#run("security", ["delete-generic-password", "-s", SERVICE, "-a", account]);
    } catch {
      /* absent is fine */
    }
  }
}
