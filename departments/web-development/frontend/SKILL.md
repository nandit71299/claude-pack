---
name: frontend
department: web-development
description: Guides the AI agent in building, refactoring, and reviewing React 18 UI components (TypeScript or plain JavaScript, plain React/Vite or Next.js) using the project's approved stack — Tailwind CSS, shadcn/ui, TanStack Query, Redux Toolkit, and Zustand.
tags: [react, nextjs, typescript, tailwind, shadcn, tanstack-query, redux-toolkit, zustand, axios, ui, components]
---

# Frontend Skill

## Purpose
Give the AI agent authoritative, project-specific knowledge of how to write, review, and refactor frontend code across all of the organization's web apps. The agent should be able to make decisions about component structure, styling, data-fetching, and state management without asking for stack clarification.

## When to use
Load this skill when a task involves any of the following:
- Creating or modifying React components (`.tsx`/`.jsx` files under `src/components/`, `src/pages/`, or `src/features/` — or Next.js's `app/`/`pages/` route trees)
- Writing or updating data-fetching logic (`useQuery`, `useMutation`, `QueryClient`, or a Next.js Server Component's `fetch`)
- Managing UI or server-cache state (Zustand stores or Redux Toolkit slices)
- Styling with Tailwind CSS utility classes or extending the design system via shadcn/ui
- Reviewing a PR that touches any of the above

## Instructions

### Stack assumptions
Detect the project's actual setup before applying anything below — never assume:
- **Language**: check for `tsconfig.json`, `.ts`/`.tsx` source files, or a `typescript` entry in `package.json` dependencies. If none are present, this is a **plain JavaScript** codebase — skip every TypeScript-specific rule in this skill (strict mode, `Props` typing, `any`/`unknown` narrowing). Do not flag missing types as a violation in a JS-only project.
- If TypeScript is present, assume **TypeScript strict mode** — `noImplicitAny`, `strictNullChecks`, `exactOptionalPropertyTypes` are all on — unless the file under review says otherwise.
- **Framework**: check for `next` in `package.json` dependencies.
  - Present → this is a **Next.js** project. Apply the Next.js conventions section below *in addition to* everything else in this skill (component authoring, modals, utils, constants, styling, etc. all still apply) — Next.js changes routing and data-fetching, not the rest of the conventions.
  - Also detect the router: an `app/` directory (or `src/app/`) at the project root → **App Router**; a `pages/` directory with no `app/` → **Pages Router** (legacy — note it as legacy in any audit finding, but don't force a migration unless asked). Apply only the matching router's rules.
  - Absent → this is **plain React** (Vite/CRA-style or similar) — the rest of this skill applies as written, with no Next.js-specific rules in scope.

Unless the file under review says otherwise, also assume:
- **React 18** with the new JSX transform (`"jsx": "react-jsx"` in tsconfig — no `import React` needed)
- **Tailwind CSS v3** with the project's design-token config (`tailwind.config.ts`)
- **shadcn/ui** components live in `src/components/ui/` and are never edited directly — customise through variants or wrappers
- **TanStack Query v5** (`@tanstack/react-query`) for all server-state, backed by **Axios** as the HTTP client — no raw `useEffect`/`fetch` combos, and no per-feature `axios.create()` calls (see API layer conventions below)
- **Redux Toolkit** for global cross-feature state that must survive navigation (auth slice, notifications slice, etc.)
- **Zustand** for ephemeral UI state scoped to a feature or page (modal open/close, multi-step form progress, etc.)

### Next.js conventions (Next.js projects only — see Stack assumptions)
- **File-based routing.** App Router: a route is `app/<route>/page.tsx`, its layout is `app/<route>/layout.tsx`, and a server API endpoint is `app/api/<route>/route.ts`. Pages Router (legacy): a route is `pages/<route>.tsx`, an API endpoint is `pages/api/<route>.ts`. Follow whichever router the Stack assumptions detection found — never mix `app/` and `pages/` route trees for the same route.
- **Server Components are the default in App Router.** A file is a Client Component only when it starts with the `'use client'` directive — add that directive only when the component genuinely needs hooks, event handlers, or browser APIs. Don't blanket-add `'use client'` to every file "just in case"; that silently opts a component out of server rendering for no reason.
- **Data fetching splits by component type:**
  - **Server Components** fetch directly using Next's own extended `fetch()`, with explicit caching (`fetch(url, { next: { revalidate: 60 } })`) or `{ cache: 'no-store' }` for always-fresh data. **This is the one deliberate exception to the "Axios only" rule above** — Next's fetch-cache/revalidation integration only works with its own `fetch`, not Axios, so Server Components use `fetch` and everything else still goes through the shared Axios client. Still route the URL through that feature's `endpoints.ts` object (see API layer conventions) — only the transport function changes, not where the path comes from.
  - **Client Components** are unchanged from the rest of this skill: TanStack Query + the shared Axios client (`src/lib/api/client.ts`), exactly as documented in the API layer and data-fetching sections above.
- **Route Handlers as the backend.** When `app/api/*/route.ts` Route Handlers are the actual backend (no separate Node service), the `backend` module's conventions still apply inside them — one response envelope, one centralized error handler, validate-once-at-the-boundary, resource-modular organization — Next.js changes where the code lives, not those rules.
- **Always `next/image` and `next/link`.** A raw `<img>` tag instead of `next/image`'s `Image` component, or a raw `<a>` for internal navigation instead of `next/link`'s `Link`, is a violation — both give up optimization/prefetching Next.js provides for free.
- **Environment variables.** Anything read in a Client Component or the browser must be prefixed `NEXT_PUBLIC_`; anything without that prefix is server-only and must never be referenced from a Client Component — treat a non-prefixed variable read client-side as a leaked-secret risk, not a typo.

### Reusability and modular structure
- **Reuse before you build.** Before writing a new component, hook, util, or constant, check whether an equivalent already exists — a shared component in `src/components/`, a hook in `src/lib/hooks/`, a util in a `utils/` folder, a constant already defined somewhere. Extend or reuse it rather than writing a near-duplicate.
- **Keep code raw.** Write the direct, straightforward implementation first — no speculative abstraction layers, wrapper components/HOCs, or generic configuration options for use cases nothing currently needs. Generalize a piece of code only once a second real caller actually needs that generalization, not preemptively.
- **The folder structure is feature-modular.** Each feature is self-contained under `src/features/<feature>/`, holding its own `components/`, `api/` (`endpoints.ts`, `errorMessages.ts`, fetch functions), `constants.ts`, `utils/`, and types. Only code genuinely used by more than one feature graduates to the shared layer: `src/components/` (shared UI, e.g. `CustomModal`), `src/lib/` (shared api client, utils, constants, query keys/config).
- **No reaching across feature boundaries.** A file under `src/features/a/` never imports from inside `src/features/b/`. If two features need the same piece, that's a signal it belongs in the shared layer (`src/lib/` or `src/components/`) — move it there rather than importing across features or duplicating it in both.

### Component authoring rules
1. **Default export only.** Every component file exports its component as `export default function ComponentName(...)` — never a named export. Nothing else in the file gets a named export either (see rule 3: there should be nothing else to export).
2. Co-locate the component's TypeScript `Props` type directly above the function (TypeScript projects only — see Stack assumptions). Do not use `React.FC`; write the function signature explicitly: `function MyComponent({ prop }: Props)`.
3. **A component file contains only the component** — the default-exported function and its adjacent `Props` type, nothing more. Helper/utility functions, formatting logic, sub-components (even ones only used here), and constants do not belong in a component file:
   - Sub-components → their own sibling file, always (regardless of whether they're reused elsewhere).
   - Helper/utility functions → the utils folder (see the Utils section below) — never inline in the component file, not even a small one-off.
   - Constants → a dedicated constants file (see the Constants section below).
4. Keep components under 200 lines. If a component grows past that after extracting everything non-component per rule 3, it's doing too much — split it into multiple components.
5. Use shadcn/ui primitives (`Button`, `Card`, `Dialog`, `Table`, etc.) before reaching for a custom element.
6. Avoid `any` in TypeScript projects. When a third-party type is genuinely unknown, use `unknown` and narrow it.
7. All async event handlers must handle errors: wrap in `try/catch` or use TanStack Query mutation callbacks (`onError`).

### Constants
- Never define a literal magic string/number, or an exported `const` object, inside a component file.
- Constants belong in a dedicated file at the nearest appropriate scope: feature-specific values go in `src/features/<feature>/constants.ts`; values shared across features go in `src/lib/constants/`.
- `src/lib/queryKeys.ts` (query-key factories) and `src/lib/queryConfig.ts` (cache-timing values like `staleTime`) are this pattern already in use for TanStack Query — follow the same approach for any other constant category (status enums, route paths, validation limits, feature flags, etc.).

### Utils
- Never define a helper/utility function inside a component file — not even a small one-off (a date formatter, a `className` combiner, a validation check). It always goes to a utils folder instead.
- Feature-scoped utilities → `src/features/<feature>/utils/` (e.g. `src/features/properties/utils/formatAddress.ts`).
- Cross-feature utilities → `src/lib/utils/` (e.g. `src/lib/utils/formatCurrency.ts`).
- One utility (or a small tightly-related group) per file inside the utils folder — don't dump every helper into a single catch-all `utils.ts`; that just recreates the "everything in one file" problem the component rule above is trying to avoid.
- Import the utility into whichever component needs it; never redefine the same helper inline in more than one place.

### Modals
- **One shared modal shell for the whole app** — a single base component (conventionally named `CustomModal`, e.g. `src/components/CustomModal.tsx`) that wraps shadcn/ui's `Dialog`/`DialogContent` and standardizes header, close button, sizing, and animation. Never build a one-off modal wrapper inside a feature — every modal composes this shared shell instead of reimplementing `Dialog` from scratch.
- A modal's actual content — the form or body it displays — is its own component file, separate from `CustomModal`, following the normal component-file rules above (default export, nothing but the component in the file). `CustomModal` just provides the chrome; the content component provides what's inside it.
- **Add and edit share one file, never two.** When a modal covers closely-related operations on the same entity — the canonical case being add vs. edit — it is a single component in a single file, e.g. `AddEditUserModal.tsx`, not separate `AddUserModal.tsx` + `EditUserModal.tsx` files. Distinguish the two cases with a prop (e.g. `mode: 'add' | 'edit'` plus optional `initialValues` for edit), not by duplicating the component.
- This combined modal component is shared across every call site that needs it — a table's "Add user" button and its row-level "Edit" action both open the same `AddEditUserModal`, passed different props. Don't let one call site fork its own copy.

### API layer conventions
- **One shared Axios client, full stop.** All HTTP calls go through a single instance at `src/lib/api/client.ts`. Never call `axios.create()` anywhere else in the codebase, and never call raw `fetch()` for application data. If a second `axios.create()` shows up anywhere, that's a violation of this rule, not a legitimate second client.
- The shared client owns both interceptors:
  - **Request interceptor** — attach auth headers/tokens and anything else every request needs (request IDs, locale headers, etc.). Feature code never sets these manually per-call.
  - **Response interceptor** — unwrap `response.data` so call sites work with plain data, not the Axios envelope, and normalize every rejected error into one consistent shape (`{ status, code, message }`) so feature code never has to branch on Axios's raw error shape.
- **Endpoints file per feature.** API paths for a feature live in a single exported object — `src/features/<feature>/api/endpoints.ts` — never as inline string literals scattered through fetch functions or components. Example: `export const propertyEndpoints = { detail: (id) => \`/properties/${id}\`, list: '/properties' };`
- **Error-messages file per feature.** User-facing fallback error copy for a feature lives in a single exported object — `src/features/<feature>/api/errorMessages.ts`. Example: `export const propertyErrorMessages = { FETCH_FAILED: 'Could not load this property. Try again in a moment.', DEFAULT: 'Something went wrong.' };`
- **Fallback rule.** When the API response has no usable `message` — missing, empty, or unparseable — resolve the user-facing message from that feature's `errorMessages.ts` object instead of showing a blank or raw error. Never surface `undefined`, `[object Object]`, or a raw stack trace to the user. See the worked example below for the shared `resolveErrorMessage` helper that implements this.

### Data fetching with TanStack Query
- Every query must have a stable, typed query-key factory. Place key factories in `src/lib/queryKeys.ts`.
- Set `staleTime` explicitly — don't rely on the default of 0. Reference constants in `src/lib/queryConfig.ts`.
- Query/mutation functions call the shared Axios client via a feature's `src/lib/api/<feature>.ts` fetch functions — never inline an HTTP call directly inside a component or a `useQuery`/`useMutation` callback.
- Prefer `useSuspenseQuery` inside a `<Suspense>` boundary over handling `isLoading` manually in render.
- For mutations, invalidate only the affected query keys in `onSuccess`; avoid global `queryClient.invalidateQueries()` with no filter.
- Never store server data in Zustand or Redux — TanStack Query's cache is the single source of truth for server state.

### Query only what's needed, where it's needed
- **Fetch where the data is consumed, not hoisted "just in case."** Call `useQuery`/`useSuspenseQuery` directly in the component that actually needs the data, even if a distant ancestor already queries the same key — TanStack Query dedupes identical query keys automatically, so this does not cause an extra network request. It does remove the need to prop-drill server data through layers of components that don't use it themselves.
- **Request only the fields/shape the view actually renders.** If the API has both a lightweight list endpoint and a fuller detail endpoint, use the narrow one for list/summary views (`propertyEndpoints.list`) and reserve the detail endpoint (`propertyEndpoints.detail`) for the detail view — don't fetch a full record just to render a summary card.
- **Gate queries that depend on not-yet-available data** with TanStack Query's `enabled` option (e.g. don't fire a detail query before its `id` is known) — never fetch and then discard/ignore the result while waiting for a precondition.
- **Paginate and filter at the source.** Pass pagination/filter/search params through to the endpoint (`propertyEndpoints.list({ page, filters })`) rather than fetching every record and slicing or filtering client-side.
- **Don't manually refetch what's already cached.** If a component needs data another component already queried with the same key, let the cache serve it — reach for `queryClient.invalidateQueries` (scoped to the specific key, per the mutation rule above) only when the underlying data has actually changed, not as a default refresh habit.

### State management decision tree
| State type | Tool |
|---|---|
| Server / async data | TanStack Query |
| Auth, permissions, global notifications | Redux Toolkit slice |
| Feature-scoped UI (modals, form steps, sidebar) | Zustand store |
| Local ephemeral (input focus, hover) | `useState` / `useReducer` |

### Styling rules
1. **Tailwind design tokens first, always** — `bg-primary`, `text-muted-foreground`, `border-border`, etc. — over raw utility values or hex codes.
2. If a design needs a color/spacing/radius/etc. that has no existing token, **add it to `tailwind.config.ts`'s `theme.extend` first**. Do not reach for an arbitrary value (`bg-[#1a1a1a]`) or an inline style as a workaround for a missing token.
3. Custom classes (Tailwind arbitrary values, one-off inline styles, hand-written CSS) are a **last resort** — use them only when a value is genuinely impossible to express as a token (e.g. a one-off pixel alignment tied to a third-party embed's fixed dimensions), and leave a comment explaining why no token applies.
4. Utility classes only otherwise — no `<style>` blocks, no CSS Modules.
5. Group Tailwind classes in this order: layout → sizing → spacing → typography → color → border → effect → responsive → state modifiers.
6. Extract repeated class combinations to a `cva()` variant definition (from `class-variance-authority`) when the same pattern appears three or more times.
7. Dark-mode support is required for raw palette utilities: use `dark:` variants for every color class that isn't already a theme-aware token (shadcn/ui semantic tokens like `bg-primary` already adapt automatically via CSS variables and don't need a `dark:` variant).

### Keeping the codebase clean
- When a feature, prop, branch, or component is removed, remove everything that existed only to support it, in the same change: now-unused constants, query keys, Zustand slices/Redux reducers, helper functions, imports, and orphaned files. Don't leave dead code behind "just in case."
- Before finishing a change, scan for now-unreachable code paths (e.g. a `status === 'archived'` branch that can no longer be hit after removing that enum value) and remove those too.

## Examples

### Setting up the shared API layer (Axios client, endpoints, error messages)

```ts
// src/lib/api/client.ts  (THE single Axios instance — every feature imports this, nothing else calls axios.create())
import axios from 'axios';
import { getAuthToken } from '@/lib/auth/token';

export const apiClient = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL,
  timeout: 10_000,
});

// Request interceptor — every outgoing request gets auth attached here, once.
apiClient.interceptors.request.use((config) => {
  const token = getAuthToken();
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// Response interceptor — unwrap the envelope, normalize errors into one shape.
apiClient.interceptors.response.use(
  (response) => response.data,
  (error) => {
    const rawMessage = error.response?.data?.message;
    const message = typeof rawMessage === 'string' && rawMessage.trim().length > 0 ? rawMessage : undefined;
    return Promise.reject({
      status: error.response?.status ?? 0,
      code: error.response?.data?.code,
      message, // undefined when the server gave no usable message — callers fall back via resolveErrorMessage
    });
  }
);
```

```ts
// src/lib/api/resolveErrorMessage.ts  (shared helper — implements the fallback rule above)
export function resolveErrorMessage(error, fallbackMessages, key = 'DEFAULT') {
  return error?.message ?? fallbackMessages[key] ?? fallbackMessages.DEFAULT;
}
```

```ts
// src/features/properties/api/endpoints.ts  (one exported object, per feature)
export const propertyEndpoints = {
  detail: (id) => `/properties/${id}`,
  list: '/properties',
};

// src/features/properties/api/errorMessages.ts  (one exported object, per feature)
export const propertyErrorMessages = {
  FETCH_FAILED: 'Could not load this property. Try again in a moment.',
  DEFAULT: 'Something went wrong loading properties.',
};
```

```ts
// src/lib/api/properties.ts  (feature fetch functions — always go through apiClient + the endpoints object)
import { apiClient } from '@/lib/api/client';
import { propertyEndpoints } from '@/features/properties/api/endpoints';
import { propertyErrorMessages } from '@/features/properties/api/errorMessages';
import { resolveErrorMessage } from '@/lib/api/resolveErrorMessage';

export async function fetchProperty(id) {
  try {
    return await apiClient.get(propertyEndpoints.detail(id));
  } catch (error) {
    throw new Error(resolveErrorMessage(error, propertyErrorMessages, 'FETCH_FAILED'));
  }
}
```

Why it's structured this way:
- Only one place (`client.ts`) ever configures auth headers or error shape — no feature reimplements this per API call.
- `propertyEndpoints` means a URL never has to be typed twice, and a path change is a one-line edit.
- `propertyErrorMessages` guarantees the user always sees a sentence, never a blank state or a raw error object, even when the backend's error payload is missing or malformed.
- `resolveErrorMessage` is the one and only place the fallback logic lives — every feature's fetch functions call it the same way.

### Migrating a raw `useState` + `useEffect` data fetch to TanStack Query with a shadcn/ui Card

**Before — anti-pattern to eliminate:**

```tsx
// src/features/properties/PropertyCard.tsx  (OLD — do not write this)
import { useEffect, useState } from 'react';

type Property = { id: string; address: string; status: 'active' | 'archived' };

export function PropertyCard({ propertyId }: { propertyId: string }) {
  const [property, setProperty] = useState<Property | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch(`/api/properties/${propertyId}`)
      .then(r => r.json())
      .then(data => { setProperty(data); setLoading(false); })
      .catch(err => { setError(err.message); setLoading(false); });
  }, [propertyId]);

  if (loading) return <div>Loading...</div>;
  if (error)   return <div>Error: {error}</div>;
  return <div>{property?.address}</div>;
}
```

This also breaks the export rule (`export function PropertyCard` is a named export — should be `export default`), and the raw `fetch()` call breaks the Axios-only rule — it should go through `fetchProperty` from the API layer example above instead.

**After — correct pattern:**

```tsx
// src/lib/queryKeys.ts  (add once, reuse everywhere)
export const propertyKeys = {
  all:    ['properties'] as const,
  detail: (id: string) => ['properties', id] as const,
};

// src/lib/queryConfig.ts  (cache-timing constants — never inline these in a component)
export const PROPERTY_STALE_TIME_MS = 5 * 60 * 1000; // properties don't change frequently

// src/features/properties/PropertyCard.tsx  (NEW — contains only the component)
import { useSuspenseQuery } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { propertyKeys } from '@/lib/queryKeys';
import { PROPERTY_STALE_TIME_MS } from '@/lib/queryConfig';
import { fetchProperty } from '@/lib/api/properties';

type Props = {
  propertyId: string;
};

export default function PropertyCard({ propertyId }: Props) {
  const { data: property } = useSuspenseQuery({
    queryKey: propertyKeys.detail(propertyId),
    queryFn:  () => fetchProperty(propertyId),
    staleTime: PROPERTY_STALE_TIME_MS,
  });

  return (
    <Card className="w-full max-w-sm border border-border bg-surface shadow-sm dark:bg-surface-dark">
      <CardHeader className="flex flex-row items-center justify-between pb-2">
        <CardTitle className="text-sm font-medium text-primary">
          {property.address}
        </CardTitle>
        <Badge variant={property.status === 'active' ? 'default' : 'secondary'}>
          {property.status}
        </Badge>
      </CardHeader>
      <CardContent>
        <p className="text-xs text-muted-foreground">ID: {property.id}</p>
      </CardContent>
    </Card>
  );
}

// src/features/properties/PropertyCardContainer.tsx  (its own file — Suspense/error-boundary wrapping is not part of PropertyCard itself)
import { Suspense } from 'react';
import { ErrorBoundary } from 'react-error-boundary';
import { Skeleton } from '@/components/ui/skeleton';
import PropertyCard from './PropertyCard';

type Props = { propertyId: string };

export default function PropertyCardContainer({ propertyId }: Props) {
  return (
    <ErrorBoundary fallback={<p className="text-sm text-destructive">Failed to load property.</p>}>
      <Suspense fallback={<Skeleton className="h-24 w-full max-w-sm rounded-lg" />}>
        <PropertyCard propertyId={propertyId} />
      </Suspense>
    </ErrorBoundary>
  );
}
```

Key changes made and why:
- `useState` + `useEffect` removed — loading and error state are now handled by TanStack Query and React Suspense, eliminating three state variables and the manual `useEffect` cleanup risk.
- `PropertyCard` is now `export default function PropertyCard` — no named export.
- `fetchProperty` is a typed API function in `src/lib/api/properties.ts` — fetch logic is not inline in the component, and it goes through the shared `apiClient` + `propertyEndpoints` + `propertyErrorMessages` from the API layer example above, not a raw `fetch()` call.
- `staleTime` is no longer an inline literal — it's `PROPERTY_STALE_TIME_MS`, a named constant in `src/lib/queryConfig.ts`, keeping the component file free of magic numbers.
- `useSuspenseQuery` moves loading/error rendering out of the component body entirely.
- shadcn/ui `Card`, `CardHeader`, `CardContent`, `Badge`, and `Skeleton` replace hand-rolled markup, all via existing design tokens (`bg-surface`, `text-primary`, `text-muted-foreground`) rather than custom classes.
- Tailwind classes follow the layout → color → dark-mode ordering convention.
- `PropertyCardContainer` stays in its own file — Suspense/error-boundary wrapping is a separate concern from `PropertyCard`, not something to fold into the same file.

### A shared modal shell plus one combined add/edit modal

```tsx
// src/components/CustomModal.tsx  (THE one shared modal shell — every modal in the app composes this)
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  children: React.ReactNode;
};

export default function CustomModal({ open, onOpenChange, title, children }: Props) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>
        {children}
      </DialogContent>
    </Dialog>
  );
}
```

```tsx
// src/features/users/components/AddEditUserModal.tsx  (ONE file covers both add and edit — never split into two)
import { useState } from 'react';
import CustomModal from '@/components/CustomModal';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import type { User } from '@/features/users/types';

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  mode: 'add' | 'edit';
  initialValues?: User; // present only in edit mode
  onSubmit: (values: Pick<User, 'name' | 'email'>) => void;
};

export default function AddEditUserModal({ open, onOpenChange, mode, initialValues, onSubmit }: Props) {
  const [name, setName] = useState(initialValues?.name ?? '');
  const [email, setEmail] = useState(initialValues?.email ?? '');

  return (
    <CustomModal open={open} onOpenChange={onOpenChange} title={mode === 'add' ? 'Add user' : 'Edit user'}>
      <div className="flex flex-col gap-4">
        <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Name" />
        <Input value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email" />
        <Button onClick={() => onSubmit({ name, email })}>
          {mode === 'add' ? 'Add user' : 'Save changes'}
        </Button>
      </div>
    </CustomModal>
  );
}
```

Why it's structured this way:
- `CustomModal` owns the `Dialog` chrome once — no feature reimplements header/close/sizing per modal.
- `AddEditUserModal` is the only file for both flows — the users table's "Add user" button opens it with `mode="add"` and no `initialValues`; a row's "Edit" action opens the exact same component with `mode="edit"` and that row's data. There is no separate `AddUserModal.tsx` anywhere.

### Next.js App Router: Server Component fetch vs. Client Component TanStack Query

```tsx
// app/properties/[id]/page.tsx  (Server Component — the default, no 'use client')
import { propertyEndpoints } from '@/features/properties/api/endpoints';
import PropertyActions from './PropertyActions'; // a Client Component, imported and rendered from here

export default async function PropertyPage({ params }: { params: { id: string } }) {
  // Server Components use Next's own fetch, not Axios — this is the one deliberate exception.
  const res = await fetch(`${process.env.API_BASE_URL}${propertyEndpoints.detail(params.id)}`, {
    next: { revalidate: 60 }, // explicit cache/revalidation — Next's fetch integration Axios can't replicate
  });
  const property = await res.json();

  return (
    <div>
      <h1>{property.address}</h1>
      <PropertyActions propertyId={property.id} />
    </div>
  );
}
```

```tsx
// app/properties/[id]/PropertyActions.tsx  (Client Component — needs interactivity, so it opts in)
'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@/lib/api/client'; // the shared Axios client — unchanged for Client Components
import { propertyEndpoints } from '@/features/properties/api/endpoints';
import { propertyKeys } from '@/lib/queryKeys';
import { Button } from '@/components/ui/button';

type Props = { propertyId: string };

export default function PropertyActions({ propertyId }: Props) {
  const queryClient = useQueryClient();
  const { mutate: archiveProperty } = useMutation({
    mutationFn: () => apiClient.patch(propertyEndpoints.detail(propertyId), { status: 'archived' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: propertyKeys.detail(propertyId) }),
  });

  return <Button onClick={() => archiveProperty()}>Archive</Button>;
}
```

Why it's structured this way:
- `PropertyPage` stays a Server Component (no `'use client'`) — it only reads data for initial render, so it uses Next's `fetch` with an explicit `revalidate` window instead of pulling in TanStack Query for something that doesn't need client-side interactivity.
- `PropertyActions` is a separate file specifically because it needs a mutation and a click handler — it opts into `'use client'` only for the piece that actually requires it, not the whole page.
- Both still resolve their URL through `propertyEndpoints`, per the API layer conventions — only the transport (`fetch` vs. the shared `apiClient`) differs by component type.

## Notes
- shadcn/ui components in `src/components/ui/` are generated via `npx shadcn-ui add <component>` — do not hand-edit them. Create a wrapper in `src/components/` if customisation is needed.
- TanStack Query v5 removed the `cacheTime` option — the correct option is `gcTime`.
- When a Zustand store grows beyond three slices or starts holding derived server data, flag it for migration: server state belongs in TanStack Query, global persistent state belongs in Redux Toolkit.
- If a new feature needs API access and its `api/endpoints.ts` or `api/errorMessages.ts` don't exist yet, create them — don't inline the URL or a hardcoded error string "just this once."
- This module targets both TypeScript and plain-JavaScript, and both plain React (Vite/CRA) and Next.js codebases — always run Stack assumptions detection before applying language- or framework-specific rules; don't apply Next.js routing/data-fetching rules to a plain React project or vice versa.
- Pairs well with the `testing` module for writing React Testing Library tests against TanStack Query-powered components (use `createWrapper` with a fresh `QueryClient` in each test).
