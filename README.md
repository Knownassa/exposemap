# ExposeMap

ExposeMap is an independent place-review site. Public browsing is anonymous; writing
reviews, voting, reporting and moderation require a signed-in account, and reviewer
identity is never shown publicly. A review belongs to a confirmed geographic place,
not to an unlocated brand name.

This repository is the **local MVP**: a working TanStack Start application backed by
PostgreSQL/PostGIS with genuine OpenStreetMap data for a covered pilot area in central
Bloomsbury, London. It is not a public deployment yet, and it does not claim global
coverage.

## What works

- Map/list exploration with search, category filters, map bounds and shared selection.
- Real place records imported from OpenStreetMap with provenance, licence and attribution.
- Place details, review lists, review sorting and separate star ratings.
- First-party accounts with scrypt password hashing and hashed server sessions.
- Anonymous published reviews, one active review per person per place.
- One reversible vote per person per review, no self-voting, database-maintained counts.
- Wilson lower-bound helpfulness ordering; ratings stay independent of vote totals.
- Reports, corrections, missing-place requests and a moderation queue.
- Dynamic titles, canonical URLs, Open Graph, JSON-LD, sitemap and robots rules.
- Automated tests for domain rules, schema constraints, search, auth privacy, votes,
  moderation and SEO boundaries.

## Routes

| Route | Purpose | Indexing |
| --- | --- | --- |
| `/` | Redirects to `/explore` | Redirect |
| `/explore` | Search, filters, map and results list | `index, follow` |
| `/places/$slug` | Place facts, source, reviews and rating | Indexed only with a published review |
| `/moderation` | Private moderation queue | `noindex, nofollow` |
| `/sitemap.xml` | `/explore` plus places that have published reviews | Public |
| `/robots.txt` | Disallows `/moderation` and points to the sitemap | Public |

## Quick start

Prerequisites: [Bun](https://bun.sh/), Podman, and a free port `55432`.

```sh
cp .env.example .env
bun install
bun run db:up
bun run db:migrate
bun run db:seed
bun run dev
```

Open <http://localhost:8080/explore>. The development server reads `.env`
automatically. `.env` is ignored by Git; only `.env.example` is committed.

### Tests and checks

```sh
bun run db:up
bun run db:test:migrate
bun run test
bun run lint
bunx tsc --noEmit
bun run build
```

`bun run test` uses `TEST_DATABASE_URL` when set and otherwise defaults to
`exposemap_test` on the local Podman database. Database integration tests are skipped
automatically when PostgreSQL is not reachable; start the database first for the full
suite.

### Local moderator

Moderation is role-based. Create or promote a local moderator, then sign in with those
credentials:

```sh
MODERATOR_EMAIL=mod@example.test \
MODERATOR_PASSWORD='local-only-password' \
bun run moderator:create
```

## Data and attribution

- Source: OpenStreetMap API map extract for
  `bbox=-0.132,51.516,-0.124,51.521` (central Bloomsbury, London).
- Licence: ODbL-1.0. Attribution: `© OpenStreetMap contributors`.
- The generated seed at `db/seed/places-bloomsbury.json` contains 185 real places and
  their provenance. It is committed so the seed is reproducible without calling a public
  API during setup.
- `bun run import:osm` regenerates the seed from the live OSM API and caches the XML under
  `.cache/` (ignored by Git).
- The earlier fictional demonstration fixture has been removed. No fictional records are
  seeded or served.

## Database

ExposeMap owns its schema in `db/migrations/`. It deliberately does not edit
`supabase/migrations/` or `drizzle/`, which Lovable manages. The local database runs in a
Podman container named `exposemap-db` with a named volume, exposed on port `55432`.

```sh
bun run db:up        # start the container and wait for a real host connection
bun run db:status    # show readiness
bun run db:down      # stop the container, keep data
bun run db:reset     # remove the container and volume, recreate empty databases
bun run db:migrate   # apply db/migrations
bun run db:seed      # upsert the Bloomsbury place seed
```

If an applied migration file changes, reset the local database. Migration checksums are
recorded, so edits to already-applied files are not silently reused.

## Documentation

- [`docs/PRODUCT.md`](docs/PRODUCT.md) — product scope, rules and limits.
- [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) — layers, data model and request flows.
- [`docs/DEVELOPMENT.md`](docs/DEVELOPMENT.md) — setup, commands and troubleshooting.
- [`docs/ROADMAP.md`](docs/ROADMAP.md) — delivered work, next work and blockers.
- [`docs/TASKS.md`](docs/TASKS.md) — requirement status and verification log.
- [`DESIGN.md`](DESIGN.md) — visual tokens and screen patterns.
- [`docs/design/`](docs/design) — design principles, tokens and accessibility notes.

## Deployment status

`bun run build` succeeds, but the generated Nitro output targets Cloudflare Workers.
The current data access uses `pg` over TCP and `node:crypto`, which cannot run unchanged
on the Workers runtime. The MVP is verified with `bun run dev` on Node. A production host
must either run a Node server or move persistence to a Workers-compatible driver
(for example Neon HTTP) before deployment. This is documented as an open blocker rather
than treated as production-ready.

## Licence

Application code is part of the ExposeMap project. OpenStreetMap data remains subject to
ODbL-1.0 and its attribution requirements; see `db/seed/places-bloomsbury.json` and the
source attribution shown in the interface.
