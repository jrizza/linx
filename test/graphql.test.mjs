import test from "node:test";
import assert from "node:assert/strict";
import { LinearClient, parseRateLimit } from "../dist/api/graphql.js";

const headers = (map = {}) => ({
  get: (name) => map[name.toLowerCase()] ?? null,
});

const fakeFetch = (response) => async () => ({
  status: response.status ?? 200,
  headers: headers(response.headers),
  json: async () => response.body,
  text: async () => JSON.stringify(response.body),
});

test("successful query returns data and parsed rate-limit headers", async () => {
  const client = new LinearClient("lin_api_x", fakeFetch({
    body: { data: { viewer: { id: "u1" } } },
    headers: {
      "x-ratelimit-requests-limit": "1500",
      "x-ratelimit-requests-remaining": "1499",
      "x-ratelimit-requests-reset": "1750000000000",
    },
  }));
  const result = await client.request("query { viewer { id } }");
  assert.equal(result.data.viewer.id, "u1");
  assert.deepEqual(result.rateLimit, {
    limit: 1500,
    remaining: 1499,
    resetAt: 1750000000000,
  });
  assert.equal(client.lastRateLimit.remaining, 1499);
});

test("401 maps to auth exit code 3", async () => {
  const client = new LinearClient("bad", fakeFetch({ status: 401, body: {} }));
  await assert.rejects(client.request("query { viewer { id } }"), (err) => {
    assert.equal(err.exitCode, 3);
    return true;
  });
});

test("429 maps to transport exit code 4 and mentions reset time", async () => {
  const client = new LinearClient("k", fakeFetch({
    status: 429,
    body: {},
    headers: { "x-ratelimit-requests-reset": "1750000000000" },
  }));
  await assert.rejects(client.request("query { viewer { id } }"), (err) => {
    assert.equal(err.exitCode, 4);
    assert.match(err.message, /rate limit/i);
    assert.match(err.message, /resets/);
    return true;
  });
});

test("200 response carrying GraphQL errors is surfaced as failure", async () => {
  const client = new LinearClient("k", fakeFetch({
    body: { errors: [{ message: "Field removed" }] },
  }));
  await assert.rejects(client.request("query { gone }"), /Field removed/);
});

test("GraphQL AUTHENTICATION_ERROR extension maps to auth exit code", async () => {
  const client = new LinearClient("k", fakeFetch({
    body: {
      errors: [
        { message: "Not authenticated", extensions: { code: "AUTHENTICATION_ERROR" } },
      ],
    },
  }));
  await assert.rejects(client.request("query { viewer { id } }"), (err) => {
    assert.equal(err.exitCode, 3);
    return true;
  });
});

test("network failure maps to transport exit code 4", async () => {
  const client = new LinearClient("k", async () => {
    throw new Error("ECONNRESET");
  });
  await assert.rejects(client.request("query { viewer { id } }"), (err) => {
    assert.equal(err.exitCode, 4);
    assert.match(err.message, /network error/);
    return true;
  });
});

test("parseRateLimit tolerates missing and malformed headers", () => {
  assert.deepEqual(parseRateLimit(headers()), {
    limit: undefined,
    remaining: undefined,
    resetAt: undefined,
  });
  assert.deepEqual(
    parseRateLimit(headers({ "x-ratelimit-requests-limit": "not-a-number" })),
    { limit: undefined, remaining: undefined, resetAt: undefined },
  );
});
