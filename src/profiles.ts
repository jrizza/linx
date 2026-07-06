/**
 * Credential/profile store.
 *
 * Resolution order: ${ENV_TOKEN} env var > named profile > "default" profile.
 * Profiles live in ~/.config/linx/profiles.json with 0600 permissions.
 * On macOS the token itself can live in the OS keychain ("keychain" mode);
 * the file then stores only metadata. Token values are never logged.
 */
import { mkdirSync, readFileSync, writeFileSync, chmodSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { Keychain } from "./auth/keychain.js";
import { CliError, EXIT } from "./exit-codes.js";

export const ENV_TOKEN = "LINEAR_API_KEY";

export interface Profile {
  /** "keychain" profiles store no token in the file — only in the OS keychain. */
  mode: "pat" | "oauth" | "keychain";
  token?: string;
  /** Optional default scope (e.g. team). */
  defaultTeam?: string;
}

type ProfileFile = { profiles: Record<string, Profile> };

const CONFIG_DIR = join(homedir(), ".config", "linx");
const PROFILE_PATH = join(CONFIG_DIR, "profiles.json");

function load(): ProfileFile {
  try {
    return JSON.parse(readFileSync(PROFILE_PATH, "utf8")) as ProfileFile;
  } catch {
    return { profiles: {} };
  }
}

export function saveProfile(name: string, profile: Profile): void {
  const file = load();
  file.profiles[name] = profile;
  mkdirSync(CONFIG_DIR, { recursive: true, mode: 0o700 });
  writeFileSync(PROFILE_PATH, JSON.stringify(file, null, 2) + "\n", {
    mode: 0o600,
  });
  chmodSync(PROFILE_PATH, 0o600);
}

export function listProfiles(): string[] {
  return Object.keys(load().profiles);
}

export function resolveToken(
  profileName?: string,
  keychain: Pick<Keychain, "get"> = new Keychain(),
): {
  token: string;
  source: string;
} {
  const envToken = process.env[ENV_TOKEN];
  if (envToken) return { token: envToken, source: `env:${ENV_TOKEN}` };
  const file = load();
  const name = profileName ?? "default";
  const profile = file.profiles[name];
  if (profile?.mode === "keychain") {
    const token = keychain.get(name);
    if (token) return { token, source: `keychain:${name}` };
  }
  if (profile?.token) return { token: profile.token, source: `profile:${name}` };
  throw new CliError(
    `no credentials: set ${ENV_TOKEN} or run \`linx auth login\`` +
      (profileName ? ` (profile "${profileName}" not found)` : ""),
    EXIT.AUTH,
  );
}

/** Redacts a token for display: keeps first 4 chars only. */
export function redact(token: string): string {
  return token.length <= 4 ? "****" : token.slice(0, 4) + "…" + "(redacted)";
}
