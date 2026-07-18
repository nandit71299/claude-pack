# Changelog — PayloadCMS

- Initial release of the skill and agent (brand-new module, not a rewrite). Targets PayloadCMS 3, the Next.js-native version that installs inside an existing Next.js app's `app/(payload)` route group and generates its own admin UI and REST/GraphQL/Local API from `payload.config.ts`. Key conventions established:
  - Stack detection: Payload presence (`payload` dependency + `payload.config.ts`), TypeScript, and install style (fresh `app/(payload)` route group vs. an older/different integration) are all detected from the codebase, not assumed.
  - Reusability and modular structure: one collection per file under `collections/<Name>.ts`, reusable field configs extracted to `fields/`, reuse-before-build, no speculative abstraction.
  - One shared Payload client access pattern: server-side code goes through a single `getPayloadClient()`-style helper wrapping `getPayload({ config })` — never called ad hoc per file; client-side code only reaches Payload through its REST/GraphQL API, never the Local API or server internals.
  - Collections and fields as the source of truth for schema, with Payload's own `payload migrate:create` generating the actual database migration — no hand-edited schema, no skipped migrations.
  - Access control lives entirely in each collection's `access` property — never reimplemented ad hoc in a Route Handler or Server Action.
  - Query discipline: explicit `depth`, `select`/`fields` narrowing, and server-side `limit`/`page` pagination on every query.
  - Hooks scoped to one concern each, split rather than accumulating unrelated branches.
  - Environment/config: secrets read from environment variables in `payload.config.ts`, never hardcoded; never imported into a Client Component.
  - Dead-code removal (migrations, consumer queries, regenerated `payload-types.ts`) whenever a collection/field/hook is removed.
  - A worked before/after example consolidating ad hoc `getPayload()` calls, unbounded queries, and an inline permission check into the shared-client + explicit-query + collection-`access` pattern.
- Agent is a read-only auditor, addressable as `@payloadcms-audit-agent`, matching the `frontend-audit-agent`/`backend-audit-agent` pattern: reads the companion `SKILL.md` as its checklist, detects TypeScript/Payload/install style before applying checks, includes explicit repo-wide checks (single shared client helper, no ad hoc access-control reimplementation, no Client Component importing server-only Payload internals), and produces a severity-ranked `payloadcms-audit.md` report. Includes an explicit guardrail never to report the value of a secret it finds — only its file:line location.
