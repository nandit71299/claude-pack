---
name: payloadcms
department: web-development
description: Guides the AI agent in building, reviewing, and refactoring PayloadCMS v3 configuration and code — collections, fields, access control, hooks, and the Local API — inside a Next.js-native Payload install.
tags: [payloadcms, cms, headless-cms, nextjs, typescript]
---

# PayloadCMS Skill

## Purpose
Give the AI agent authoritative, project-specific knowledge of how to write, review, and refactor PayloadCMS v3 configuration and integration code — collections, fields, access control, hooks, and how server/client code is allowed to reach Payload — without needing to ask which install style or API surface the project uses.

## When to use
Load this skill when a task involves any of the following:
- Creating or modifying a Payload collection or global (`collections/<Name>.ts`, `globals/<Name>.ts`) or `payload.config.ts` itself
- Writing or updating a reusable field config under `fields/`
- Adding or changing `access` control rules, hooks (`beforeChange`, `afterChange`, `beforeRead`, etc.), or Local API calls
- Writing server-side code (Server Components, Route Handlers, Server Actions) that reads or writes Payload data
- Reviewing a PR that touches any of the above

## Instructions

### Stack detection
Detect the project's actual setup before applying anything below — never assume:
- **Payload presence**: check for a `payload` dependency in `package.json` and a `payload.config.ts` at the project root or `src/payload.config.ts`. If neither is present, this skill doesn't apply — say so rather than forcing Payload conventions onto an unrelated codebase.
- **Language**: check for `tsconfig.json`, `.ts` source files, or a `typescript` entry in `package.json`, the same mechanism every other module in this pack uses. Payload is TypeScript-first — a non-TypeScript Payload project would be highly unusual — but still run this detection rather than assuming TypeScript by default; if a project genuinely has no TypeScript, skip TypeScript-specific guidance (typed collection configs, generated types) and note the mismatch.
- **Install style**: check for an `app/(payload)` route group (or `src/app/(payload)`) — this is the fingerprint of a fresh Payload 3 Next.js-native install, where Payload's admin UI and REST/GraphQL routes are generated into that route group. If it's present, apply this skill's conventions as written. If `payload.config.ts` exists but there's no `app/(payload)` route group — e.g. an older Payload 2 install, or a standalone/non-Next.js integration — apply the same conventions as a baseline (collections-as-source-of-truth, access control in config, Local API access pattern) but call out explicitly that this isn't the standard v3-in-Next.js layout rather than silently forcing the route-group structure onto it.

### Reusability and modular structure
- **Reuse before you build.** Before writing a new collection, field config, or hook, check whether an equivalent already exists. Extend or reuse it rather than writing a near-duplicate.
- **Keep code raw.** Write the direct collection/field config first — no speculative abstraction layers, generic collection factories, or config options nothing currently needs. Generalize once a second real caller needs it, not preemptively.
- **One collection per file.** Every collection lives in its own file, `collections/<Name>.ts`, exporting a single `CollectionConfig` referenced by name in the `collections` array of `payload.config.ts`. Never define multiple unrelated collections in one file (e.g. `collections/content.ts` exporting both `Posts` and `Pages`) — that's the same violation as dumping every helper into one `utils.ts`.
- **Reusable field configs live in `fields/`.** A field shape used across more than one collection — a `slugField()` helper, a shared SEO group, a shared `richText` config — is a function or const exported from `fields/<name>.ts` and imported into each collection that needs it. Never copy-paste the same field definition across collection files; if two collections need the same field shape, that's the signal to extract it to `fields/`.

### One shared Payload client access pattern, full stop
- **Server-side code gets Payload through one shared helper, never ad hoc.** Server Components, Route Handlers, and Server Actions that need the Local API call a single shared helper — conventionally `src/lib/getPayloadClient.ts` — which wraps `getPayload({ config })`. Never call `getPayload({ config })` directly, with a fresh `import config from '@payload-config'`, scattered across individual files. If a second ad hoc `getPayload({ config })` call shows up anywhere outside that helper, that's a violation of this rule, not a legitimate second access point.
- **Client-side code never talks to Payload directly.** A Client Component (`'use client'`) never imports `getPayload`, `payload.config.ts`, or any Payload server internals — it reaches Payload only through the REST API (`/api/<collection>`) or GraphQL API (`/api/graphql`), the same way any external consumer would. Exposing the Local API or config to the browser bundle is a leaked-server-internals risk, not a shortcut.

