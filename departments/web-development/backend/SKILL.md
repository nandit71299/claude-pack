---
name: backend
department: web-development
description: Guides the AI agent in building, reviewing, and refactoring backend API code — detects and applies the right conventions for Express, NestJS, or Fastify, whichever the codebase actually uses.
tags: [node, express, nestjs, fastify, api, rest, typescript, backend]
---

# Backend Skill

## Purpose
Give the AI agent authoritative, project-specific knowledge of how to write, review, and refactor backend API code — routing, validation, error handling, and service/business logic — without needing to ask which framework or pattern the project uses.

## When to use
Load this skill when a task involves any of the following:
- Creating or modifying an API route/controller/handler
- Writing or updating request validation, middleware, or error handling
- Adding or changing service/business-logic code that a route delegates to
- Reviewing a PR that touches any of the above

## Instructions

### Stack detection
Detect the project's actual setup before applying anything below — never assume:
- **Language**: check for `tsconfig.json`, `.ts` source files, or a `typescript` entry in `package.json`. If absent, this is plain JavaScript — skip TypeScript-specific guidance (strict typing, DTO/interface rules) and apply the equivalent JS-only guidance instead.
- **Framework**: check `package.json` dependencies.
  - `@nestjs/core` present → **NestJS** conventions apply.
  - `fastify` present (and `@nestjs/core` absent) → **Fastify** conventions apply.
  - `express` present (and neither of the above) → **Express** conventions apply.
  - None of the three present → this skill's framework-specific sections don't apply; note that explicitly rather than forcing one framework's conventions onto an unrelated setup.
  - If a project genuinely mixes two (rare — e.g. mid-migration), apply both sections to their respective files and call this out rather than picking one silently.
- Apply **only** the matching framework's subsection below — the other two are out of scope for this codebase.

