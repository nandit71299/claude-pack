---
name: database
department: web-development
description: Guides the AI agent in designing schemas, writing migrations, and building query/data-access code — detects and applies the right conventions for PostgreSQL + Prisma, PostgreSQL + Knex/raw SQL, or MongoDB + Mongoose, whichever the codebase actually uses.
tags: [postgres, prisma, knex, sql, mongodb, mongoose, migrations, schema, database]
---

# Database Skill

## Purpose
Give the AI agent authoritative, project-specific knowledge of how to design schemas/models, write migrations, and build query/data-access code — without needing to ask which data-store variant the project uses.

## When to use
Load this skill when a task involves any of the following:
- Creating or modifying a Prisma schema, Knex migration/query, or Mongoose model
- Writing or updating a migration (schema/table/collection change)
- Adding or changing query/data-access code that a service layer calls
- Reviewing a PR that touches any of the above

## Instructions

### Stack detection
Detect the project's actual setup before applying anything below — never assume:
- **Language**: check for `tsconfig.json`, `.ts` source files, or a `typescript` entry in `package.json`. If absent, this is plain JavaScript — skip TypeScript-specific guidance (typed models/DTOs, generic query helpers) and apply the equivalent JS-only guidance instead.
- **Variant**: check `package.json` dependencies and the presence of config files.
  - `@prisma/client` present **and** a `schema.prisma` file exists → **PostgreSQL + Prisma** conventions apply.
  - `knex` present, `@prisma/client` absent → **PostgreSQL + Knex/raw SQL** conventions apply.
  - `mongoose` present → **MongoDB + Mongoose** conventions apply.
  - None of the three present → this skill's variant-specific sections don't apply; note that explicitly rather than forcing one variant's conventions onto an unrelated setup.
  - If a project genuinely mixes two (rare — e.g. mid-migration off Knex onto Prisma), apply both sections to their respective files and call this out rather than picking one silently.
- Apply **only** the matching variant's subsection below — the other two are out of scope for this codebase.

