---
name: shopify
department: web-development
description: Guides the AI agent in building, reviewing, and refactoring Shopify code across three genuinely distinct contexts — headless storefronts (Storefront API + React/Next.js), theme development (Liquid), and app development (Admin API + Node backend) — detecting which one applies before enforcing any convention.
tags: [shopify, ecommerce, liquid, storefront-api, admin-api]
---

# Shopify Skill

## Purpose
Give the AI agent authoritative, project-specific knowledge of how to write, review, and refactor Shopify-related code — headless storefronts calling the Storefront API, theme (Liquid) development, and apps built on the Admin API — without needing to ask which of the three the codebase actually is.

## When to use
Load this skill when a task involves any of the following:
- Writing or reviewing Storefront API GraphQL queries/mutations in a React/Next.js storefront
- Writing or editing `.liquid` files (sections, snippets, templates), `config/settings_schema.json`, or theme blocks
- Building or reviewing a Shopify app: Admin API calls, webhook handlers, OAuth, `shopify.app.toml`
- Reviewing a PR that touches any of the above

## Instructions

### Stack detection
Detect which of the three Shopify contexts this codebase actually is before applying anything below — never assume:
- `@shopify/hydrogen` or `@shopify/storefront-api-client` in `package.json`, alongside a React or Next.js setup → **Headless storefront**.
- A `shopify.theme.toml` file, a `config/settings_schema.json`, and `.liquid` files under `sections/`, `templates/`, or `snippets/` → **Theme development**.
- `@shopify/shopify-api`, `@shopify/shopify-app-remix`, or `@shopify/shopify-app-express` in `package.json`, plus a `shopify.app.toml` → **App development**.
- None of these match → say so explicitly and don't force any Shopify-specific convention onto the codebase.
- If two match at once (rare — e.g. a monorepo with both a `storefront/` app and a `theme/` directory), apply both matching sections to their respective directories and call this out in any report rather than picking one silently.
- Apply **only** the matching context's subsections below — theme development never gets Storefront-client rules, and headless/app-development contexts never get Liquid rules.
- **Language** (headless and app-development contexts only): check for `tsconfig.json`, `.ts`/`.tsx` source files, or a `typescript` entry in `package.json`. If absent, apply the equivalent JS-only guidance. Theme development is Liquid plus vanilla JS (theme-bundled `.js` assets) — TypeScript detection doesn't apply there at all.

### Reusability and modular structure
Apply per context:
- **Headless storefront** — this pairs directly with the `frontend` module's feature-modular structure. Storefront API queries for a feature live in that feature's `api/` folder exactly as the `frontend` module documents (`src/features/<feature>/api/`), alongside `endpoints.ts`-equivalent query definitions and `errorMessages.ts`.
- **Theme development** — sections are self-contained and reusable via Shopify's theme blocks (the newer block architecture: `{% content_for "blocks" %}` and reusable `.liquid` files under `blocks/`) rather than copy-pasting near-identical section files for small variations. Snippets (`snippets/*.liquid`) hold genuinely reusable Liquid logic — a price-formatting snippet, a product-card snippet — never duplicated inline across multiple section files.
- **App development** — this pairs with the `backend` module's resource-modular structure: one module per Shopify resource or webhook topic (`src/modules/products/`, `src/modules/webhooks/orders-paid/`), each self-contained, following the `backend` module's routing/service/validation layering.

### One shared Storefront/Admin API client, full stop (headless + app contexts)
- **Headless storefront**: exactly one configured Storefront API client — instantiated once, e.g. `src/lib/shopify/storefrontClient.ts` using `@shopify/storefront-api-client`'s `createStorefrontApiClient()` — imported everywhere a query runs. Never construct a fresh client per component, per file, or per request.
- **App development**: exactly one configured Admin API client instance (via `@shopify/shopify-api`'s session-aware client, or the framework's own, e.g. `shopifyApp(...).api`) — never a new `shopify-api` instance or a raw `fetch` against `admin/api/...` built ad hoc in a route handler.
- If a second client-construction call (`createStorefrontApiClient(...)` or an equivalent Admin API instantiation) shows up anywhere outside the one shared module, that's a violation of this rule, not a legitimate second client.

### Query only what's needed
- GraphQL naturally scopes a response to the fields requested, but that doesn't mean every query should reach for every field a type exposes. A listing view that renders only title, price, and a thumbnail requests exactly `title`, `priceRange { minVariantPrice { amount currencyCode } }`, and `featuredImage { url altText }` — not the product's full `variants`, `metafields`, or `descriptionHtml` "in case it's needed later."
- Same principle for the Admin API: a webhook handler or list endpoint that only needs an order's `id` and `financial_status` shouldn't request the entire order payload.
- Reserve a fuller query (all variants, full description, all images) for the detail view that actually renders that data — mirror the `frontend`/`database` modules' "narrow list query, fuller detail query" split.

### Webhooks (app development context)
- Each webhook topic gets its own handler, registered explicitly — `orders/paid` and `products/update` are two separate registrations (e.g. two entries in `shopify.app.toml`'s `[webhooks.subscriptions]`, or two separate handler exports when using `@shopify/shopify-app-remix`'s webhook processor), not a single catch-all handler that receives every topic and branches internally on `topic` when the framework supports registering per-topic.
- Every webhook payload is HMAC-verified before any processing happens — using the framework's built-in verification (e.g. `shopify.webhooks.validate` in `@shopify/shopify-api`, or the remix/express package's built-in middleware), never a handler that reads `req.body` and acts on it before verification runs.

