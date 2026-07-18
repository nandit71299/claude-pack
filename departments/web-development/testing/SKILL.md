---
name: testing
department: web-development
description: Guides the AI agent in writing and reviewing unit, component, and end-to-end tests — detects and applies the right conventions for Vitest, Jest, Playwright, or Cypress, whichever combination the codebase actually uses.
tags: [testing, vitest, jest, playwright, cypress, react-testing-library, unit-tests, e2e, qa]
---

# Testing Skill

## Purpose
Give the AI agent authoritative, project-specific knowledge of how to write, review, and refactor test code — unit, component, and end-to-end — without needing to ask which test runner or e2e tool the project uses. This module assumes it pairs with the `frontend` module's React/TypeScript conventions: component and hook tests target the same default-exported components, feature-modular folder structure, and shared API-layer/modal patterns that module documents.

## When to use
Load this skill when a task involves any of the following:
- Writing or updating a unit or component test (`.test.ts`/`.test.tsx`/`.spec.ts`/`.spec.tsx`)
- Writing or updating an end-to-end test (Playwright `*.spec.ts` under `e2e/`, or Cypress `*.cy.ts` under `cypress/e2e/`)
- Adding test fixtures/mock data for a feature
- Reviewing a PR that touches any of the above

## Instructions

### Stack detection
Detect the project's actual setup before applying anything below — never assume. Check `package.json` devDependencies and config files:
- `vitest` in devDependencies + `playwright`/`@playwright/test` present → **Vitest + React Testing Library + Playwright**
- `jest` in devDependencies + `cypress` present → **Jest + React Testing Library + Cypress**
- `vitest` in devDependencies + `cypress` present → **Vitest + React Testing Library + Cypress**
- None of these three combinations match (e.g. `jest` + `playwright`, or no e2e tool at all) → say so explicitly and apply only the unit-test-runner subsection that does match; don't force an e2e section that has no corresponding tool installed.

Also detect whether the codebase's React/TypeScript stack matches the `frontend` module's conventions (feature-modular `src/features/<feature>/` layout, default-exported components, a shared Axios client, TanStack Query). If it does, component/hook tests should exercise the default export directly (`import PropertyCard from './PropertyCard'`, never a named import) and mock the shared API layer (`src/lib/api/client.ts`) rather than the endpoint fetch functions individually. If the frontend module's conventions aren't present in this codebase, note that explicitly and test the components as they're actually structured instead.

Apply **only** the matching variant's subsections below — the other combinations are out of scope for this codebase.

### Reusability and modular structure
- **Test files are colocated with, and mirror the structure of, the source they test.** A test for `src/features/properties/components/PropertyCard.tsx` lives at `src/features/properties/components/PropertyCard.test.tsx`, right next to it — never in a parallel top-level `__tests__/` tree that duplicates the feature-modular source layout from the `frontend` module.
- **Reuse before you build.** Before writing a new test-utils helper, mock, or fixture, check whether an equivalent already exists in the feature's `testFixtures.ts` or the shared `src/test/` helpers. Extend or reuse it rather than writing a near-duplicate.
- **No duplicated mock/fixture data for the same entity across multiple test files.** If two test files both need a mock `Property` object, that object is defined once, in one shared fixtures file, and both files import it — never redefined inline, even slightly differently, in each file.

### One shared test-utils render helper, full stop
- **Exactly one custom render function**, conventionally at `src/test/renderWithProviders.tsx`, wraps a component under test with every provider the real app wraps it with: a fresh `QueryClient` per test (so cache state never leaks between tests), the router, the Redux store, and the theme provider.
- Every component test imports this one helper (`import { renderWithProviders } from '@/test/renderWithProviders'`) instead of `render` from `@testing-library/react` directly. No test file re-wraps `QueryClientProvider`, `Provider` (Redux), or `BrowserRouter` ad hoc — if a component needs a provider the real app supplies, that provider is added to `renderWithProviders` once, not per test file.
- If a test genuinely needs a non-default provider state (e.g. a pre-populated Redux store, or a route other than `/`), `renderWithProviders` accepts options for that (`{ route, preloadedState }`) rather than the test file bypassing the helper to construct its own tree.

### Fixtures/mocks per feature
- Mock data and mock API responses for a feature's tests live in a single file — `src/features/<feature>/testFixtures.ts` — never as inline object literals duplicated across that feature's test files.
- Example: `src/features/properties/testFixtures.ts` exports `mockProperty`, `mockPropertyList`, etc.; every test in `src/features/properties/` that needs a property object imports from here.
- When a fixture needs slight variation for one test (e.g. an archived property), derive it from the shared fixture (`{ ...mockProperty, status: 'archived' }`) rather than hand-writing a second full object.

