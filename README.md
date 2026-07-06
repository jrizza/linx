# linx

A fast, scriptable command-line client for [Linear](https://linear.app) — list and mutate issues, drive cycle workflows, verify webhooks, and hand work off to coding agents with deterministic branches and context files.

## Install

```bash
npm install
npm run build
node dist/index.js --help   # or: npm link && linx --help
```

Requires Node 20+. No runtime dependencies.

## Authentication

```bash
export LINEAR_API_KEY=...   # or:
linx auth login             # token read from stdin, stored 0600 in ~/.config/linx/
linx auth status            # shows which credential source is active (redacted)
linx whoami                 # verifies against the API and shows rate budget
```

The env var always wins over stored profiles. Tokens are never accepted as flags and never appear in output.

## Usage

```bash
linx issue ls --mine --team ENG --limit 50
linx issue create --team ENG --title "Fix retry path"
linx issue comment ENG-142 --body "Reproduced locally"
linx issue start ENG-142            # first "started" workflow state by board position
linx issue close ENG-142
linx cycle current --team ENG

# hand an issue to an agent: deterministic branch + .linx/ENG-142.md context file
linx work ENG-142 --repo .

# sync a PR link back to the issue (idempotent — Linear dedupes by issue+url)
linx attach ENG-142 --url https://github.com/acme/app/pull/42

# verify a webhook payload (secret from LINEAR_WEBHOOK_SECRET, never a flag)
linx webhook verify --file payload.json --signature <hex>
```

Every command supports `--json` (versioned via `schemaVersion`) and `--profile <name>`. Mutating commands accept `--dry-run` to print the exact GraphQL mutation without any network call.

## Exit codes

`0` ok · `1` runtime error · `2` validation · `3` auth · `4` transport/rate-limit · `5` policy

## Security

- HMAC-SHA256 webhook verification runs timing-safe against the raw body, with a replay window on `webhookTimestamp`, before the payload is parsed. The bundled HTTP receiver 401s anything that fails.
- 200-with-`errors` GraphQL responses are treated as failures; rate-limit headers are parsed on every response.
- See [SECURITY.md](SECURITY.md) for the audited posture.

## Roadmap

- OAuth flow and OS-keychain credential backend
- Agent-session and activity commands (Linear agents developer preview)
- GraphQL codegen from schema introspection with a deprecation guard in CI
- Project read commands and pagination flags
