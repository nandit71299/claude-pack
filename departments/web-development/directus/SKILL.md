---
name: directus
department: web-development
description: Guides the AI agent in building, extending, and consuming a Directus headless CMS/backend — covers the instance side (schema, extensions, permissions) and the consumer side (the @directus/sdk client), detecting which applies to the codebase at hand.
tags: [directus, cms, headless-cms, sdk, api, rest, graphql, typescript, backend]
---

# Directus Skill

## Purpose
Give the AI agent authoritative, project-specific knowledge of how to build, extend, and consume Directus — whether the codebase is the Directus instance itself (schema, extensions, permissions), a consumer calling out to a Directus instance over its SDK/REST/GraphQL API, or both in the same monorepo — without needing to ask which side of the integration a task touches.

## When to use
Load this skill when a task involves any of the following:
- Modeling or modifying a Directus collection, field, or relation
- Writing or updating a Directus extension (hook, endpoint, interface, display, panel, or operation) under `extensions/`
- Writing or updating any code that imports `@directus/sdk` — queries, mutations, auth
- Managing Directus roles/permissions or a checked-in permissions/schema snapshot
- Reviewing a PR that touches any of the above

## Instructions

### Stack detection
Detect the project's actual setup before applying anything below — never assume:
- **Directus instance present?** Check for a `directus` dependency in `package.json` (a self-hosted instance ships its own config/extensions), a `directus.config.js`, or `.env` values prefixed `DIRECTUS_` (`DIRECTUS_URL`, `DIRECTUS_ADMIN_TOKEN`, `DIRECTUS_KEY`, `DIRECTUS_SECRET`, etc.).
- **Directus consumer present?** Check for a `@directus/sdk` dependency in `package.json` — this marks a frontend or service that calls out to a Directus instance rather than hosting one.
- **TypeScript**: check for `tsconfig.json`, `.ts`/`.tsx` source files, or a `typescript` entry in `package.json`. If absent, skip TypeScript-specific guidance (typed SDK schemas, `Query<Schema, ...>` generics) and apply the plain-JS equivalent instead.
- Classify the codebase as one of three contexts and apply only the matching sections below:
  - **(a) Directus instance** — schema, extensions, and flows live in this repo. Apply "Schema and permissions as the source of truth" and "Extensions" in full; the SDK-consumer rules don't apply unless the instance repo also has its own admin tooling that consumes the SDK.
  - **(b) Consumer** — a frontend or service with `@directus/sdk` calling out to a Directus instance hosted elsewhere. Apply "One shared Directus SDK client", "Query only what's needed", and "Environment/config" in full; the extension-development and schema-snapshot rules don't apply — this codebase has no `extensions/` folder and shouldn't be told to model collections it doesn't own.
  - **(c) Both, in a monorepo** — apply the instance rules to the instance package/app and the consumer rules to the consumer package/app; don't cross-apply one side's conventions to the other's files just because they share a repo.
- If neither a Directus dependency, `DIRECTUS_`-prefixed config, nor `@directus/sdk` is present, this skill doesn't apply — say so explicitly rather than forcing Directus conventions onto an unrelated codebase.

### Reusability and modular structure
- **Reuse before you build.** Before adding a new collection, extension, or SDK fetch function, check whether an equivalent already exists — a collection that already models the entity, an extension that already handles the event, a fetch function already querying that collection. Extend or reuse it rather than writing a near-duplicate.
- **Keep code raw.** Write the direct implementation first — no speculative abstraction layers, generic extension frameworks, or configuration options nothing currently needs. Generalize once a second real caller needs it, not preemptively.
- **Instance side: one collection = one clearly named entity.** Don't split one real-world entity across two collections for convenience, and don't overload one collection to represent two unrelated entities (e.g. `items` doing double duty as both `products` and `blog_posts`). Custom extensions are organized under `extensions/<type>/<name>/` per Directus's own extension folder convention (e.g. `extensions/hooks/notify-on-order-created/`, `extensions/endpoints/custom-search/`) — never dumped into one giant `extensions/index.js` or a single catch-all hook file.
- **Consumer side: this pairs with the `frontend` module's feature-modular structure.** Directus-related fetch functions live in a feature's `api/` folder exactly like the frontend module documents for its Axios-based API layer — e.g. `src/features/properties/api/directus.ts` holding the feature's `readItems`/`readItem` calls, alongside that feature's existing `endpoints.ts`/`errorMessages.ts`. Don't scatter SDK calls inline in components or hooks.

