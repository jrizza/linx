import { parseArgs } from "node:util";
import { LinearClient } from "../api/graphql.js";
import {
  AGENT_ACTIVITY_CREATE_MUTATION,
  AGENT_SESSION_QUERY,
  PROJECTS_QUERY,
  type AgentActivityCreateResult,
  type AgentSessionResult,
  type ProjectsResult,
} from "../api/operations.js";
import { CliError, EXIT } from "../exit-codes.js";
import { emit } from "../output.js";
import { resolveToken } from "../profiles.js";
import type { Command } from "./registry.js";

/** project ls [--limit n] [--after cursor] */
export const projectCommand: Command = {
  summary: "List Linear projects (ls)",
  async run(args, ctx) {
    const [sub = "ls", ...rest] = args;
    if (sub !== "ls") throw new CliError(`unknown project subcommand "${sub}"`, EXIT.VALIDATION);
    const { values } = parseArgs({
      args: rest,
      options: {
        limit: { type: "string", default: "25" },
        after: { type: "string" },
      },
      strict: false,
    });
    const client = new LinearClient(resolveToken(ctx.profile).token);
    const result = await client.request<ProjectsResult>(PROJECTS_QUERY, {
      first: Number(values.limit),
      ...(values.after ? { after: String(values.after) } : {}),
    });
    const { nodes, pageInfo } = result.data.projects;
    emit(ctx, { projects: nodes, pageInfo }, () =>
      [
        ...nodes.map((p) =>
          `${p.name}  [${p.state}] ${(p.progress * 100).toFixed(0)}%${p.targetDate ? `  due ${p.targetDate}` : ""}`,
        ),
        ...(pageInfo.hasNextPage ? [`(more — pass --after ${pageInfo.endCursor})`] : []),
      ].join("\n") || "(no projects)",
    );
    return EXIT.OK;
  },
};

/**
 * agent context SESSION_ID            — session state + activity timeline
 * agent post SESSION_ID --type thought|action|response|error --body TEXT [--dry-run]
 *
 * Linear's agent API is a developer preview; operations are pinned by the
 * deprecation guard so schema changes fail CI rather than runtime.
 */
export const agentCommand: Command = {
  summary: "Inspect and post to Linear agent sessions (context, post)",
  async run(args, ctx) {
    const [sub, sessionId, ...rest] = args;
    if (!sessionId) throw new CliError("agent <context|post> requires SESSION_ID", EXIT.VALIDATION);

    if (sub === "context") {
      const client = new LinearClient(resolveToken(ctx.profile).token);
      const result = await client.request<AgentSessionResult>(AGENT_SESSION_QUERY, { id: sessionId });
      const session = result.data.agentSession;
      if (!session) throw new CliError(`agent session "${sessionId}" not found`, EXIT.VALIDATION);
      emit(ctx, { session }, () =>
        [
          `session ${session.id} [${session.status}]` +
            (session.issue ? ` on ${session.issue.identifier}: ${session.issue.title}` : ""),
          ...session.activities.nodes.map((a) => `  ${a.createdAt}  ${JSON.stringify(a.content)}`),
        ].join("\n"),
      );
      return EXIT.OK;
    }

    if (sub === "post") {
      const { values } = parseArgs({
        args: rest,
        options: {
          type: { type: "string", default: "thought" },
          body: { type: "string" },
          "dry-run": { type: "boolean", default: false },
        },
        strict: false,
      });
      const activityType = String(values.type);
      if (!["thought", "action", "response", "error"].includes(activityType)) {
        throw new CliError("--type must be thought|action|response|error", EXIT.VALIDATION);
      }
      if (!values.body) throw new CliError("agent post requires --body", EXIT.VALIDATION);
      const input = {
        agentSessionId: sessionId,
        content: { type: activityType, body: String(values.body) },
      };
      if (values["dry-run"]) {
        emit(ctx, { dryRun: true, mutation: "agentActivityCreate", variables: input }, () =>
          `[dry-run] would post ${activityType} activity to ${sessionId}`);
        return EXIT.OK;
      }
      const client = new LinearClient(resolveToken(ctx.profile).token);
      const result = await client.request<AgentActivityCreateResult>(AGENT_ACTIVITY_CREATE_MUTATION, { input });
      if (!result.data.agentActivityCreate.success) {
        throw new CliError("Linear reported agentActivityCreate did not succeed", EXIT.ERROR);
      }
      emit(ctx, { activity: result.data.agentActivityCreate.agentActivity }, () =>
        `posted ${activityType} activity to ${sessionId}`);
      return EXIT.OK;
    }

    throw new CliError(`unknown agent subcommand "${sub ?? ""}"`, EXIT.VALIDATION);
  },
};
