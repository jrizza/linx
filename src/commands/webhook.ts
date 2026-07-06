import { readFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { CliError, EXIT } from "../exit-codes.js";
import { emit } from "../output.js";
import { verifyLinearWebhook } from "../webhooks/verify.js";
import type { Command } from "./registry.js";

/**
 * webhook verify --file payload.json --signature HEX [--timestamp-skew ms]
 *
 * Secret comes from LINEAR_WEBHOOK_SECRET only — never a flag. Exit 0 when
 * the payload verifies, 3 otherwise. The HTTP receiver built on this
 * verifier is the remaining LNX-06 work.
 */
export const webhookCommand: Command = {
  summary: "Verify Linear webhook payloads (verify)",
  async run(args, ctx) {
    const [sub = "verify", ...rest] = args;
    if (sub !== "verify") {
      throw new CliError(`unknown webhook subcommand "${sub}"`, EXIT.VALIDATION);
    }
    const { values } = parseArgs({
      args: rest,
      options: {
        file: { type: "string" },
        signature: { type: "string" },
        "max-age-ms": { type: "string", default: "60000" },
      },
      strict: false,
    });
    if (!values.file || !values.signature) {
      throw new CliError("webhook verify requires --file and --signature", EXIT.VALIDATION);
    }
    const secret = process.env.LINEAR_WEBHOOK_SECRET;
    if (!secret) {
      throw new CliError("set LINEAR_WEBHOOK_SECRET (secrets are never flags)", EXIT.AUTH);
    }

    let rawBody: Buffer;
    try {
      rawBody = readFileSync(String(values.file));
    } catch {
      throw new CliError(`cannot read ${values.file}`, EXIT.VALIDATION);
    }

    const result = verifyLinearWebhook({
      rawBody,
      signature: String(values.signature),
      secret,
      maxAgeMs: Number(values["max-age-ms"]),
    });

    emit(ctx, result, () =>
      result.valid
        ? `valid webhook (timestamp ${new Date(result.timestamp).toISOString()})`
        : `INVALID webhook: ${result.reason}`,
    );
    return result.valid ? EXIT.OK : EXIT.AUTH;
  },
};