### Test behavior, not implementation
- Assert on rendered output and user-visible behavior — text content, roles, accessible labels — using Testing Library queries (`getByRole`, `getByText`, `getByLabelText`, `findByRole`) and the public API a consumer would actually use (props in, rendered output / callback calls out).
- Never assert against a component's internal state, a private helper function's return value, or an implementation detail (a specific `useState` value, a hook's internal variable name, the shape of an intermediate computation) that could change without changing what the user sees or does.
- Prefer `userEvent` over `fireEvent` for simulating interaction — it more closely models real user input sequences (focus, keydown, keyup) rather than firing a single synthetic event.
- Query priority follows Testing Library's own guidance: `getByRole` first, then `getByLabelText`/`getByText`, and `getByTestId` only as a last resort when no accessible query is possible — a `data-testid` sprinkled onto every element instead of using accessible roles is itself a violation of this rule.

### Keeping the codebase clean
- When a feature or component is removed, remove its test file(s), its entry in that feature's `testFixtures.ts` (or the whole file if nothing else uses it), and any now-unused additions to `renderWithProviders` (e.g. a provider that existed only for the removed feature) in the same change.
- Never leave an orphaned `.test.tsx`/`.spec.tsx` file testing a component that no longer exists — a passing test suite with a dangling import is still dead code.

### Vitest conventions
- Config lives in `vitest.config.ts` (or the `test` block of `vite.config.ts`), with `environment: 'jsdom'` for component tests and a `setupFiles` entry pointing at `src/test/setup.ts` (imports `@testing-library/jest-dom` matchers).
- Mocking uses `vi.mock('module-path', () => ({ ... }))` and `vi.fn()` — never Jest's `jest.mock`/`jest.fn` in a Vitest codebase, even though the APIs are similar; import `vi` from `'vitest'` explicitly.
- Use `vi.useFakeTimers()` / `vi.advanceTimersByTime()` for time-dependent logic, restored in `afterEach` via `vi.useRealTimers()`.
- Component tests run via `vitest run` (CI) / `vitest` (watch mode); a test file is named `<Component>.test.tsx`, colocated per the Reusability section above.

### Jest conventions
- Config lives in `jest.config.js` (or a `jest` key in `package.json`), with `testEnvironment: 'jsdom'` and `setupFilesAfterEach` pointing at a setup file that imports `@testing-library/jest-dom`.
- Mocking uses `jest.mock('module-path', () => ({ ... }))` and `jest.fn()`. Module mocks that need per-test overrides use `jest.mocked(fn).mockReturnValue(...)` rather than reassigning the mock module's export directly.
- Use `jest.useFakeTimers()` / `jest.advanceTimersByTime()` for time-dependent logic, restored in `afterEach` via `jest.useRealTimers()`.
- Component tests run via `jest` (CI) / `jest --watch`; a test file is named `<Component>.test.tsx`, colocated per the Reusability section above.

### Playwright conventions
- Config lives in `playwright.config.ts` at the repo root, defining `baseURL`, projects (browsers), and the `webServer` command that boots the app under test.
- E2E specs live under `e2e/` (sibling to `src/`, not inside it) and are **organized by user journey, not by component or source file** — e.g. `e2e/checkout-flow.spec.ts`, `e2e/user-signup.spec.ts`, `e2e/property-search.spec.ts` — never `e2e/PropertyCard.spec.ts` mirroring a component name. A single journey spec may exercise many components; it should never be organized to mirror the `src/features/` tree.
- Selectors prefer Playwright's built-in role/text locators (`page.getByRole('button', { name: 'Save' })`) over CSS selectors or `page.locator('.some-class')`, for the same behavior-not-implementation reason as the Testing Library rule above.
- Network mocking (when a journey needs a controlled backend response) uses `page.route()`, scoped to the specific spec that needs it — not a global route override that silently affects every other spec in the suite.

### Cypress conventions
- Config lives in `cypress.config.ts`, defining `baseUrl` and the `e2e` block (`specPattern`, `supportFile`).
- E2E specs live under `cypress/e2e/` and are **organized by user journey, not by component** — same rule as Playwright: `cypress/e2e/checkout-flow.cy.ts`, `cypress/e2e/user-signup.cy.ts`, never a spec per component.
- Custom commands (e.g. `cy.login()`) are defined once in `cypress/support/commands.ts` and reused across specs — never copy-pasted login/setup steps duplicated at the top of every spec file.
- Selectors prefer `cy.findByRole`/`cy.findByText` (via `@testing-library/cypress`, when installed) or `data-cy` attributes over brittle CSS class selectors; network mocking uses `cy.intercept()`, scoped per-spec.

## Examples

### Fixing a component test that re-wraps providers inline and duplicates mock data

**Before — anti-pattern to eliminate:**

```tsx
// src/features/properties/components/PropertyCard.test.tsx  (OLD — do not write this)
import { render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import PropertyCard from './PropertyCard';

function renderCard(propertyId: string) {
  const queryClient = new QueryClient(); // re-wrapped ad hoc, per test file
  return render(
    <QueryClientProvider client={queryClient}>
      <PropertyCard propertyId={propertyId} />
    </QueryClientProvider>
  );
}

test('shows the property address', () => {
  // duplicated here — the exact same shape also appears in PropertyCardContainer.test.tsx
  const mockProperty = { id: '1', address: '123 Main St', status: 'active' as const };
  vi.mock('@/lib/api/properties', () => ({ fetchProperty: () => Promise.resolve(mockProperty) }));

  renderCard('1');
  // asserting on internal state instead of rendered output
  const instance = screen.getByTestId('property-card')._reactInternals;
  expect(instance.memoizedState.address).toBe('123 Main St');
});
```

This re-wraps `QueryClientProvider` inline instead of using a shared helper, duplicates the mock `Property` object also defined in another test file, and asserts against a React internal instead of rendered output.

**After — correct pattern:**

```tsx
// src/test/renderWithProviders.tsx  (THE one shared render helper — every component test imports this)
import { render } from '@testing-library/react';
import type { ReactElement } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { Provider } from 'react-redux';
import { store } from '@/app/store';
import { ThemeProvider } from '@/components/ThemeProvider';

export function renderWithProviders(ui: ReactElement, { route = '/' } = {}) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } }, // fresh client per test — no cache leaking between tests
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <Provider store={store}>
        <MemoryRouter initialEntries={[route]}>
          <ThemeProvider>{ui}</ThemeProvider>
        </MemoryRouter>
      </Provider>
    </QueryClientProvider>
  );
}
```

```ts
// src/features/properties/testFixtures.ts  (ONE shared fixtures file — every properties test imports from here)
import type { Property } from './types';

export const mockProperty: Property = { id: '1', address: '123 Main St', status: 'active' };
export const mockArchivedProperty: Property = { ...mockProperty, id: '2', status: 'archived' };
export const mockPropertyList: Property[] = [mockProperty, mockArchivedProperty];
```

```tsx
// src/features/properties/components/PropertyCard.test.tsx  (NEW — imports the shared helper and shared fixtures)
import { screen } from '@testing-library/react';
import { vi } from 'vitest';
import { renderWithProviders } from '@/test/renderWithProviders';
import { mockProperty } from '@/features/properties/testFixtures';
import PropertyCard from './PropertyCard';

vi.mock('@/lib/api/properties', () => ({
  fetchProperty: () => Promise.resolve(mockProperty),
}));

test('renders the property address and active status', async () => {
  renderWithProviders(<PropertyCard propertyId={mockProperty.id} />);

  expect(await screen.findByText(mockProperty.address)).toBeInTheDocument();
  expect(screen.getByText('active')).toBeInTheDocument();
});
```

Why it's structured this way:
- `renderWithProviders` is the one and only place `QueryClientProvider`/`Provider`/`MemoryRouter`/`ThemeProvider` get wired together — no test file rebuilds this tree, and every test gets a fresh `QueryClient` automatically.
- `mockProperty`/`mockArchivedProperty`/`mockPropertyList` are defined exactly once, in `testFixtures.ts`, and every test for this feature imports from there — no second, slightly different copy of a mock property anywhere else in the codebase.
- The assertion checks rendered text (`findByText(mockProperty.address)`, `getByText('active')`) — the same thing a user actually sees — instead of reaching into React internals or component state.

## Notes
- This module targets all four supported tool combinations — Vitest+Playwright, Jest+Cypress, and Vitest+Cypress, each paired with React Testing Library for component tests — always run Stack detection before applying any variant-specific subsection; never apply Jest conventions to a Vitest codebase or Playwright spec organization to a Cypress suite.
- Pairs well with the `frontend` module: component/hook tests should exercise the default-exported components, the feature-modular `src/features/<feature>/` layout, and the shared Axios client/modal patterns that module documents — mock `src/lib/api/client.ts`'s call sites, not each feature's fetch function individually, so a test's mock matches how the app actually makes requests.
