import { parseArgs } from "node:util";
import { LinearClient } from "../api/graphql.js";
import {
  COMMENT_CREATE_MUTATION,
  ISSUES_QUERY,
  ISSUE_BY_ID_QUERY,
  ISSUE_CREATE_MUTATION,
  ISSUE_UPDATE_MUTATION,
  TEAM_BY_KEY_QUERY,
  VIEWER_QUERY,
  pickState,
  type CommentCreateResult,
  type IssueByIdResult,
  type IssueCreateResult,
  type IssueSummary,
  type IssueUpdateResult,
  type IssuesResult,
  type TeamByKeyResult,
  type ViewerResult,
} from "../api/operations.js";
import { CliError, EXIT } from "../exit-codes.js";
import { emit } from "../output.js";
import { resolveToken } from "../profiles.js";
import type { Command, CommandContext } from "./registry.js";

/**
 * issue ls [--mine] [--team KEY] [--state name] [--limit n]       (LNX-03)
 * issue create --team KEY --title T [--description D] [--dry-run] (LNX-04)
 * issue comment ID --body B [--dry-run]                           (LNX-04)
 * issue start ID [--dry-run] / issue close ID [--dry-run]         (LNX-04)
 *
 * Routine reversible writes execute directly but always honor --dry-run,
 * which prints the exact mutation + variables without any network call.
 */
export const issueCommand: Command = {
  summary: "Work with Linear issues (ls, create, comment, start, close)",
  async run(args, ctx) {
    const [sub = "ls", ...rest] = args;
    switch (sub) {
      case "ls":
        return ls(rest, ctx);
      case "create":
        return create(rest, ctx);
      case "comment":
        return comment(rest, ctx);
      case "start":
        return transition(rest, ctx, "started");
      case "close":
        return transition(rest, ctx, "completed");
      default:
        throw new CliError(`unknown issue subcommand "${sub}"`, EXIT.VALIDATION);
    }
  },
};

