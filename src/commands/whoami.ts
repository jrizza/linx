import { LinearClient } from "../api/graphql.js";
import { VIEWER_QUERY, type ViewerResult } from "../api/operations.js";
import { EXIT } from "../exit-codes.js";
import { emit } from "../output.js";
import { resolveToken } from "../profiles.js";
import type { Command } from "./registry.js";

/** whoami — verify credentials by fetching the viewer (LNX-01 acceptance). */
export const whoamiCommand: Command = {
  summary: "Show the authenticated Linear user and organization",
  async run(_args, ctx) {
    const client = new LinearClient(resolveToken(ctx.profile).token);
    const { data, rateLimit } = await client.request<ViewerResult>(VIEWER_QUERY);
    emit(
      ctx,
      { viewer: data.viewer, rateLimit },
      () =>
        `${data.viewer.name} <${data.viewer.email}> @ ${data.viewer.organization.name}` +
        (rateLimit.remaining !== undefined
          ? `  (rate budget: ${rateLimit.remaining}/${rateLimit.limit})`
          : ""),
    );
    return EXIT.OK;
  },
};
