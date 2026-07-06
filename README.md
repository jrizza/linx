# linx

Operator-grade Linear workflow CLI with agent support.

Part of a five-CLI portfolio — see the workspace [PLAN.md](../PLAN.md) and [CLAUDE.md](../CLAUDE.md) for shared conventions (CLI contract, exit codes, security rules).

## Status

Early scaffold. Roadmap (from PLAN.md):

- [x] **LNX-01** — PAT and OAuth profile manager *(PAT + env done; OAuth flow and keychain backend pending)*
- [x] **LNX-02** — Typed GraphQL client and error/rate-limit normalizer *(hand-typed operations; codegen lands with LNX-09)*
- [~] **LNX-03** — Read commands *(issue ls, cycle current, whoami done; project ls + pagination flags pending)*
- [x] **LNX-04** — Mutating issue commands *(create/comment/start/close with --dry-run; no-op transition detection)*
- [x] **LNX-05** — Local work orchestration *(deterministic branch + agent context file; offline via --issue-file; idempotent re-run)*
- [x] **LNX-06** — Webhook verification and receiver *(verifier + HTTP server: 401 on any failure, body parsed only after verification)*
- [ ] **LNX-07** — Agent session and activity commands
- [x] **LNX-08** — Attachment sync *(attach command; idempotent via Linear issue+url dedup)*
- [ ] **LNX-09** — Manifest installer and deprecation guard

## Usage

```bash
npm install
npm run build
node dist/index.js --help
node dist/index.js auth status   # uses LINEAR_API_KEY or a stored profile
```

## Security

- Tokens come from `LINEAR_API_KEY` or the profile store (`~/.config/linx/profiles.json`, 0600) — never from flags.
- Mutating commands are `--dry-run` by default.
- `--json` output is versioned via `schemaVersion`.
