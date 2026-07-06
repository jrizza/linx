import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";

const run = (args, env = {}) => {
  try {
    return {
      stdout: execFileSync("node", ["dist/index.js", ...args], {
        env: { ...process.env, ...env },
        encoding: "utf8",
      }),
      code: 0,
    };
  } catch (err) {
    return { stdout: err.stdout ?? "", stderr: err.stderr ?? "", code: err.status };
  }
};

test("--version emits name and version", () => {
  const { stdout, code } = run(["--version", "--json"]);
  assert.equal(code, 0);
  const parsed = JSON.parse(stdout);
  assert.equal(parsed.data.name, "linx");
  assert.ok(parsed.schemaVersion);
});

test("unknown command exits with validation code 2", () => {
  const { code } = run(["definitely-not-a-command"]);
  assert.equal(code, 2);
});

test("auth status without credentials exits with auth code 3", () => {
  const env = { ...process.env };
  delete env["LINEAR_API_KEY"];
  try {
    execFileSync("node", ["dist/index.js", "auth", "status", "--profile", "no-such-profile-xyz"], {
      env: { ...env, "LINEAR_API_KEY": "" },
      encoding: "utf8",
    });
    assert.fail("expected non-zero exit");
  } catch (err) {
    assert.equal(err.status, 3);
  }
});

test("auth status uses env token and redacts it", () => {
  const { stdout, code } = run(["auth", "status", "--json"], {
    ["LINEAR_API_KEY"]: "secret-token-value-123",
  });
  assert.equal(code, 0);
  const parsed = JSON.parse(stdout);
  assert.equal(parsed.data.source, "env:LINEAR_API_KEY");
  assert.ok(!stdout.includes("secret-token-value-123"), "token must be redacted");
});
