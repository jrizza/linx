import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync, readFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createHmac } from "node:crypto";
import { planWork, slugify } from "../dist/work/plan.js";
import { createWebhookServer } from "../dist/webhooks/server.js";

// ---- LNX-05 planner ----

const issue = {
  id: "uuid-1",
  identifier: "ENG-142",
  title: "Fix retry path (α edition)!!",
  description: "Retries drop the auth header.",
  state: { name: "Todo", type: "unstarted" },
  url: "https://linear.app/acme/issue/ENG-142",
};

test("planWork produces a deterministic slugged branch and context file", () => {
  const plan = planWork(issue);
  assert.equal(plan.branch, "eng-142-fix-retry-path-edition");
  assert.equal(plan.contextRelPath, ".linx/ENG-142.md");
  assert.match(plan.contextContent, /# ENG-142: Fix retry path/);
  assert.match(plan.contextContent, /Retries drop the auth header/);
  assert.deepEqual(planWork(issue), plan);
});

test("slugify truncates and strips punctuation", () => {
  assert.equal(slugify("Hello, World! This is a Very Long Title That Keeps Going"), "hello-world-this-is-a-very-long-title-th");
});

test("work --issue-file creates branch and context in a real repo", () => {
  const repo = mkdtempSync(join(tmpdir(), "linx-work-"));
  execFileSync("git", ["-C", repo, "init", "-q"]);
  execFileSync("git", ["-C", repo, "commit", "-q", "--allow-empty", "-m", "root"], {
    env: { ...process.env, GIT_AUTHOR_NAME: "t", GIT_AUTHOR_EMAIL: "t@t", GIT_COMMITTER_NAME: "t", GIT_COMMITTER_EMAIL: "t@t" },
  });
  const issueFile = join(repo, "issue.json");
  writeFileSync(issueFile, JSON.stringify(issue));

  const out = execFileSync("node", [join(process.cwd(), "dist/index.js"), "work", "--issue-file", issueFile, "--repo", repo, "--json"], {
    encoding: "utf8",
  });
  const parsed = JSON.parse(out);
  assert.equal(parsed.data.branch, "eng-142-fix-retry-path-edition");
  const branch = execFileSync("git", ["-C", repo, "rev-parse", "--abbrev-ref", "HEAD"], { encoding: "utf8" }).trim();
  assert.equal(branch, "eng-142-fix-retry-path-edition");
  assert.ok(existsSync(join(repo, ".linx", "ENG-142.md")));
  assert.match(readFileSync(join(repo, ".linx", "ENG-142.md"), "utf8"), /ENG-142/);

  // Re-running is idempotent: checks out the existing branch instead of failing.
  execFileSync("node", [join(process.cwd(), "dist/index.js"), "work", "--issue-file", issueFile, "--repo", repo]);
});

// ---- LNX-06 receiver ----

const SECRET = "whsec_test";
const sign = (body) => createHmac("sha256", SECRET).update(body).digest("hex");

async function post(port, body, signature) {
  const res = await fetch(`http://127.0.0.1:${port}/`, {
    method: "POST",
    headers: signature ? { "linear-signature": signature } : {},
    body,
  });
  return res.status;
}

test("webhook server accepts signed events and rejects everything else", async () => {
  const events = [];
  const server = createWebhookServer({ secret: SECRET, onEvent: (e) => events.push(e) });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const port = server.address().port;

  const good = JSON.stringify({ action: "create", type: "Issue", webhookTimestamp: Date.now() });
  assert.equal(await post(port, good, sign(good)), 200);
  assert.equal(events.length, 1);
  assert.equal(events[0].type, "Issue");

  const tampered = good.replace("create", "remove");
  assert.equal(await post(port, tampered, sign(good)), 401);

  const stale = JSON.stringify({ action: "create", type: "Issue", webhookTimestamp: Date.now() - 600_000 });
  assert.equal(await post(port, stale, sign(stale)), 401);

  assert.equal(await post(port, good, undefined), 401);

  const res = await fetch(`http://127.0.0.1:${port}/`, { method: "GET" });
  assert.equal(res.status, 405);

  assert.equal(events.length, 1, "only the valid event was delivered");
  await new Promise((r) => server.close(r));
});
