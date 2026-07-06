import { createInterface } from "node:readline/promises";
import { EXIT, CliError } from "../exit-codes.js";
import { emit } from "../output.js";
import {
  ENV_TOKEN,
  listProfiles,
  redact,
  resolveToken,
  saveProfile,
} from "../profiles.js";
import type { Command } from "./registry.js";

/**
 * auth login  — prompt for a token (never accepted as a CLI flag) and store it
 * auth status — show which credential source would be used (token redacted)
 * auth list   — list stored profile names
 */
export const authCommand: Command = {
  summary: "Manage credentials (login, status, list)",
  async run(args, ctx) {
    const [sub = "status"] = args;
    switch (sub) {
      case "login": {
        if (process.env[ENV_TOKEN]) {
          emit(ctx, { note: `${ENV_TOKEN} is set; env always wins over profiles` },
            (d: { note: string }) => d.note);
        }
        const rl = createInterface({ input: process.stdin, output: process.stderr });
        const token = (await rl.question("Paste token (input hidden from argv/history): ")).trim();
        rl.close();
        if (!token) throw new CliError("empty token", EXIT.VALIDATION);
        const name = ctx.profile ?? "default";
        saveProfile(name, { mode: "pat", token });
        emit(ctx, { profile: name, token: redact(token) },
          (d: { profile: string }) => `saved profile "${d.profile}" (0600, file backend)`);
        return EXIT.OK;
      }
      case "status": {
        const { source, token } = resolveToken(ctx.profile);
        emit(ctx, { source, token: redact(token) },
          (d: { source: string; token: string }) => `credentials: ${d.source} (${d.token})`);
        return EXIT.OK;
      }
      case "list": {
        const profiles = listProfiles();
        emit(ctx, { profiles }, (d: { profiles: string[] }) =>
          d.profiles.length ? d.profiles.join("\n") : "(no profiles)");
        return EXIT.OK;
      }
      default:
        throw new CliError(`unknown auth subcommand "${sub}"`, EXIT.VALIDATION);
    }
  },
};
