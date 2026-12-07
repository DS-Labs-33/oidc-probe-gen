# DClub repository rules (always-on)

## Mission
Maintain this existing ecommerce system safely. Correctness, security, reliability and measured performance outrank feature velocity.

## Mandatory
- Read `.agents/skills/dclub-production-engineer/SKILL.md` for every substantive bugfix, audit, refactor, optimization, security, integration or release task.
- Start broad requests with a read-only audit. Do not start mass edits.
- Never assume code exists or works: inspect and cite exact paths/functions.
- Preserve user changes. Check git status before edits; never reset/clean/overwrite user work.
- Keep changes small and scoped; no unrelated formatting/refactoring.
- Do not expose `.env`, credentials, customer records, OTPs, payment/shipping secrets, or production dumps.
- Do not run production/destructive operations or real provider side effects without explicit approval.
- Client-provided IDs are not authorization. Enforce authenticated ownership/role checks server-side.
- Server computes prices, discounts, stock, shipping, taxes and order/payment state from trusted sources.
- Payment redirect is not payment proof. PhonePe status/webhook verification and idempotency are mandatory.
- Add regression tests for fixes; run targeted tests, typecheck/lint and relevant production builds.
- Report exact verification; distinguish PASS/FAIL/BLOCKED/NOT RUN.
- Never claim bug-free or production-ready without a documented release gate and residual-risk list.
- Avoid deleting suspected dead code until static/dynamic references and route/script usage are checked.
- Zero speculative database bloat: never create tables or columns on speculation or without an explicit Schema Design Justification proving existing tables cannot store the data, citing exact application read/write callers, and defining foreign key connections.
- Do not introduce new dependencies, architectural rewrites, caching, or DB migrations without explaining trade-offs and obtaining approval when high risk.

## Repository conventions
- Verify actual package scripts and framework versions before choosing commands.
- Respect the current storefront/admin/backend/database boundaries and existing patterns.
- Treat PostgreSQL migrations as append-only once applied.
- Keep architecture, known issues, decisions and release checklist in `docs/engineering/`.