### Reusability and modular structure
- **Reuse before you build.** Before writing a new model/schema, migration, or query function, check whether an equivalent already exists. Extend or reuse it rather than writing a near-duplicate.
- **Keep code raw.** Write the direct query/schema first — no speculative abstraction layers (generic repository base classes, query builders nothing currently needs, configurable "just in case" options). Generalize once a second real caller needs it, not preemptively.
- **One schema/model file per entity.** Each table/collection gets its own definition, not a shared file that bundles unrelated entities:
  - Prisma: one `model` block per entity inside `schema.prisma` (Prisma doesn't support splitting the file, but each `model` is self-contained and named after its entity — don't fold two unrelated entities' fields into one model to avoid a join).
  - Knex/raw SQL: table shape lives in its migration file, one table (or one tightly-coupled group, e.g. a table plus its junction table) per migration — never per file elsewhere, since Knex has no schema file, but query modules mirror this per-entity split (see below).
  - Mongoose: one `src/models/<entity>.model.ts` per entity, exporting a single `Schema` and its compiled `model()`.
- **Query modules are resource-scoped.** Query/data-access functions for an entity live together under `src/lib/db/queries/<entity>.ts` (or the project's existing equivalent, e.g. inside `src/modules/<resource>/` if the backend module's resource-modular structure is already in place) — not scattered as ad hoc queries inline in services or controllers.
- **Migrations are organized sensibly.** One migration file per logical schema change, in the migration tool's own timestamped/sequential naming (Prisma's `prisma/migrations/<timestamp>_<name>/`, Knex's `migrations/<timestamp>_<name>.ts`) — never hand-edited out of order and never two unrelated schema changes crammed into one migration.

### Constants
- Never inline a magic string/number (a status enum value, a table/collection name, a default page size, a sort field) directly in a query, migration, or model file.
- Constants belong in a dedicated file at the nearest scope: entity-specific values (e.g. an `OrderStatus` enum's string values, if not modeled natively) in `src/lib/db/constants/<entity>.ts`, values shared across entities (e.g. default pagination size) in `src/lib/db/constants/index.ts`.
- Table/collection names themselves should be referenced through the ORM's own model reference (`prisma.order`, `Order` Mongoose model, Knex's `knex('orders')` via a single exported constant like `TABLES.ORDERS`) rather than typed as a fresh string literal in every query file.

### One shared database client, full stop
- **There is exactly ONE database client/connection instance for the whole app.** This is non-negotiable and is the single most important rule in this module:
  - **Prisma**: exactly one `PrismaClient` is instantiated, once, in `src/lib/db/client.ts`, and every file that needs it imports that instance. Never call `new PrismaClient()` anywhere else — not in a route, not in a service, not "just for this one script."
  - **Knex**: exactly one `knex(config)` instance is created, once, in `src/lib/db/client.ts` (or `src/db/knex.ts`), exported and imported everywhere a query runs. Never call `knex(config)` a second time anywhere in the codebase.
  - **Mongoose**: exactly one `mongoose.connect(...)` call happens at application startup (e.g. `src/lib/db/connect.ts`, invoked once from the app's entrypoint). Never call `mongoose.connect()` per request or per file — Mongoose models attach to the single default connection; a second `connect()` call is a bug, not a second legitimate connection.
- If a second instantiation shows up anywhere in the codebase, that is a violation of this rule, not a legitimate second client — ad hoc per-file/per-request clients exhaust connection pools and defeat prepared-statement caching under load.

### Query optimization
- **Select only the fields/columns actually needed.** Prisma: every query includes an explicit `select` (or a narrow `include`) — never a bare `findMany()`/`findUnique()` with no `select`, which pulls every column. Knex/raw SQL: never `SELECT *`; name the columns the caller actually consumes. Mongoose: use `.select('field1 field2')` (or a projection) rather than fetching the full document when only a subset is needed.
- **Avoid N+1 queries.** Fetching a parent then looping to fetch each child individually is a bug, not a pattern:
  - Prisma: use a single query with `include`/nested `select` for relations instead of looping and querying per-row.
  - Knex/raw SQL: use a proper `JOIN` (or a single `whereIn` batched by the parent IDs) instead of issuing one query per parent row.
  - Mongoose: use `.populate()` (or an aggregation `$lookup`) instead of looping over documents and querying per document.
- **Paginate at the query level, not in application code.** Fetching every row/document and slicing/filtering in JavaScript is a violation — pass limit/offset (Knex: `.limit()`/`.offset()`; Prisma: `take`/`skip` or cursor pagination; Mongoose: `.limit()`/`.skip()`) through to the query itself.

### Migrations
- **Migrations are additive/forward-only.** Once a migration has been applied and merged, it is never edited in place — a schema change after that point is always a new migration file, even to fix a mistake in a previous one.
- **One migration per logical schema change.** Don't bundle an unrelated table addition and a column rename into the same migration file — each logical change gets its own file, so history stays readable and a single migration can be reasoned about (or rolled back) independently.

### Keeping the codebase clean
- When a field, table, or collection is removed, remove all of the following in the same change: the forward migration that drops it (never edit the old migration that created it — add a new one that removes it), the model/schema definition (Prisma `model`/field, Mongoose `Schema` field, Knex table reference), any constants referencing it, and any now-dead query code that read/wrote it. Don't leave a field nulled-out-but-still-queried "just in case."

### Prisma conventions
- Schema lives in exactly one file, `prisma/schema.prisma` — one `model` block per entity, named in PascalCase singular (`model Order`, not `Orders`).
- Migrations are generated, never hand-written: `npx prisma migrate dev --name <change>` in development; `npx prisma migrate deploy` in CI/production. Never manually create a file under `prisma/migrations/` — that defeats Prisma's own drift detection.
- Every query includes an explicit `select` (see Query optimization above) — a bare `prisma.order.findMany()` with no `select`/`include` is a violation, not a shortcut.
- Relations are fetched via `include`/nested `select`, never by looping and issuing a separate `findUnique()` per related row (N+1).
- The single `PrismaClient` instance (see above) is the only thing any service imports — never `import { PrismaClient } from '@prisma/client'` outside of `src/lib/db/client.ts`.

### Knex/raw SQL conventions
- Migrations live under `migrations/`, one per logical change, generated via `npx knex migrate:make <change>` and run via `npx knex migrate:latest`. A migration file exports `up`/`down` — never delete or hand-edit a migration that's already been run; write a new one.
- **Parameterized queries only — no string-interpolated SQL, ever.** Building a query with template-literal interpolation (`` knex.raw(`SELECT * FROM orders WHERE id = ${id}`) ``) is a SQL-injection vulnerability, full stop, not a style nit — always use Knex's query builder (`knex('orders').where('id', id)`) or `knex.raw('... where id = ?', [id])` with bound parameters.
- Query modules are resource-scoped (`src/lib/db/queries/orders.ts`), each function taking typed arguments and returning typed rows — never a raw query string built up ad hoc inside a service function.
- Column lists are always explicit (`.select('id', 'user_id', 'status')`) — never `.select('*')` or a bare `.select()`.

### Mongoose conventions
- One model per file: `src/models/<entity>.model.ts`, exporting a `Schema` and the compiled `mongoose.model('Entity', schema)` — never multiple unrelated schemas defined in one file.
- Schema validation (`required`, `enum`, `min`/`max`, custom validators) lives in the schema definition itself, not re-implemented as ad hoc checks in service code before saving.
- Relations use `ref` + `.populate()` for reads that need related data — never a loop issuing a `findById` per referenced document.
- Indexes needed for a field's actual query patterns (e.g. a field used in every `find` filter) are declared on the schema (`schema.index({ field: 1 })`), not left to be added later "if it gets slow."

## Examples

### Prisma: consolidating an ad hoc client, `SELECT *`-equivalent query, and an N+1 relation fetch

**Before — anti-pattern to eliminate:**

```ts
// src/modules/orders/service.ts  (OLD — do not write this)
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient(); // a fresh client instantiated in this file — violates the one-shared-client rule

export async function getOrdersForUser(userId: string) {
  const orders = await prisma.order.findMany({ where: { userId } }); // no `select` — pulls every column

  // N+1: fetching each order's items with a separate query per order
  for (const order of orders) {
    order.items = await prisma.orderItem.findMany({ where: { orderId: order.id } });
  }

  return orders;
}
```

This instantiates its own `PrismaClient` instead of importing the shared one, fetches every column with no `select`, and issues one extra query per order to fetch its items — an N+1 query pattern that gets slower linearly with the number of orders.

**After — correct pattern:**

```ts
// src/lib/db/client.ts  (THE single PrismaClient — every module imports this, nothing else calls `new PrismaClient()`)
import { PrismaClient } from '@prisma/client';

export const db = new PrismaClient();
```

```ts
// src/lib/db/queries/orders.ts  (resource-scoped query module)
import { db } from '@/lib/db/client';

export async function findOrdersForUser(userId: string) {
  return db.order.findMany({
    where: { userId },
    select: {
      id: true,
      status: true,
      createdAt: true,
      items: {
        select: { id: true, sku: true, quantity: true }, // single query via `include`/nested `select`, not a loop
      },
    },
  });
}
```

```ts
// src/modules/orders/service.ts  (NEW — imports the shared client indirectly via the query module)
import { findOrdersForUser } from '@/lib/db/queries/orders';

export async function getOrdersForUser(userId: string) {
  return findOrdersForUser(userId);
}
```

Why it's structured this way:
- `db` is instantiated exactly once, in `src/lib/db/client.ts` — every query module imports that instance instead of creating its own.
- The query explicitly `select`s only the columns the caller needs, on both `Order` and its nested `items`, instead of pulling every column.
- Nested `select` fetches an order's items in the same round-trip as the order itself — no per-order loop, no N+1.
- The service layer no longer talks to Prisma directly; it calls a resource-scoped query function, keeping the data-access layer swappable and testable in isolation.

## Notes
- This module targets all three variants — PostgreSQL + Prisma, PostgreSQL + Knex/raw SQL, and MongoDB + Mongoose — always detect which one a codebase actually uses (see Stack detection) before applying variant-specific rules; don't apply Prisma conventions to a Knex codebase or vice versa.
- Pairs well with the `backend` module: per backend's conventions, the service layer is the only layer allowed to talk to the database layer — controllers/routes never import the shared DB client directly, and this module's query modules should only ever be called from a service function, not a controller.
