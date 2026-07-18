# Changelog — Backend

- Rewrote the skill and agent from generic placeholder content to a fully concrete, framework-aware set of conventions, matching the depth established for the `frontend` module (breaking change to what installing this module gives you):
  - Stack detection: language (TS vs JS) and framework (Express / NestJS / Fastify) are detected from the codebase, not assumed — only the matching framework's conventions apply.
  - Reusability and modular structure: resource-modular folders (`src/modules/<resource>/` or Nest's `src/<resource>/`), no cross-module imports, reuse-before-build, no speculative abstraction.
  - Constants extraction, a single shared response envelope, a single centralized error handler, an `errorMessages.ts` fallback file per resource (mirroring the frontend module's pattern), and validate-once-at-the-boundary request validation.
  - Dead-code removal when a feature/endpoint is removed.
  - A worked Express before/after example.
- Replaced the autonomous implementer agent with a read-only auditor, addressable as `@backend-audit-agent`, matching the `frontend-audit-agent` pattern: reads the companion `SKILL.md` as its checklist, detects language and framework before applying framework-specific checks, includes explicit repo-wide checks (single response envelope, single error handler, no cross-module imports), and produces a severity-ranked `backend-audit.md` report. Tool interface changed: dropped `Edit`/`Bash`, added `Write` (report file only). The old implementer agent's behavior is not preserved.
- Initial release of the skill and agent.