### Collections and fields as the source of truth
- Schema changes happen in the TypeScript collection config (`collections/<Name>.ts`) — add/remove/modify a field there, not by hand-editing the underlying database schema or writing a raw migration from scratch.
- Payload's own migration system generates the actual database migration from the config diff: run `payload migrate:create` after a schema-affecting config change, and commit the generated migration alongside the config change in the same PR/commit.
- Never skip generating a migration for a schema change "since it's just a dev-time change" — an ungenerated migration means the next environment (staging, CI, another developer's machine) drifts from the config that's checked into git.

### Access control lives in the collection config
- Each collection's `access` property (`read`, `create`, `update`, `delete` functions) is the one place permission logic for that collection lives. The Local API respects `access` the same way the REST and GraphQL APIs do — so there is exactly one place permission logic needs to be correct, not three.
- Never reimplement permission checks ad hoc inside a Route Handler or Server Action that happens to call Payload (e.g. `if (user.role !== 'admin') return 403` written inline before a `payload.find(...)` call) — that logic belongs in the collection's `access` config, where it applies uniformly no matter which API surface the request came through.

### Query only what's needed
- **Specify `depth` explicitly.** Every Local API/REST/GraphQL call that can return populated relationships passes an explicit `depth` value rather than relying on the default — an unset depth can silently over-fetch (populating relationships nothing on the page renders) or under-fetch (leaving a relationship as just an ID when the view needed the populated document).
- **Narrow fields with `select`.** Use Payload 3's `select`/`fields` option for list views and any place that doesn't need a full document — don't fetch every field of every document just to render a list of titles and slugs.
- **Paginate server-side.** Pass `limit`/`page` to the query itself; never fetch an entire collection and then slice or filter the result in application code.

### Hooks
- A hook (`beforeChange`, `afterChange`, `beforeRead`, `beforeValidate`, etc.) is scoped to one specific concern. If a `beforeChange` hook grows to handle multiple unrelated side effects (e.g. slug generation *and* sending a notification email *and* updating a search index), split it into multiple hooks in the collection's `hooks.beforeChange` array, each named for what it does — not one large function with several unrelated branches inside it.
- Hooks live alongside (or are imported into) the collection they belong to — a hook doesn't reach into an unrelated collection's data as a side effect without that being the explicit, documented purpose of the hook.

### Environment/config
- `PAYLOAD_SECRET`, database connection strings, and any third-party API keys referenced in `payload.config.ts` (S3 credentials, email provider keys, etc.) are read from environment variables (`process.env.PAYLOAD_SECRET`, etc.) — never hardcoded as string literals in the config.
- A Client Component never imports anything from `payload.config.ts` or any Payload server module — that file pulls in server-only secrets and Node-only dependencies that must never reach the browser bundle.

### Keeping the codebase clean
- When a collection, field, or hook is removed, remove in the same change: its generated migration (or generate a new migration reflecting the removal), any consumer code that queried it (Local API calls, REST/GraphQL queries, components rendering its data), and regenerate types via `payload generate:types` so `payload-types.ts` no longer references the deleted shape.
- Don't leave stale generated types referencing a deleted collection or field — a type that still describes something that no longer exists in `payload.config.ts` is dead code the same as an unused import.

## Examples

### Consolidating ad hoc Local API calls, unbounded queries, and inline access checks

**Before — anti-pattern to eliminate:**

```ts
// app/(frontend)/posts/[slug]/page.tsx  (OLD — do not write this)
import { getPayload } from 'payload';
import config from '@payload-config';

export default async function PostPage({ params }: { params: { slug: string } }) {
  const payload = await getPayload({ config }); // ad hoc — repeated in every file that needs Payload

  const result = await payload.find({
    collection: 'posts',
    where: { slug: { equals: params.slug } },
    // no depth, no select — over-fetches every relationship on every field
  });

  const post = result.docs[0];
  return <article>{post.title}</article>;
}
```

```ts
// app/api/posts/[id]/route.ts  (OLD — do not write this)
import { getPayload } from 'payload';
import config from '@payload-config';

export async function DELETE(req: Request, { params }: { params: { id: string } }) {
  const payload = await getPayload({ config }); // second ad hoc call, own fresh import
  const user = await getCurrentUser(req);

  if (user.role !== 'admin') {           // permission logic reimplemented here...
    return new Response('Forbidden', { status: 403 });
  }

  await payload.delete({ collection: 'posts', id: params.id });
  return new Response(null, { status: 204 });
}
```

This calls `getPayload({ config })` ad hoc in two places, fetches with no `depth`/`select` bound, and reimplements an admin-only check outside the collection config — the exact same check the Local API's `access.delete` should already be enforcing everywhere `posts` is deleted.

**After — correct pattern:**

```ts
// src/lib/getPayloadClient.ts  (THE single Local API entry point — every server file imports this)
import { getPayload } from 'payload';
import config from '@payload-config';

let cached: Awaited<ReturnType<typeof getPayload>> | null = null;

export async function getPayloadClient() {
  if (!cached) {
    cached = await getPayload({ config });
  }
  return cached;
}
```

```ts
// collections/Posts.ts
import type { CollectionConfig } from 'payload';
import { slugField } from '@/fields/slugField';

export const Posts: CollectionConfig = {
  slug: 'posts',
  access: {
    read: () => true,
    delete: ({ req: { user } }) => user?.role === 'admin', // the one place this check lives
  },
  fields: [
    { name: 'title', type: 'text', required: true },
    slugField(),
  ],
};
```

```ts
// app/(frontend)/posts/[slug]/page.tsx  (NEW)
import { getPayloadClient } from '@/lib/getPayloadClient';

export default async function PostPage({ params }: { params: { slug: string } }) {
  const payload = await getPayloadClient();

  const result = await payload.find({
    collection: 'posts',
    where: { slug: { equals: params.slug } },
    depth: 1,                              // explicit — populate one level of relationships, no more
    select: { title: true, slug: true, content: true }, // only the fields this view renders
    limit: 1,
  });

  const post = result.docs[0];
  return <article>{post.title}</article>;
}
```

```ts
// app/api/posts/[id]/route.ts  (NEW)
import { getPayloadClient } from '@/lib/getPayloadClient';

export async function DELETE(req: Request, { params }: { params: { id: string } }) {
  const payload = await getPayloadClient();

  // No inline role check here — Posts.access.delete already enforces admin-only deletes,
  // and the Local API respects it exactly like the REST/GraphQL APIs do.
  await payload.delete({ collection: 'posts', id: params.id, req });

  return new Response(null, { status: 204 });
}
```

Why it's structured this way:
- `getPayloadClient()` is the one place `getPayload({ config })` is ever called — no file re-imports `@payload-config` and calls `getPayload` itself.
- `depth`, `select`, and `limit` are explicit on every query — the list/detail view fetches exactly what it renders, nothing more.
- The admin-only delete check lives in `Posts.access.delete`, so it applies uniformly whether the delete comes through this Route Handler, the REST API, or the admin UI — the Route Handler no longer needs (or is allowed) to reimplement it.

## Notes
- This module targets Payload 3 running Next.js-native — installed inside an existing Next.js app's `app/(payload)` route group, generating its own admin UI and REST/GraphQL/Local API from `payload.config.ts`, per Payload's current architecture. It is not a separate service to stand up alongside Next.js.
- Pairs directly with the `frontend` module's Next.js conventions section: Payload's generated admin/API routes are still Route Handlers under the hood, so the `frontend` module's "Route Handlers as the backend" guidance (one response shape, centralized error handling where you add custom routes) still applies where this module doesn't already cover it.
- `payload generate:types` output (commonly `payload-types.ts`) is generated, not hand-edited — regenerate it after any collection/field change rather than manually patching the generated file.