### Liquid conventions (theme development context)
- Any value a merchant would reasonably want to customize in the theme editor — a heading's text, a color, a number of products to show, whether a badge is visible — is exposed as a setting in the section/block's `{% schema %}` block and read via `section.settings.<key>`, never hardcoded directly in the Liquid markup.
- Keep Liquid logic in a section file minimal. A wall of `{% if %}`/`{% assign %}` doing real logic (formatting, computing a discount percentage, building a list of variant options) belongs in a clearly-named snippet (`snippets/render-price.liquid`, `snippets/product-badges.liquid`) rendered with `{% render 'snippet-name', param: value %}`, not inlined in the section.
- Never use the deprecated `{% include %}` — always `{% render %}`, which scopes variables explicitly instead of leaking the parent's entire variable scope into the snippet.

### Environment/secrets (headless + app contexts)
- Storefront API tokens are public by design — safe to ship in client-side code/bundles, since the Storefront API is scoped to public read access only.
- Admin API access tokens and app secrets (API secret key, webhook signing secret, session secrets) are never exposed to client-side/browser code and never committed to the repository — read them from environment variables (`process.env.SHOPIFY_API_SECRET`, `process.env.SHOPIFY_ADMIN_ACCESS_TOKEN`), matching the environment-variable pattern established elsewhere in this repo (see the `frontend` module's `NEXT_PUBLIC_` prefix rule for the client/server boundary equivalent).

### Keeping the codebase clean
- When a section, snippet, webhook handler, or query is removed, remove everything that existed only to support it in the same change: now-unused `{% schema %}` settings entries, an orphaned snippet nothing renders anymore, and any now-dead webhook registration (`shopify.app.toml` entry or handler export). Don't leave dead schema settings or unregistered-but-still-present handler files behind "just in case."

## Examples

### Headless storefront: from an ad hoc Storefront client + over-fetching query to a shared client + narrow query

**Before — anti-pattern to eliminate:**

```ts
// src/features/products/ProductListItem.tsx  (OLD — do not write this)
import { createStorefrontApiClient } from '@shopify/storefront-api-client';

export default function ProductListItem({ handle }: { handle: string }) {
  const client = createStorefrontApiClient({
    storeDomain: 'my-shop.myshopify.com',
    apiVersion: '2024-10',
    publicAccessToken: 'shpat_xxx', // hardcoded, and a fresh client per component
  });

  const { data } = client.request(`
    query ProductByHandle($handle: String!) {
      product(handle: $handle) {
        id
        title
        descriptionHtml
        variants(first: 100) { nodes { id title price { amount } sku inventoryQuantity } }
        images(first: 20) { nodes { url altText } }
        metafields(identifiers: [{namespace: "custom", key: "care_instructions"}]) { value }
      }
    }
  `, { variables: { handle } });

  return <div>{data?.product?.title}</div>;
}
```

This builds a new client per component (with the token inlined instead of read from an environment variable), and fetches the product's full variant list, all images, description HTML, and a metafield — none of which a list item actually renders.

**After — correct pattern:**

```ts
// src/lib/shopify/storefrontClient.ts  (THE single Storefront API client — every feature imports this)
import { createStorefrontApiClient } from '@shopify/storefront-api-client';

export const storefrontClient = createStorefrontApiClient({
  storeDomain: process.env.NEXT_PUBLIC_SHOPIFY_STORE_DOMAIN!,
  apiVersion: '2024-10',
  publicAccessToken: process.env.NEXT_PUBLIC_SHOPIFY_STOREFRONT_TOKEN!, // public token — safe client-side
});
```

```ts
// src/features/products/api/queries.ts  (narrowly-scoped query for the list view only)
export const PRODUCT_LIST_ITEM_QUERY = /* GraphQL */ `
  query ProductByHandle($handle: String!) {
    product(handle: $handle) {
      id
      title
      priceRange { minVariantPrice { amount currencyCode } }
      featuredImage { url altText }
    }
  }
`;
```

```tsx
// src/features/products/ProductListItem.tsx  (NEW — imports the shared client, requests only what it renders)
import Image from 'next/image';
import { storefrontClient } from '@/lib/shopify/storefrontClient';
import { PRODUCT_LIST_ITEM_QUERY } from './api/queries';

type Props = { handle: string };

export default async function ProductListItem({ handle }: Props) {
  const { data } = await storefrontClient.request(PRODUCT_LIST_ITEM_QUERY, { variables: { handle } });

  return (
    <div>
      <Image
        src={data.product.featuredImage.url}
        alt={data.product.featuredImage.altText}
        width={300}
        height={300}
      />
      <p>{data.product.title}</p>
      <p>{data.product.priceRange.minVariantPrice.amount} {data.product.priceRange.minVariantPrice.currencyCode}</p>
    </div>
  );
}
```

Why it's structured this way:
- `storefrontClient` is instantiated exactly once and imported everywhere — no component builds its own client, and the token comes from an environment variable rather than being hardcoded.
- `PRODUCT_LIST_ITEM_QUERY` lives in the feature's `api/` folder, per the feature-modular structure this pairs with in the `frontend` module — not inlined as a template string in the component.
- The query requests only `title`, `priceRange`, and `featuredImage` — the fields the list item actually renders — instead of full variants, all images, description HTML, and a metafield. A product detail page would use a separate, fuller query reserved for that view.

## Notes
- This module covers three genuinely different Shopify contexts — headless storefront, theme development, and app development — that do not overlap in tech stack. Always run Stack detection first and apply only the matching section(s); never apply Liquid conventions to a headless storefront or Storefront-client rules to a theme.
- Headless storefront pairs with the `frontend` module (feature-modular structure, React/Next.js conventions apply on top of this skill's Storefront API rules).
- App development pairs with the `backend` module (resource-modular structure, response/error conventions apply on top of this skill's Admin API/webhook rules).
- Theme development is self-contained — no other module in this repo applies to Liquid/theme code.
