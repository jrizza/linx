import { createInterface } from "node:readline/promises";
import { parseArgs } from "node:util";
import type { AddressInfo } from "node:net";
import { Keychain } from "../auth/keychain.js";
import {
  awaitCallback,
  buildAuthorizeUrl,
  createLoopbackServer,
  exchangeCode,
  newState,
} from "../auth/oauth.js";
import { EXIT, CliError } from "../exit-codes.js";
import { emit } from "../output.js";
import {
  ENV_TOKEN,
  listProfiles,
  redact,
  resolveToken,
  saveProfile,
} from "../profiles.js";
import type { Command, CommandContext } from "./registry.js";

/**
 * auth login [--keychain]                       — PAT from stdin
 * auth login --oauth --client-id ID [--keychain] — OAuth2 code flow
 *   (client secret from LINEAR_OAUTH_CLIENT_SECRET, never a flag)
 * auth status — active credential source (token redacted)
 * auth list   — stored profile names
 */
export const authCommand: Command = {
  summary: "Manage credentials (login, status, list)",
  async run(args, ctx) {
    const [sub = "status", ...rest] = args;
    switch (sub) {
      case "login":
        return login(rest, ctx);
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

async function login(args: string[], ctx: CommandContext): Promise<number> {
  const { values } = parseArgs({
    args,
    options: {
      oauth: { type: "boolean", default: false },
      "client-id": { type: "string" },
      keychain: { type: "boolean", default: false },
    },
    strict: false,
  });
  const name = ctx.profile ?? "default";
  const useKeychain = Boolean(values.keychain);
  if (useKeychain && !Keychain.available()) {
    throw new CliError("--keychain is only available on macOS in this build", EXIT.VALIDATION);
  }

  let token: string;
  let mode: "pat" | "oauth" = "pat";
  if (values.oauth) {
    if (!values["client-id"]) {
      throw new CliError("auth login --oauth requires --client-id", EXIT.VALIDATION);
    }
    const clientSecret = process.env.LINEAR_OAUTH_CLIENT_SECRET;
    if (!clientSecret) {
      throw new CliError("set LINEAR_OAUTH_CLIENT_SECRET (secrets are never flags)", EXIT.AUTH);
    }
    const server = createLoopbackServer();
    await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
    const port = (server.address() as AddressInfo).port;
    const cfg = {
      clientId: String(values["client-id"]),
      clientSecret,
      redirectUri: `http://127.0.0.1:${port}/callback`,
    };
    const state = newState();
    process.stderr.write(`Open this URL to authorize:\n\n  ${buildAuthorizeUrl(cfg, state)}\n\n`);
    const code = await awaitCallback(server, state);
    server.close();
    token = (await exchangeCode(cfg, code)).accessToken;
    mode = "oauth";
  } else {
    if (process.env[ENV_TOKEN]) {
      emit(ctx, { note: `${ENV_TOKEN} is set; env always wins over profiles` },
        (d: { note: string }) => d.note);
    }
    const rl = createInterface({ input: process.stdin, output: process.stderr });
    token = (await rl.question("Paste token (input hidden from argv/history): ")).trim();
    rl.close();
    if (!token) throw new CliError("empty token", EXIT.VALIDATION);
  }

  if (useKeychain) {
    new Keychain().set(name, token);
    saveProfile(name, { mode: "keychain" });
    emit(ctx, { profile: name, backend: "keychain", token: redact(token) },
      (d: { profile: string }) => `saved profile "${d.profile}" (macOS keychain)`);
  } else {
    saveProfile(name, { mode, token });
    emit(ctx, { profile: name, backend: "file", token: redact(token) },
      (d: { profile: string }) => `saved profile "${d.profile}" (0600, file backend)`);
  }
  return EXIT.OK;
}
