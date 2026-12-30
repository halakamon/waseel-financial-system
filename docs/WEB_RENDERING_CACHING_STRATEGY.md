# Waseel Web — Rendering & Caching Strategy Registry

This document is the living architectural registry for `web/` (Next.js 16.5 App Router). Every page, layout, and component must declare an intentional **rendering strategy** and **caching strategy**, updated whenever a new route or component is added.

---

## 1. Core Architectural Context

### Why Waseel Uses **Hybrid RSC (Static Shells + Client Islands)** Instead of Authenticated SSR
- Authentication tokens (`accessToken` + `refreshToken`) are stored in browser `localStorage` via `@shared/stores` (`createAuthStore`) and refreshed through `@shared/api` (`createWaseelApi` single-flight `401` refresh mutex) so `web/` and `mobile/` (Expo) share identical auth and API code.
- Next.js Server Components execute on the server and **cannot read `localStorage`**.
- Therefore, every route uses a **Static Server Component Shell (`○ Static`)** that pre-renders HTML structure, fonts, and route `metadata` at build time, while authenticated data fetching and state transitions live inside colocated **Client Islands (`_components/*Client.tsx`)**.
- **Future Upgrade Path:** If `web/` later adopts an `HttpOnly` Cookie BFF proxy (`/api/auth/*`) for XSS hardening and server-side `<Suspense>` streaming over `INTERNAL_API_URL`, every `page.tsx` is already a Server Component ready to call server fetchers directly.

---

## 2. Engineering Rules (Mandatory for Every New Page & Component)

### Rendering Rules
1. **Route Entries (`layout.tsx`, `page.tsx`) MUST be Server Components.** Never place `'use client'` at the top of a `page.tsx`. Export route `metadata` on the server and delegate interactive UI to `_components/*Client.tsx`.
2. **Keep `'use client'` boundaries as deep as possible.** Pure presentational components without React hooks or browser APIs (`Card`, `Badge`, `PageHeader`, `Alert`, `Button`, `Input`, `Select`) MUST omit `'use client'` so they remain Server/Client agnostic.
3. **Only add `'use client'` when truly required:** React state/effects (`useState`, `useEffect`), Zustand store subscriptions, browser APIs (`window`, `localStorage`, `window.print()`), or components whose contract requires client-only function callbacks (`Pagination`, `Modal`).

### 3-Tier Caching Policy (Financial Correctness First)
| Tier | Strategy | Applied To | Invalidation |
|---|---|---|---|
| **Tier 1: Build-Time Static (`○ Static`)** | Next.js static prerendering | Layouts, `page.tsx` shells, Tailwind CSS, `IBM Plex Sans Arabic` font | Replaced atomically on each Docker image build/deploy |
| **Tier 2: Client Reference Cache (SWR, 60s TTL)** | Zustand `persist` in `localStorage` (`useReferenceStore`) | Active currencies, latest exchange rates, active parties list (used for form dropdowns across Transfers/Payments/Settlements) | Auto-stale after 60s + explicit invalidation via `refreshParties()` / `refreshRates()` on every mutation |
| **Tier 3: Strictly Uncached (`no-store`)** | `fetchCache: 'no-store'` in `web/src/lib/platform.ts`, component memory only | Dashboard KPIs, Parties admin table, Currencies admin table (includes inactive rows), Exchange rate history, Transfers, Payments, Settlements, Balances, Statements, Audit Logs, Users, Sync Devices | Re-fetched on filter/page change, manual refresh, or post-mutation reload; never persisted to `localStorage` or Next.js Data Cache |

---

## 3. Page & Layout Registry

