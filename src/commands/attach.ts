import { parseArgs } from "node:util";
import { LinearClient } from "../api/graphql.js";
import {
  ATTACHMENT_CREATE_MUTATION,
  ISSUE_BY_ID_QUERY,
  type AttachmentCreateResult,
  type IssueByIdResult,
} from "../api/operations.js";
import { CliError, EXIT } from "../exit-codes.js";
import { emit } from "../output.js";
import { resolveToken } from "../profiles.js";
import type { Command } from "./registry.js";

/**
 * attach <IDENTIFIER> --url URL [--title T] [--dry-run]   (LNX-08)
 *
 * Linear dedupes attachments by issue+url, so re-running with the same URL
 * updates the existing attachment instead of duplicating it — the command
 * is naturally idempotent.
 */
export const attachCommand: Command = {
  summary: "Attach an external URL (e.g. a PR) to an issue, idempotently",
  async run(args, ctx) {
    const { values, positionals } = parseArgs({
      args,
      options: {
        url: { type: "string" },
        title: { type: "string" },
        "dry-run": { type: "boolean", default: false },
      },
      allowPositionals: true,
      strict: false,
    });
    const identifier = positionals[0];
    if (!identifier || !values.url) {
      throw new CliError("attach requires <IDENTIFIER> and --url", EXIT.VALIDATION);
    }
    let url: URL;
    try {
      url = new URL(String(values.url));
    } catch {
      throw new CliError(`--url is not a valid URL`, EXIT.VALIDATION);
    }
    const title = values.title ? String(values.title) : url.hostname + url.pathname;

    if (values["dry-run"]) {
      emit(ctx, { dryRun: true, mutation: "attachmentCreate", variables: { issue: identifier, url: url.href, title } },
        () => `[dry-run] would attach ${url.href} to ${identifier}`);
      return EXIT.OK;
    }

    const client = new LinearClient(resolveToken(ctx.profile).token);
    const issueResult = await client.request<IssueByIdResult>(ISSUE_BY_ID_QUERY, { id: identifier });
    if (!issueResult.data.issue) {
      throw new CliError(`issue "${identifier}" not found or not accessible`, EXIT.VALIDATION);
    }
    const result = await client.request<AttachmentCreateResult>(ATTACHMENT_CREATE_MUTATION, {
      input: { issueId: issueResult.data.issue.id, url: url.href, title },
    });
    const attachment = result.data.attachmentCreate.attachment;
    if (!result.data.attachmentCreate.success || !attachment) {
      throw new CliError("Linear reported attachmentCreate did not succeed", EXIT.ERROR);
    }
    emit(ctx, { attachment, issue: identifier }, () =>
      `attached ${attachment.url} to ${identifier} (${attachment.id})`);
    return EXIT.OK;
  },
};
