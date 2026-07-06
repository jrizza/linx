import test from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { verifyLinearWebhook } from "../dist/webhooks/verify.js";

const SECRET = "whsec_test";
const NOW = 1750000000000;

const sign = (body) => createHmac("sha256", SECRET).update(body).digest("hex");
const body = (ts = NOW) => JSON.stringify({ action: "create", type: "Issue", webhookTimestamp: ts });

test("valid signature and fresh timestamp verify", () => {
  const raw = body();
  const result = verifyLinearWebhook({ rawBody: raw, signature: sign(raw), secret: SECRET, now: NOW });
  assert.deepEqual(result, { valid: true, timestamp: NOW });
});

test("modified payload is rejected", () => {
  const raw = body();
  const tampered = raw.replace("create", "delete");
  const result = verifyLinearWebhook({ rawBody: tampered, signature: sign(raw), secret: SECRET, now: NOW });
  assert.deepEqual(result, { valid: false, reason: "bad-signature" });
});

test("replayed (stale) payload is rejected even with valid signature", () => {
  const raw = body(NOW - 120_000);
  const result = verifyLinearWebhook({ rawBody: raw, signature: sign(raw), secret: SECRET, now: NOW });
  assert.deepEqual(result, { valid: false, reason: "stale-timestamp" });
});

test("missing signature is rejected", () => {
  const result = verifyLinearWebhook({ rawBody: body(), signature: undefined, secret: SECRET, now: NOW });
  assert.deepEqual(result, { valid: false, reason: "missing-signature" });
});

test("wrong secret is rejected", () => {
  const raw = body();
  const badSig = createHmac("sha256", "other").update(raw).digest("hex");
  const result = verifyLinearWebhook({ rawBody: raw, signature: badSig, secret: SECRET, now: NOW });
  assert.deepEqual(result, { valid: false, reason: "bad-signature" });
});

test("signed non-JSON body fails as malformed, not crash", () => {
  const raw = "not json";
  const result = verifyLinearWebhook({ rawBody: raw, signature: sign(raw), secret: SECRET, now: NOW });
  assert.deepEqual(result, { valid: false, reason: "malformed-body" });
});
