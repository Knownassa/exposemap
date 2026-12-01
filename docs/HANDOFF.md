# Engineering handoff

## Current state

The working tree contains pre-existing, uncommitted map, reputation and informational
page work. Preserve it. The current session fixes a root metadata hydration exception,
invalid viewport bounds, stale geolocation callbacks, cross-mode search races and the
majority-negative reputation color. See `docs/VERIFICATION.md` for evidence.

The application remains a limited Bloomsbury pilot backed by PostgreSQL/PostGIS and
optional Neon services. There is no implemented online geographic discovery provider,
canonical external-place resolver, Overture ingestion pipeline or organization
enrichment in this changeset. The new environment flags are placeholders, not working
integrations. No production database, external data or paid service was modified.

## Priority work for the next agent

1. Review `src/components/expose/map.tsx`, `src/hooks/use-geolocation.ts` and
   `src/components/expose/explore.tsx`. Add deterministic component tests for permission
   transitions, request ordering, map teardown and manual camera navigation. The
   The inaccurate CSS-pixel accuracy ring was removed; a geographic accuracy
   representation remains unimplemented.
2. Implement Geoapify behind a server-only adapter. Enforce a shared atomic daily
   budget before requests, protect credentials, validate responses and provenance, and
   provide a database-only fallback. No key is configured here. Do not claim working
   integration until live and mocked tests pass.
3. Design canonical identity resolution and provenance before persisting external
   candidates. A shared coordinate, domain, name or phone alone is never a merge key.
4. Implement bounded Overture extraction with explicit release, bounding box, dry-run,
   source-level license metadata and idempotent import. Verify actual scan costs before
   using Neon. Overture's latest places schema uses `taxonomy` and `basic_category`,
   not the removed `categories` field.
5. Implement Wikidata and optional search as separately rate-limited enrichment
   adapters. Do not fetch arbitrary sites until DNS rebinding, redirects, robots,
   response limits and private-address restrictions are robustly implemented.
6. Audit Neon Auth account deletion, production configuration, caching and personal
   data boundaries; verify in an isolated Neon branch, never reset production.
7. Review all listed upstream skills for licensing and safety before installing; do not
   execute unreviewed skill scripts. Verify Freebuff discovery explicitly, not by
   assuming `.agents/skills` is supported.
8. Complete UI flows, visual-reference review, mobile/accessibility verification and
   measured map performance. Record actual measurements and blockers.

## Existing interfaces and commands

- Database search: `src/backend/repositories/places.ts`; TanStack server functions:
  `src/api/places.ts`. External provider records must not become reviews directly.
- Reputation: `src/domain/reputation.ts`; publication and vote rules:
  `src/backend/repositories/reviews.ts`.
- On-demand project skills currently present: `exposemap-database`,
  `exposemap-frontend`, `exposemap-reviews`. The twelve requested new skills have not
  been reviewed or installed.
- Local setup: `bun run db:up`, `bun run db:migrate`, `bun run db:seed`,
  `bun run db:test:migrate`, `bun run dev`. Verify with `bun run test`,
  `bunx tsc --noEmit`, `bun run lint`, `bun run build` and `bun run build:vercel`.
- The test database is configured separately via `.env.test.local`; do not use a
  production URL as `TEST_DATABASE_URL`.

## Acceptance criteria

Search existing records first; external results are normalized, attributed and
transient until the user selects one. Do not create a canonical place without a
transactional identity check. Never fabricate facts or reviews. Ensure all remote
requests have timeout, budget and privacy controls. Keep anonymous public browsing,
authenticated anonymous authorship, existing review IDs and URL redirects intact.

## Update 2026-12-01 (Freebuff)

- Added keyless Google Maps external search links in Explore results and place pages.
- Added `src/lib/external-search.ts` with Google Maps/Search URL builders (client-safe, no credentials).
- Added `src/domain/geography.ts` provider capability types (no external calls).
- Improved informational pages (About, Ranking, Guidelines, Privacy) editorial layout.
- Verification: tsc clean, 47 tests pass, build succeeds, targeted eslint clean.

## Update 2026-12-01 (Freebuff, pass 2)

- Added server-only provider availability registry (`src/backend/geography/providers.ts`).
- Added `getProviderAvailabilityFn` server function in `src/api/places.ts`.
- Added `src/test/external-search.test.ts` (6 tests) for keyless Google Maps/Search URL builders.
- Verification: tsc clean, 53 tests pass, build succeeds.

## Update 2026-12-01 (Freebuff, pass 3)

- Added `calculateReputationTimeline` to `src/domain/reputation.ts` with `ReputationTimelinePoint` type.
- Added reputation-over-time LineChart to place detail page (recharts).
- Added `src/test/reputation-timeline.test.ts` (3 tests).
- Verification: tsc clean, 56 tests pass, build succeeds.

## Update 2026-12-01 (Freebuff, pass 4)

- Added OpenStreetMap source link ("View on OpenStreetMap") to place detail About section.
- Verification: tsc clean, build succeeds.