| File | Rendering Strategy | Caching Strategy | Why |
|---|---|---|---|
| `src/app/layout.tsx` | **Server Component (`○ Static`)** | **Tier 1 (Build-Time Static)** | Loads `IBM Plex Sans Arabic` via `next/font/google`, sets `lang="ar" dir="rtl"`, and defines the global title template. Contains zero user-specific or runtime state. |
| `src/app/login/page.tsx` | **Server Component (`○ Static`)** | **Tier 1 (Build-Time Static)** | Exports login route `metadata` and renders `<LoginFormClient />` without pulling route metadata or static shell into JS unnecessarily. |
| `src/app/(dashboard)/layout.tsx` | **Server Component (`○ Static` Shell)** | **Tier 1 (Build-Time Static)** | Composes `<AuthGuard>` and `<AppShell>` at the route-group boundary without marking the layout itself `'use client'`. |
| `src/app/(dashboard)/page.tsx` | **Server Component (`○ Static` Shell)** | **Tier 1 (Build-Time Static)** | Exports dashboard `metadata` and mounts `<DashboardOverviewClient />`. |
| `src/app/(dashboard)/parties/page.tsx` | **Server Component (`○ Static` Shell)** | **Tier 1 (Build-Time Static)** | Exports Parties route `metadata` and mounts `<PartiesClient />`. |
| `src/app/(dashboard)/currencies/page.tsx` | **Server Component (`○ Static` Shell)** | **Tier 1 (Build-Time Static)** | Exports Currencies route `metadata` and mounts `<CurrenciesClient />`. |
| `src/app/(dashboard)/{transfers,payments,settlements,ledger,users,audit-logs,sync}/page.tsx` | **Server Component (`○ Static` Shell)** | **Tier 1 (Build-Time Static)** | Currently static placeholder shells with route `metadata`; each will mount a dedicated `_components/*Client.tsx` island in Phases W3–W4. |

---

## 4. Client Island Registry (`_components/`)

| File | Rendering Strategy | Caching Strategy | Why |
|---|---|---|---|
| `src/app/login/_components/LoginFormClient.tsx` | **Client Component (`'use client'`)** | **Tier 3 (`no-store`)** — writes session tokens to `useAuthStore` | Needs controlled form state, Zod client validation, `localStorage` session hydration check, and `router.replace('/')`. Auth mutations are never cached. |
| `src/app/(dashboard)/_components/DashboardOverviewClient.tsx` | **Client Component (`'use client'`)** | **Tier 3 (`no-store`)** | Reads RBAC permissions from `useAuthStore`, switches active currency chips interactively, and fetches live `/ledger/summary` KPIs that must reflect real-time transfers, payouts, and balances. |
| `src/app/(dashboard)/parties/_components/PartiesClient.tsx` | **Client Component (`'use client'`)** | **Tier 3 (`no-store`)** for table & live balances + **Tier 2 invalidation** (`refreshParties()`) on create/edit | Requires debounced search, type/status filters, pagination, CRUD modals, and live multi-currency party balances (`GET /parties/:id`). Invalidates `useReferenceStore` after mutations so dropdowns elsewhere stay fresh. |
| `src/app/(dashboard)/currencies/_components/CurrenciesClient.tsx` | **Client Component (`'use client'`)** | **Tier 3 (`no-store`)** for admin table & rate history + **Tier 2 invalidation** (`refreshRates()`) on create/edit/sync/manual rate | Admin table must display both active and inactive currencies (unlike `useReferenceStore`, which caches `onlyActive: true` for forms) and real-time exchange rate history. Invalidates `useReferenceStore` after every rate or currency change. |

---

## 5. Layout, Platform & UI Component Registry

| File | Rendering Strategy | Caching Strategy | Why |
|---|---|---|---|
| `src/lib/platform.ts` | **Client Module (`'use client'`)** | **Tier 2 (`useReferenceStore` 60s TTL)** + **Tier 3 (`fetchCache: 'no-store'` on `waseelApi`)** | Binds `@shared` store factories to `window.localStorage` (with `memoryStorage` SSR fallback) and configures the single-flight `401` refresh HTTP client with `cache: 'no-store'`. |
| `src/lib/domain-options.ts` | **Shared Pure Module (No `'use client'`)** | **Build-Time Constant** | Static Prisma-aligned enum arrays and Arabic label maps with zero runtime dependencies. |
| `src/components/layout/nav.ts` | **Shared Pure Module (No `'use client'`)** | **Build-Time Constant** | Static navigation tree and RBAC permission declarations. |
| `src/components/layout/AuthGuard.tsx` | **Client Component (`'use client'`)** | **Tier 3 (`no-store` `/auth/me`)** + warms **Tier 2 (`refreshAll()`)** | Hydrates `useAuthStore` from `localStorage`, verifies live token validity against `/auth/me`, redirects unauthenticated users to `/login`, and warms the 60s reference cache once authenticated. |
| `src/components/layout/AppShell.tsx` | **Client Component (`'use client'`)** | Reads `useAuthStore` (in-memory/persisted session) | Uses `usePathname()`, mobile drawer toggle state, RBAC nav filtering, and logout mutation (`/auth/logout`). |
| `src/components/layout/ModulePlaceholder.tsx` | **Server Component (No `'use client'`)** | **Tier 1 (Build-Time Static)** | Pure static presentation shell; zero client JS shipped. |
| `src/components/ui/Card.tsx` | **Server/Shared Component (No `'use client'`)** | **Stateless** | Pure layout container with flat dark-mode styling; no hooks or browser APIs. |
| `src/components/ui/Badge.tsx` | **Server/Shared Component (No `'use client'`)** | **Stateless** | Pure semantic pill component. |
| `src/components/ui/PageHeader.tsx` | **Server/Shared Component (No `'use client'`)** | **Stateless** | Pure heading bar; accepts optional server or client `action` slot. |
| `src/components/ui/Alert.tsx` | **Server/Shared Component (No `'use client'`)** | **Stateless** | Pure status banner; zero interactivity. |
| `src/components/ui/Button.tsx` | **Server/Shared Component (No `'use client'`)** | **Stateless** | Pure styled `<button>`; omitting `'use client'` lets it work inside both Server Components (e.g., native `<form>` submit) and Client Islands. |
| `src/components/ui/Input.tsx` | **Server/Shared Component (No `'use client'`)** | **Stateless** | Pure styled `<input>` wrapper; no internal state or hooks. |
| `src/components/ui/Select.tsx` | **Server/Shared Component (No `'use client'`)** | **Stateless** | Pure styled `<select>` wrapper; no internal state or hooks. |
| `src/components/ui/Modal.tsx` | **Client Component (`'use client'`)** | **Stateless** | Uses `useEffect` + `window.addEventListener('keydown')` for `Escape` key dismissal. |
| `src/components/ui/Pagination.tsx` | **Client Component (`'use client'`)** | **Stateless** | Requires an interactive `onPageChange` callback prop that cannot cross a Server→Client boundary. |

