import { parseArgs } from "node:util";
import { LinearClient } from "../api/graphql.js";
import { CURRENT_CYCLE_QUERY, type CurrentCycleResult } from "../api/operations.js";
import { CliError, EXIT } from "../exit-codes.js";
import { emit } from "../output.js";
import { resolveToken } from "../profiles.js";
import type { Command } from "./registry.js";

/**
 * cycle current --team KEY  (LNX-03)
 */
export const cycleCommand: Command = {
  summary: "Inspect Linear cycles (current)",
  async run(args, ctx) {
    const [sub = "current", ...rest] = args;
    if (sub !== "current") {
      throw new CliError(`unknown cycle subcommand "${sub}"`, EXIT.VALIDATION);
    }
    const { values } = parseArgs({
      args: rest,
      options: { team: { type: "string" } },
      strict: false,
    });
    if (!values.team) {
      throw new CliError("cycle current requires --team <KEY>", EXIT.VALIDATION);
    }

    const client = new LinearClient(resolveToken(ctx.profile).token);
    const result = await client.request<CurrentCycleResult>(CURRENT_CYCLE_QUERY, {
      teamKey: String(values.team),
    });

    const team = result.data.teams.nodes[0];
    if (!team) {
      throw new CliError(`team "${values.team}" not found or not accessible`, EXIT.VALIDATION);
    }
    const cycle = team.activeCycle;
    emit(ctx, { team: team.key, cycle }, () =>
      cycle
        ? `${team.key} cycle ${cycle.number}${cycle.name ? ` (${cycle.name})` : ""}: ` +
          `${cycle.startsAt.slice(0, 10)} → ${cycle.endsAt.slice(0, 10)}, ` +
          `${Math.round(cycle.progress * 100)}% complete`
        : `${team.key} has no active cycle`,
    );
    return EXIT.OK;
  },
};