### Reusability and modular structure
- **Reuse before you build.** Before writing a new route, service, validator, or middleware, check whether an equivalent already exists. Extend or reuse it rather than writing a near-duplicate.
- **Keep code raw.** Write the direct implementation first — no speculative abstraction layers, generic base classes, or configuration options nothing currently needs. Generalize once a second real caller needs it, not preemptively.
- **The folder structure is resource-modular.** Each resource/domain is self-contained under `src/modules/<resource>/` (Express/Fastify) or `src/<resource>/` (NestJS, matching Nest's own module convention), holding its own route/controller, service, validators/DTOs, and `constants.ts`. Only code genuinely shared across more than one resource graduates to `src/lib/` (shared utils, the error-message registry, the response envelope helper, etc.).
- **No reaching across module boundaries.** A file under `src/modules/orders/` never imports a service or validator from inside `src/modules/users/` directly. If two modules need the same logic, that logic belongs in `src/lib/`, not duplicated or cross-imported.

### Constants
- Never inline a magic string/number (a status code family, a header name, a default page size) directly in a route/controller/service file.
- Constants belong in a dedicated file at the nearest scope: resource-specific values in `src/modules/<resource>/constants.ts`, values shared across resources in `src/lib/constants/`.

### Response and error conventions
- **One shared response envelope.** Every successful response is shaped by a single helper — `src/lib/http/respond.ts` — never hand-rolled per route (`res.json({ data: ... })` scattered ad hoc). This guarantees every endpoint returns the same shape (`{ data, meta }` or equivalent).
- **One shared error handler.** All errors funnel through a single centralized error-handling middleware (Express/Fastify: registered once at app setup; NestJS: a single global exception filter). Routes/controllers throw a typed error (e.g. `ApiError`); they never write an error response directly.
- **Error-messages file per resource.** User-facing/API-facing fallback error copy for a resource lives in a single exported object — `src/modules/<resource>/errorMessages.ts` — mirroring the frontend module's `errorMessages.ts` convention. When an unexpected/unlabeled error occurs, the centralized error handler resolves a message from the relevant resource's file rather than leaking a raw stack trace or `undefined` to the client.
- **Validate once, at the boundary.** Request validation (body/params/query) happens once, at the route/controller boundary, using one schema per endpoint (whichever schema library the project already uses — Zod, class-validator, or the framework's own, per Stack detection). Service/business-logic functions assume already-validated input; they don't re-validate.

### Keeping the codebase clean
- When an endpoint, field, or service function is removed, remove everything that existed only to support it in the same change: now-unused validators, constants, error-message entries, and imports. Don't leave dead code behind "just in case."
- Before finishing a change, scan for now-unreachable branches (e.g. a status value no longer produced anywhere) and remove those too.

### Express conventions
- Routes live in `src/modules/<resource>/routes.ts`; the router only wires HTTP verb + path + middleware + controller — no business logic inline in the route definition.
- Controllers (`src/modules/<resource>/controller.ts`) parse/validate the request, call the service layer, and pass the result to the shared response envelope. They never contain query/business logic themselves.
- Service functions (`src/modules/<resource>/service.ts`) contain the actual business logic and are the only layer allowed to talk to the database layer — controllers never import a database client directly.
- Errors are thrown as typed `ApiError` instances and caught by one `app.use(errorHandler)` registered last, after all routes.

### NestJS conventions
- Follow Nest's own module/controller/provider structure per resource (`src/<resource>/<resource>.module.ts`, `.controller.ts`, `.service.ts`) — this already satisfies the resource-modular structure above.
- Validation via DTOs decorated with `class-validator`, enabled globally through a single `ValidationPipe` — never manual `if (!body.x)` checks inside a controller.
- A single global `AllExceptionsFilter` (registered via `app.useGlobalFilters(...)` in `main.ts`) is the one place that turns thrown exceptions into responses — no controller catches and formats an error response itself.
- Business logic lives in the service (`@Injectable()`), never in the controller — controllers only orchestrate: call the service, return its result.

### Fastify conventions
- Routes are registered via plugins, one per resource (`src/modules/<resource>/routes.ts`, registered with `fastify.register(...)`), each declaring its JSON schema for request/response validation inline in the route options — this is Fastify's own built-in validation layer, so don't add a second parallel validation library on top of it.
- Handlers stay thin — parse/validate (via the route schema) then delegate to the service layer; no business logic inside the route handler itself.
- One shared `setErrorHandler` (registered once on the top-level Fastify instance) is the single place errors become responses — route handlers throw, they don't catch-and-format.

## Examples

### Express: moving inline logic and ad hoc error handling into the layered structure

**Before — anti-pattern to eliminate:**

```ts
// src/routes/orders.ts  (OLD — do not write this)
router.post('/orders', async (req, res) => {
  if (!req.body.userId || !req.body.items?.length) {
    return res.status(400).json({ error: 'Invalid order' });
  }
  try {
    const order = await db.query('INSERT INTO orders ...', [req.body.userId, req.body.items]);
    res.json(order);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});
```

This inlines validation, business logic, database access, and error formatting all in the route — and hand-rolls its own response/error shape.

**After — correct pattern:**

```ts
// src/modules/orders/errorMessages.ts
export const orderErrorMessages = {
  CREATE_FAILED: 'Could not place this order. Please try again.',
  DEFAULT: 'Something went wrong processing this order.',
};

// src/modules/orders/validators.ts
import { z } from 'zod';
export const createOrderSchema = z.object({
  userId: z.string().uuid(),
  items: z.array(z.object({ sku: z.string(), quantity: z.number().int().positive() })).min(1),
});

// src/modules/orders/service.ts
export async function createOrder(input: CreateOrderInput) {
  return db.orders.create(input); // service is the only layer touching the DB
}

// src/modules/orders/controller.ts
import { respond } from '@/lib/http/respond';
import { createOrderSchema } from './validators';
import { createOrder } from './service';
import { ApiError } from '@/lib/http/apiError';
import { orderErrorMessages } from './errorMessages';

export async function createOrderController(req, res, next) {
  const parsed = createOrderSchema.safeParse(req.body);
  if (!parsed.success) {
    return next(new ApiError(400, orderErrorMessages.CREATE_FAILED, parsed.error));
  }
  const order = await createOrder(parsed.data);
  respond(res, 201, order);
}

// src/modules/orders/routes.ts
router.post('/orders', createOrderController);

// src/app.ts  (registered once, last)
app.use(errorHandler);
```

Why it's structured this way:
- The route only wires the path to the controller — no logic in `routes.ts`.
- Validation happens once, via a schema, at the controller boundary — the service trusts its input.
- The service is the only place that touches the database.
- Errors are thrown as `ApiError` and formatted in exactly one place (`errorHandler`), using `orderErrorMessages` for the user-facing text — never hand-rolled per route.

## Notes
- This module targets Express, NestJS, and Fastify — always detect which one a codebase actually uses (see Stack detection) before applying framework-specific rules; don't apply Express conventions to a NestJS codebase or vice versa.
- Pairs well with the `database` module for how the service layer should talk to the data layer, and with `testing` for how controllers/services should be covered.