### One shared Directus SDK client, full stop
- **Exactly one `createDirectus(...)` client instance for the whole consumer codebase**, instantiated once — conventionally `src/lib/directus/client.ts` — and imported everywhere else. Never call `createDirectus(...)` ad hoc per file, per feature, or per request. If a second `createDirectus(` call shows up anywhere, that's a violation of this rule, not a legitimate second client.
- The shared client is where auth is configured once: either a static token via `.staticToken(...)`, or the SDK's own auth composable (`.with(rest()).with(authentication(...))`) for session/refresh-token flows. Feature code never attaches its own auth per call.
- The shared client is also where the transport is composed once — `.with(rest())` and/or `.with(graphql())` depending on which API the project uses — so every feature imports the same fully-configured client rather than re-composing SDK modules per file.

### Schema and permissions as the source of truth
- Collections and fields are modeled through Directus's own data model — the Data Model Studio in the admin UI, or a checked-in schema migration/snapshot (`directus schema snapshot -y ./snapshots/schema.yaml`, applied with `directus schema apply ./snapshots/schema.yaml`). Never bypass this with raw SQL migrations against Directus's underlying Postgres tables (`directus_collections`, `directus_fields`, or the collection's own table) — that leaves Directus's internal metadata out of sync with the actual table and corrupts the Data Model Studio's view of the schema.
- Role and permission changes go through Directus's own permissions system (Settings → Roles & Permissions in the admin UI) or a checked-in permissions snapshot — never granted ad hoc directly against `directus_permissions` with no record of why. A permission change with no snapshot/commit trail is unreviewable and unrecoverable if the role is later rebuilt.
- When a schema or permission change is made, commit the updated snapshot in the same change — a schema snapshot that's stale relative to the live instance defeats the point of having one.

### Query only what's needed
- **Every SDK read specifies an explicit `fields` array.** `readItems('articles')` with no `fields` option fetches every field on every row — never write a bare call like that. Always scope it: `readItems('articles', { fields: ['id', 'title', 'slug'] })`.
- **Filter, sort, and paginate server-side.** Use the SDK's `filter`, `sort`, `limit`, and `page`/`offset` query options — never fetch an entire collection and then filter or paginate it client-side in application code.
- **Use `deep` for relational data fetched in one round trip.** When a query needs related items (e.g. an article's author, or a product's category), express that with the SDK's `fields`/`deep` nested-query syntax in a single call — never loop over a list of parent records issuing a separate `readItem` for each one's relation. This is the same N+1 principle the `database` module applies to ORM relations, just expressed through the Directus SDK instead of raw SQL/ORM calls.

### Extensions
- Each extension type lives in its own `extensions/<type>/<name>/` folder, matching Directus's own convention: `extensions/hooks/<name>/`, `extensions/endpoints/<name>/`, `extensions/interfaces/<name>/`, `extensions/displays/<name>/`, `extensions/panels/<name>/`, `extensions/operations/<name>/`.
- **Scope hooks narrowly.** A hook that only needs to react to one collection's events (e.g. sending a notification when an order is created) is its own extension — `extensions/hooks/notify-on-order-created/` — registered for that specific event (`filter('items.create', ...)` or `action('orders.items.create', ...)`), not folded into one "god hook" file that switches on every collection's every event. A god hook is harder to test, harder to reason about, and turns an unrelated collection's schema change into a risk of breaking notification logic that has nothing to do with it.
- Custom endpoints follow the same per-purpose scoping — one endpoint extension per distinct route/responsibility, not a single extension registering a dozen unrelated routes.

### Environment/config
- `DIRECTUS_URL` and every auth secret (static admin token, OAuth client secret, database credentials) are read from environment variables — never hardcoded in `directus.config.js`, an extension file, or a consumer's client setup.
- A static admin token is never committed to the repo and never exposed to a browser-side consumer (a Client Component, a client-side SDK instantiation, anything that ships to the browser). A public-facing app talks to Directus through a public role with narrowly scoped, per-collection permissions, and/or short-lived user auth (login + refresh token via the SDK's `authentication()` composable) — never the admin token. Treat an admin token referenced anywhere reachable by browser-shipped code as a leaked-secret risk, not a convenience shortcut.

### Keeping the codebase clean
- When a collection, field, or extension is removed on the instance side, remove its schema snapshot entry and any now-dead permission rules referencing it in the same change.
- When the same removal affects a consumer, remove every SDK query, generated/hand-written type, and `fields`/`deep` reference to that collection or field in the same change — don't leave a consumer querying a field that no longer exists in the schema.

## Examples

### Consolidating an ad hoc SDK client, an unscoped read, and an N+1 relation fetch

**Before — anti-pattern to eliminate:**

```ts
// src/features/articles/ArticleList.tsx  (OLD — do not write this)
import { createDirectus, rest, readItems, readItem } from '@directus/sdk';

export default async function getArticles() {
  // a new client instantiated right here, ad hoc
  const directus = createDirectus('https://cms.example.com').with(rest());

  // no `fields` — fetches every column on every row
  const articles = await directus.request(readItems('articles'));

  // N+1: one extra request per article just to get its author's name
  for (const article of articles) {
    const author = await directus.request(readItem('authors', article.author));
    article.authorName = author.name;
  }

  return articles;
}
```

This instantiates a second client inline, fetches every field on every article, and issues one extra round trip per article to resolve its author — the same N+1 shape the `database` module flags for ORM relations.

**After — correct pattern:**

```ts
// src/lib/directus/client.ts  (THE single Directus client — every feature imports this)
import { createDirectus, rest, staticToken } from '@directus/sdk';
import type { Schema } from './schema'; // generated or hand-maintained collection types

const directusUrl = process.env.DIRECTUS_URL;
if (!directusUrl) {
  throw new Error('DIRECTUS_URL is not set');
}

export const directus = createDirectus<Schema>(directusUrl)
  .with(rest())
  .with(staticToken(process.env.DIRECTUS_PUBLIC_ROLE_TOKEN ?? '')); // scoped public-role token, never the admin token
```

```ts
// src/features/articles/api/directus.ts  (feature fetch function — explicit fields + a single deep query)
import { readItems } from '@directus/sdk';
import { directus } from '@/lib/directus/client';

export async function fetchArticles() {
  return directus.request(
    readItems('articles', {
      fields: ['id', 'title', 'slug', { author: ['id', 'name'] }], // deep query resolves the relation in one round trip
      sort: ['-date_published'],
      limit: 20,
    })
  );
}
```

Why it's structured this way:
- Only one place (`src/lib/directus/client.ts`) ever instantiates `createDirectus(...)` — no feature reimplements client setup, and auth is scoped to a public-role token instead of an admin token.
- `fields` is explicit, so the query returns only the columns the list view actually renders.
- The `author` relation is nested directly in `fields` (a `deep`-style query), replacing the per-article `readItem` loop with a single request — no N+1.

## Notes
- This module targets both the Directus-instance side (schema, extensions, permissions) and the consumer side (`@directus/sdk` usage) — always run Stack detection first to determine which applies before applying either section's rules, and apply both independently in a monorepo that has both.
- Pairs well with the `frontend` module — a React/Next.js app is the typical consumer, and its feature-modular `api/` folder convention is exactly where Directus SDK fetch functions belong.
- Pairs well with the `backend` module when a custom Node service also talks to the same Directus instance (e.g. a webhook receiver or a batch job) — that service is a consumer too, and the same single-client and explicit-`fields` rules apply to it.
