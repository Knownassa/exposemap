name: exposemap-database
description: Work safely on ExposeMap's local PostgreSQL/PostGIS database, migrations, seed data and provenance. Use when starting the database, changing schema through ExposeMap-owned migrations, importing OpenStreetMap data, resetting local data, or debugging migration/test database problems.

# ExposeMap database

## Rules

- ExposeMap owns `db/migrations/`. Never edit `supabase/migrations/` or `drizzle/`; Lovable manages those.
- Migrations are append-only once applied. The runner stores a SHA-256 checksum and rejects edits. Add a new numbered file; reset only the local database.
- Do not seed fictional places or reviews. Genuine data must carry provider, external id, licence and attribution.
- The local container is `exposemap-db`, image `postgis/postgis:17-3.5-alpine`, volume `exposemap-pgdata`, host port `55432`.
- Do not commit `.env`, `.cache/` or database dumps.

## Commands

```sh
bun run db:up
bun run db:status
bun run db:migrate
bun run db:seed
bun run db:test:migrate
bun run db:down
bun run db:reset
```

Local URLs:

```text
postgres://exposemap:exposemap@127.0.0.1:55432/exposemap
postgres://exposemap:exposemap@127.0.0.1:55432/exposemap_test
```

Add a new migration for changes to an applied schema. Reset is destructive and only appropriate for disposable local data.

## Schema expectations

- `places.location` is `geography(Point,4326)`; longitude and latitude are also stored.
- `reviews_one_active_per_user_place_idx` is a partial unique index for pending and published reviews.
- `review_votes` has primary key `(review_id, user_id)` and a self-vote rejection trigger.
- Vote counts are recomputed by `review_votes_refresh_counts`; do not update them by hand.
- `review_reports_one_open_per_user_idx` prevents duplicate open reports.
- `schema_migrations` records applied filenames and checksums.
- `places.category_id` references `categories.id`.

## Importing data

```sh
bun run import:osm
bun run db:seed
```

- Source bbox: configurable via `scripts/regions.ts`. Default: `west=-0.132, south=51.516, east=-0.124, north=51.521` (Bloomsbury). Dhaka region added: `west=90.395, south=23.733, east=90.405, north=23.74` (77 places seeded).
- Output: `db/seed/places-bloomsbury.json`, `db/seed/places-dhaka.json`.
- Cache: `.cache/osm-bloomsbury.xml`.
- Attribution: `© OpenStreetMap contributors`, ODbL-1.0.
- The importer records the extract timestamp; it does not claim live verification.

## New: Seed script

```sh
bun run seed.ts <seed-file> <country-code>
```

- Accepts a seed file path and optional country code (ISO-3166-1 alpha-2).
- Performs idempotent upserts: existing records are not duplicated.
- Example: `bun run seed.ts db/seed/places-dhaka.json BD`

## Testing

Database tests live in `src/test/db.integration.test.ts` and skip when PostgreSQL is unreachable. For the full suite:

```sh
bun run db:up
bun run db:test:migrate
bun run test
```

Do not weaken constraints to make a test pass. If a repository bypasses a rule, fix the repository and keep the database guarantee.

## Troubleshooting

- `ECONNRESET` right after `db:up`: the host probe may have raced the init server; rerun `bun run db:up`.
- Migration checksum error: restore the applied migration and add a numbered migration.
- Test file skipped: start the database and run `bun run db:test:migrate`.
- `PostgreSQL pool error`: idle connection was dropped; the pool logs instead of crashing. Restart the dev server if it cannot recover.