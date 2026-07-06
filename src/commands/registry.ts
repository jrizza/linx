import type { OutputOptions } from "../output.js";
import { authCommand } from "./auth.js";

export interface CommandContext extends OutputOptions {
  profile?: string;
}

export interface Command {
  summary: string;
  run(args: string[], ctx: CommandContext): Promise<number>;
}

export const registry: Record<string, Command> = {
  auth: authCommand,
};
