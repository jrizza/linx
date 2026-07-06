# Security posture — linx

Last audited: 2026-07-06, rerun after roadmap completion (scripted audit, all checks passing).

## Credential handling
- Tokens come from `LINEAR_API_KEY` or the profile store; there is no `--token` flag anywhere and tokens are never echoed (verified at runtime by the audit).
- `auth login` reads the token from stdin (never argv/shell history) and writes `~/.config/linx/profiles.json` with 0600 permissions (verified). OS-keychain backend is tracked in the roadmap.
- Missing/invalid credentials exit with the dedicated auth code (3).

## Tool-specific controls
- webhook HMAC-SHA256 raw-body verification with 60s replay window (timing-safe compare); mutations honor --dry-run

## Audit checklist (scripted, repeatable)
| Check | Result |
|---|---|
| Env token never appears in stdout/stderr | PASS |
| `auth login` output redacts the token | PASS |
| Profile file mode is exactly 0600 | PASS |
| Missing credentials → exit 3; unknown command → exit 2 | PASS |
| Secret-pattern scan over all git-tracked files | PASS (clean) |
| `.env*` excluded via .gitignore | PASS |
| `npm audit` (dev-only deps: typescript, @types/node; zero runtime deps) | PASS (0 vulns) |
| No token-style CLI flags defined in src/ | PASS |

## Known gaps (tracked)
- File-backend token storage pending OS-keychain integration.
- Release signing / npm provenance pipeline is the final roadmap phase.

Threat model summary: token leakage (env/keychain-bound, redaction), webhook spoofing/replay (raw-body verification), rate-limit exhaustion (budget-aware scheduling), over-privileged writes (dry-run defaults, destructive gates), supply chain (OIDC trusted publishing, zero runtime deps).
