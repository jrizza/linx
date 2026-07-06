import { parseArgs } from "node:util";
import { LinearClient } from "../api/graphql.js";
import {
  ISSUES_QUERY,
  VIEWER_QUERY,
  type IssuesResult,
  type ViewerResult,
  type IssueSummary,
} from "../api/operations.js";
import { CliError, EXIT } from "../exit-codes.js";
import { emit } from "../output.js";
import { resolveToken } from "../profiles.js";
import type { Command } from "./registry.js";

/**
 * issue ls [--mine] [--team KEY] [--state name] [--limit n]  (LNX-03)
 */
export const issueCommand: Command = {
  summary: "Work with Linear issues (ls)",
  async run(args, ctx) {
    const [sub = "ls", ...rest] = args;
    if (sub !== "ls") {
      throw new CliError(
        `unknown issue subcommand "${sub}" (mutating commands land with LNX-04)`,
        EXIT.VALIDATION,
      );
    }

    const { values } = parseArgs({
      args: rest,
      options: {
        mine: { type: "boolean", default: false },
        team: { type: "string" },
        state: { type: "string" },
        limit: { type: "string", default: "25" },
      },
      strict: false,
    });

    const limit = Number(values.limit);
    if (!Number.isInteger(limit) || limit < 1 || limit > 250) {
      throw new CliError("--limit must be an integer between 1 and 250", EXIT.VALIDATION);
    }

    const client = new LinearClient(resolveToken(ctx.profile).token);

    const filter: Record<string, unknown> = {};
    if (values.team) filter.team = { key: { eq: String(values.team) } };
    if (values.state) filter.state = { name: { eqIgnoreCase: String(values.state) } };
    if (values.mine) {
      const viewer = await client.request<ViewerResult>(VIEWER_QUERY);
      filter.assignee = { id: { eq: viewer.data.viewer.id } };
    }

    const result = await client.request<IssuesResult>(ISSUES_QUERY, {
      filter,
      first: limit,
    });

    const { nodes, pageInfo } = result.data.issues;
    emit(ctx, { issues: nodes, pageInfo }, () => renderIssues(nodes));
    return EXIT.OK;
  },
};

function renderIssues(issues: IssueSummary[]): string {
  if (issues.length === 0) return "(no issues matched)";
  const idWidth = Math.max(...issues.map((i) => i.identifier.length));
  const stateWidth = Math.max(...issues.map((i) => i.state.name.length));
  return issues
    .map((i) =>
      [
        i.identifier.padEnd(idWidth),
        i.state.name.padEnd(stateWidth),
        i.title,
        i.assignee ? `@${i.assignee.name}` : "",
      ]
        .join("  ")
        .trimEnd(),
    )
    .join("\n");
}
