import type { OutputOptions } from "../output.js";
import { authCommand } from "./auth.js";
import { cycleCommand } from "./cycle.js";
import { issueCommand } from "./issue.js";
import { webhookCommand } from "./webhook.js";
import { whoamiCommand } from "./whoami.js";

export interface CommandContext extends OutputOptions {
  profile?: string;
}

export interface Command {
  summary: string;
  run(args: string[], ctx: CommandContext): Promise<number>;
}

export const registry: Record<string, Command> = {
  auth: authCommand,
  whoami: whoamiCommand,
  issue: issueCommand,
  cycle: cycleCommand,
  webhook: webhookCommand,
};
