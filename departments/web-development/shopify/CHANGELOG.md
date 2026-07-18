# Changelog — Shopify

- Initial release of the module. This is a brand-new skill/agent pair, not a rewrite — no prior version existed to preserve compatibility with.
  - Scope covers three genuinely distinct Shopify development contexts, detected independently rather than as mutually-exclusive stack variants of one context: **headless storefront** (Storefront API + React/Next.js, pairs with the `frontend` module), **theme development** (Liquid, `config/settings_schema.json`, theme blocks — self-contained, no other module applies), and **app development** (Admin API + Node backend, pairs with the `backend` module).
  - Stack detection identifies which context (or, rarely, which two contexts in a monorepo) applies from `package.json` dependencies and marker files (`shopify.theme.toml`, `shopify.app.toml`) before any convention is enforced.
  - Reusability/modular structure guidance adapted per context: feature-modular `api/` folders for headless, theme blocks/snippets for theme dev, resource-modular modules for app dev.
  - One shared Storefront/Admin API client rule (headless + app contexts) — exactly one client instantiated once, imported everywhere, never constructed per file/request.
  - Query-only-what's-needed guidance expressed as GraphQL field-selection discipline (narrow list queries vs. fuller detail queries).
  - Webhook conventions for app development: one handler per topic, explicit per-topic registration, mandatory HMAC verification before processing.
  - Liquid conventions for theme development: merchant-configurable values via schema settings only, complex logic pushed into named snippets rather than inlined section logic.
  - Environment/secrets rule distinguishing public Storefront tokens (safe client-side) from Admin API tokens/app secrets (server-only, never committed).
  - A worked headless-storefront before/after example: ad hoc per-component Storefront client construction and an over-fetching product query, fixed into a shared client module plus a narrowly-scoped query.
  - The companion agent (`shopify-audit-agent`) is a read-only auditor, matching the `backend-audit-agent`/`frontend-audit-agent` pattern: detects context before applying context-specific checklists, includes explicit repo-wide checks (single API client instance, HMAC verification on every webhook handler, no client-side exposure of Admin tokens/secrets), and never logs an actual discovered secret value — only its file:line location.