---

## 6. Phase W3 Additions (DFD 4.0–6.0 Core Operations)

| File | Rendering Strategy | Caching Strategy | Why |
|---|---|---|---|
| `src/app/(dashboard)/transfers/page.tsx` | **Server Component (`○ Static` Shell)** | **Tier 1 (Build-Time Static)** | Exports Arabic route `metadata` and mounts `<TransfersClient />`. |
| `src/app/(dashboard)/transfers/_components/TransfersClient.tsx` | **Client Component (`'use client'`)** | **Tier 3 (`no-store`)** for list/detail/cancel + **Tier 2 (`useReferenceStore`)** for party/currency/rate dropdowns | Interactive filters (`status`, derived `isSettled`, debounced search), live `useTransferPreview` decimal math, and uncached `settlementSummary` / `allocationSummary`. |
| `src/app/(dashboard)/payments/page.tsx` | **Server Component (`○ Static` Shell)** | **Tier 1 (Build-Time Static)** | Exports route `metadata` and mounts `<PaymentsClient />`. |
| `src/app/(dashboard)/payments/_components/PaymentsClient.tsx` | **Client Component (`'use client'`)** | **Tier 3 (`no-store`)** for payments list, detail, and eligible transfer allocation picker + **Tier 2 (`useReferenceStore`)** for party/currency pickers | `0..N` transfer allocation picker must query live transfer states to prevent over-allocation. |
| `src/app/(dashboard)/settlements/page.tsx` | **Server Component (`○ Static` Shell)** | **Tier 1 (Build-Time Static)** | Exports route `metadata` and mounts `<SettlementsClient />`. |
| `src/app/(dashboard)/settlements/_components/SettlementsClient.tsx` | **Client Component (`'use client'`)** | **Tier 3 (`no-store`)** for approval queue, details, candidate transfers/payments, and maker-checker mutations + **Tier 2 (`useReferenceStore`)** for party/currency pickers | Approval queue (`DRAFT` / `PENDING_APPROVAL` / `POSTED` / `REJECTED` / `VOIDED`) and remaining settleable capacities must never serve cached state. |
| `src/components/ui/ReasonModal.tsx` | **Client Component (`'use client'`)** | **Stateless (No Cache)** | Holds local reason form state, validates via `@shared` `reasonSchema`, and delegates cancel/reject/void mutations to parent islands. |
| `src/app/(dashboard)/ledger/_components/BalancesTab.tsx` | **Client Component (`'use client'`)** | **Tier 3 (`no-store`)** for `/ledger/balances` + **Tier 2 (`useReferenceStore`)** for filters | Isolates multi-currency balance table state and currency totals from statement printing. |
| `src/app/(dashboard)/ledger/_components/StatementTab.tsx` | **Client Component (`'use client'`)** | **Tier 3 (`no-store`)** for `/ledger/parties/:id/statement` | Chronological running-balance ledger with date range filters and A4 print styling. |
