/**
 * Linear webhook verification (LNX-06).
 *
 * Linear signs the raw request body with HMAC-SHA256 using the webhook's
 * signing secret and sends the hex digest in the `linear-signature` header.
 * The payload carries `webhookTimestamp` (unix ms) which must be fresh to
 * defeat replay. Verification runs against the raw body *before* the payload
 * is trusted, and the comparison is timing-safe.
 */
import { createHmac, timingSafeEqual } from "node:crypto";

export interface VerifyOptions {
  rawBody: string | Buffer;
  signature: string | undefined;
  secret: string;
  /** Epoch ms, injectable for tests. */
  now?: number;
  /** Maximum allowed |now - webhookTimestamp|. Linear recommends one minute. */
  maxAgeMs?: number;
}

export type VerifyResult =
  | { valid: true; timestamp: number }
  | { valid: false; reason: "missing-signature" | "bad-signature" | "missing-timestamp" | "stale-timestamp" | "malformed-body" };

export function verifyLinearWebhook(opts: VerifyOptions): VerifyResult {
  const { rawBody, signature, secret, now = Date.now(), maxAgeMs = 60_000 } = opts;

  if (!signature) return { valid: false, reason: "missing-signature" };

  const expected = createHmac("sha256", secret).update(rawBody).digest();
  let provided: Buffer;
  try {
    provided = Buffer.from(signature, "hex");
  } catch {
    return { valid: false, reason: "bad-signature" };
  }
  if (provided.length !== expected.length || !timingSafeEqual(provided, expected)) {
    return { valid: false, reason: "bad-signature" };
  }

  // Signature is valid; only now is the body parsed.
  let payload: { webhookTimestamp?: unknown };
  try {
    payload = JSON.parse(rawBody.toString());
  } catch {
    return { valid: false, reason: "malformed-body" };
  }
  const ts = payload.webhookTimestamp;
  if (typeof ts !== "number") return { valid: false, reason: "missing-timestamp" };
  if (Math.abs(now - ts) > maxAgeMs) return { valid: false, reason: "stale-timestamp" };

  return { valid: true, timestamp: ts };
}
