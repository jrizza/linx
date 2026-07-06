import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { LinearClient } from "../api/graphql.js";
import { ISSUE_BY_ID_QUERY, type IssueByIdResult } from "../api/operations.js";
import { CliError, EXIT } from "../exit-codes.js";
import { emit } from "../output.js";
import { resolveToken } from "../profiles.js";
import { planWork, type WorkIssue } from "../work/plan.js";
import type { Command } from "./registry.js";

/**
 * work <IDENTIFIER> [--repo path] [--issue-file f.json] [--dry-run]
 *
 * Fetches the issue (or reads a recorded one with --issue-file for offline
 * use), creates the deterministic branch, and writes the agent context
 * file. Does not mutate the issue — pair with `issue start` explicitly.
 */
export const workCommand: Command = {
  summary: "Create a branch and agent context file for an issue",
  async run(args, ctx) {
    const { values, positionals } = parseArgs({
      args,
      options: {
        repo: { type: "string", default: "." },
        "issue-file": { type: "string" },
        "dry-run": { type: "boolean", default: false },
      },
      allowPositionals: true,
      strict: false,
    });
    const identifier = positionals[0];
    if (!identifier && !values["issue-file"]) {
      throw new CliError("work requires <IDENTIFIER> or --issue-file", EXIT.VALIDATION);
    }

    let issue: WorkIssue;
    if (values["issue-file"]) {
      try {
        issue = JSON.parse(readFileSync(String(values["issue-file"]), "utf8")) as WorkIssue;
      } catch {
        throw new CliError(`cannot read ${values["issue-file"]}`, EXIT.VALIDATION);
      }
    } else {
      const client = new LinearClient(resolveToken(ctx.profile).token);
      const result = await client.request<IssueByIdResult>(ISSUE_BY_ID_QUERY, { id: identifier });
      if (!result.data.issue) {
        throw new CliError(`issue "${identifier}" not found or not accessible`, EXIT.VALIDATION);
      }
      issue = result.data.issue;
    }

    const plan = planWork(issue);
    const repo = resolve(String(values.repo));
    if (values["dry-run"]) {
      emit(ctx, { dryRun: true, ...plan, repo }, () =>
        `[dry-run] would create branch ${plan.branch} in ${repo} and write ${plan.contextRelPath}`,
      );
      return EXIT.OK;
    }

    if (!existsSync(join(repo, ".git"))) {
      throw new CliError(`${repo} is not a git repository`, EXIT.VALIDATION);
    }
    try {
      execFileSync("git", ["-C", repo, "checkout", "-b", plan.branch], { stdio: "pipe" });
    } catch (err) {
      const stderr = (err as { stderr?: Buffer }).stderr?.toString() ?? "";
      if (/already exists/.test(stderr)) {
        execFileSync("git", ["-C", repo, "checkout", plan.branch], { stdio: "pipe" });
      } else {
        throw new CliError(`git branch failed: ${stderr.trim()}`, EXIT.ERROR);
      }
    }
    const contextPath = join(repo, plan.contextRelPath);
    mkdirSync(dirname(contextPath), { recursive: true });
    writeFileSync(contextPath, plan.contextContent);

    emit(ctx, { branch: plan.branch, context: plan.contextRelPath, repo }, () =>
      `on branch ${plan.branch}; context written to ${plan.contextRelPath}`,
    );
    return EXIT.OK;
  },
};