async function ls(args: string[], ctx: CommandContext): Promise<number> {
  const { values } = parseArgs({
    args,
    options: {
      mine: { type: "boolean", default: false },
      team: { type: "string" },
      state: { type: "string" },
      limit: { type: "string", default: "25" },
      after: { type: "string" },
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
    ...(values.after ? { after: String(values.after) } : {}),
  });
  const { nodes, pageInfo } = result.data.issues;
  emit(ctx, { issues: nodes, pageInfo }, () => renderIssues(nodes));
  return EXIT.OK;
}

async function create(args: string[], ctx: CommandContext): Promise<number> {
  const { values } = parseArgs({
    args,
    options: {
      team: { type: "string" },
      title: { type: "string" },
      description: { type: "string" },
      "dry-run": { type: "boolean", default: false },
    },
    strict: false,
  });
  if (!values.team || !values.title) {
    throw new CliError("issue create requires --team <KEY> and --title <text>", EXIT.VALIDATION);
  }

  if (values["dry-run"]) {
    return dryRun(ctx, "issueCreate", {
      teamKey: String(values.team),
      title: String(values.title),
      description: values.description ?? null,
    });
  }

  const client = new LinearClient(resolveToken(ctx.profile).token);
  const teamId = await resolveTeamId(client, String(values.team));
  const result = await client.request<IssueCreateResult>(ISSUE_CREATE_MUTATION, {
    input: {
      teamId,
      title: String(values.title),
      ...(values.description ? { description: String(values.description) } : {}),
    },
  });
  const issue = expectSuccess(result.data.issueCreate.success, result.data.issueCreate.issue, "issueCreate");
  emit(ctx, { issue }, () => `created ${issue.identifier}: ${issue.url}`);
  return EXIT.OK;
}

async function comment(args: string[], ctx: CommandContext): Promise<number> {
  const { values, positionals } = parseArgs({
    args,
    options: {
      body: { type: "string" },
      "dry-run": { type: "boolean", default: false },
    },
    allowPositionals: true,
    strict: false,
  });
  const identifier = positionals[0];
  if (!identifier || !values.body) {
    throw new CliError("issue comment requires <IDENTIFIER> and --body <text>", EXIT.VALIDATION);
  }

  if (values["dry-run"]) {
    return dryRun(ctx, "commentCreate", { issue: identifier, body: String(values.body) });
  }

  const client = new LinearClient(resolveToken(ctx.profile).token);
  const issue = await resolveIssue(client, identifier);
  const result = await client.request<CommentCreateResult>(COMMENT_CREATE_MUTATION, {
    input: { issueId: issue.id, body: String(values.body) },
  });
  const created = expectSuccess(
    result.data.commentCreate.success,
    result.data.commentCreate.comment,
    "commentCreate",
  );
  emit(ctx, { comment: created, issue: issue.identifier }, () =>
    `commented on ${issue.identifier}: ${created.url}`,
  );
  return EXIT.OK;
}

async function transition(
  args: string[],
  ctx: CommandContext,
  stateType: "started" | "completed",
): Promise<number> {
  const { values, positionals } = parseArgs({
    args,
    options: { "dry-run": { type: "boolean", default: false } },
    allowPositionals: true,
    strict: false,
  });
  const identifier = positionals[0];
  if (!identifier) {
    throw new CliError(`issue ${stateType === "started" ? "start" : "close"} requires <IDENTIFIER>`, EXIT.VALIDATION);
  }

  if (values["dry-run"]) {
    return dryRun(ctx, "issueUpdate", {
      issue: identifier,
      state: `first "${stateType}" state by board position`,
    });
  }

  const client = new LinearClient(resolveToken(ctx.profile).token);
  const issue = await resolveIssue(client, identifier);
  const target = pickState(issue.team.states.nodes, stateType);
  if (!target) {
    throw new CliError(`team ${issue.team.key} has no "${stateType}" workflow state`, EXIT.VALIDATION);
  }
  if (issue.state.id === target.id) {
    emit(ctx, { issue: issue.identifier, state: target.name, changed: false }, () =>
      `${issue.identifier} already in ${target.name}`,
    );
    return EXIT.OK;
  }
  const result = await client.request<IssueUpdateResult>(ISSUE_UPDATE_MUTATION, {
    id: issue.id,
    input: { stateId: target.id },
  });
  const updated = expectSuccess(result.data.issueUpdate.success, result.data.issueUpdate.issue, "issueUpdate");
  emit(ctx, { issue: updated.identifier, state: updated.state, changed: true }, () =>
    `${updated.identifier} → ${updated.state.name}`,
  );
  return EXIT.OK;
}

async function resolveTeamId(client: LinearClient, teamKey: string): Promise<string> {
  const result = await client.request<TeamByKeyResult>(TEAM_BY_KEY_QUERY, { teamKey });
  const team = result.data.teams.nodes[0];
  if (!team) throw new CliError(`team "${teamKey}" not found or not accessible`, EXIT.VALIDATION);
  return team.id;
}

async function resolveIssue(client: LinearClient, identifier: string) {
  const result = await client.request<IssueByIdResult>(ISSUE_BY_ID_QUERY, { id: identifier });
  if (!result.data.issue) {
    throw new CliError(`issue "${identifier}" not found or not accessible`, EXIT.VALIDATION);
  }
  return result.data.issue;
}

function expectSuccess<T>(success: boolean, payload: T | null, op: string): T {
  if (!success || payload === null) {
    throw new CliError(`Linear reported ${op} did not succeed`, EXIT.ERROR);
  }
  return payload;
}

function dryRun(ctx: CommandContext, mutation: string, variables: unknown): number {
  emit(ctx, { dryRun: true, mutation, variables }, () =>
    `[dry-run] would call ${mutation} with ${JSON.stringify(variables)}`,
  );
  return EXIT.OK;
}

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
