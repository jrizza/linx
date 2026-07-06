# linx

Operator-grade Linear workflow CLI with agent support.

Part of a five-CLI portfolio — see the workspace [PLAN.md](../PLAN.md) and [CLAUDE.md](../CLAUDE.md) for shared conventions (CLI contract, exit codes, security rules).

## Status

Early scaffold. Roadmap (from PLAN.md):

- [ ] **LNX-01** — PAT and OAuth profile manager
- [ ] **LNX-02** — Typed GraphQL client and error/rate-limit normalizer
- [ ] **LNX-03** — Read commands for issues, cycles, and projects
- [ ] **LNX-04** — Mutating issue commands
- [ ] **LNX-05** — Local work orchestration (linx work)
- [ ] **LNX-06** — Webhook verification and receiver
- [ ] **LNX-07** — Agent session and activity commands
- [ ] **LNX-08** — Attachment and external URL sync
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
