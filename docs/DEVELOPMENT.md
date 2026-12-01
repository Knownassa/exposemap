# Development

## Prerequisites

- Bun 1.4 or newer.
- Podman with a working machine.
- Free TCP port `55432` for the local PostGIS container.
- No cloud account, database add-on or API key is required.

The application runs through `bun run dev` on the Node runtime. The build also produces a
Cloudflare Worker artifact; see [Deployment](#deployment) for the known mismatch.

## First setup

```sh
cp .env.example .env
bun install
bun run db:up
bun run db:migrate
bun run db:seed
bun run dev
```

`bun run db:up` starts `postgis/postgis:17-3.5-alpine` as container `exposemap-db` with
volume `exposemap-pgdata`, waits for the container server, then waits for a real host
connection on `127.0.0.1:55432`. That second check matters: the PostGIS image briefly
runs a temporary init server on the same port.

The development database is `exposemap` and the test database is `exposemap_test`.
Both use user/password `exposemap` locally. These credentials are development-only.

## Environment

`.env` is loaded by Bun and Vite. `.env.example` documents the defaults:

| Variable | Purpose | Local default |
| --- | --- | --- |
| `DATABASE_URL` | Server database connection | `postgres://exposemap:exposemap@127.0.0.1:55432/exposemap` |
| `TEST_DATABASE_URL` | Test connection override | Same host/database credentials, `exposemap_test` |
| `PUBLIC_BASE_URL` | Canonical URLs and sitemap origin | `http://localhost:8080` |
| `PRIVACY_SALT` | Salt for rate-limit subject hashes | Development placeholder |
| `SESSION_COOKIE_SECURE` | `Secure` cookie flag | `false` locally |
| `FEATURED_MIN_UPVOTES` | Featured title minimum | `101` |
| `FEATURED_MIN_RATIO` | Featured title minimum ratio | `0.8` |

Never commit real secrets or production database URLs. Change `PRIVACY_SALT` outside
local development, and set `SESSION_COOKIE_SECURE=true` behind HTTPS.

## Database lifecycle

```sh
bun run db:up        # create or start the container and wait for readiness
bun run db:status    # container state and host readiness
bun run db:down      # stop, keep the volume
bun run db:reset     # remove container and volume, recreate both databases
bun run db:migrate   # apply pending migrations to the development database
bun run db:seed      # upsert the OpenStreetMap seed
bun run db:test:migrate
```

Migrations live in `db/migrations/` and run in filename order inside transactions.
Applied filenames and SHA-256 checksums are stored in `schema_migrations`. Editing an
applied migration raises an error; reset the local database instead of trying to patch
the checksum.

Do not edit `supabase/migrations/` or `drizzle/`; those are Lovable-managed. ExposeMap's
schema is independent and reproducible.

### Seed and provenance

```sh
bun run db:seed
bun run import:osm   # regenerate the seed from the live OSM API
```

The seed covers central Bloomsbury, London
(`bbox=-0.132,51.516,-0.124,51.521`) and contains 185 real places with ODbL-1.0
attribution. `import:osm` caches XML under `.cache/osm-bloomsbury.xml`, which is ignored
by Git. The committed JSON keeps setup reproducible.

## Accounts and moderation

Create a local moderator:

```sh
MODERATOR_EMAIL=mod@example.test \
MODERATOR_PASSWORD='local-only-password' \
bun run moderator:create
```

Sign in through the header, then open `/moderation`. Moderators can inspect held
reviews, reports, missing-place requests, corrections and high-vote review candidates.
The script promotes an existing email to `moderator` and replaces its password.

## Testing

```sh
bun run db:up
bun run db:test:migrate
bun run test
```

The suite uses Vitest with jsdom. Database tests connect through
`TEST_DATABASE_URL`/`exposemap_test`; they skip automatically if PostgreSQL is not
reachable. Coverage includes:

- Wilson lower bound and review sorting.
- Place ratings independent of votes.
- Vote add/switch/clear semantics.
- Review risk assessment and held-content behaviour.
- SEO boundaries at 0, 1, 49, 50 and featured titles.
- Featured eligibility at 100 and 101 upvotes, approval and ratio.
- Metadata canonical, robots, Open Graph and JSON-LD.
- UI accessibility for auth and report dialogs.
- PostgreSQL schema, PostGIS, indexes and partial unique constraints.
- Search by name, alias, category and bounds; duplicate detection.
- Public review identity privacy.
- Concurrent vote counts.
- Report uniqueness and moderation queue/actions.
- scrypt hashing and hashed session storage.

Integration tests create their own place and users, then clean up. They do not depend on
the development seed, but they do require a migrated test database.

## Quality commands

```sh
bun run test
bun run lint
bunx tsc --noEmit
bun run build
bun run format    # Prettier write
```

## OSM import notes

- `scripts/import-osm.ts` uses the public OSM API with a project user agent.
- Category classification favours specific public-facing tags over generic office
  buildings.
- Duplicate names are handled by slug suffixes and the unique source key
  `(source_kind, source_external_id)`.
- The importer records the extract timestamp, not a claim of current real-world truth.
  A future refresh must compare timestamps and preserve location history.

## Troubleshooting

### `ECONNRESET` or `ECONNREFUSED` after starting the database

The container may still be in its temporary init phase. Run `bun run db:up` again; it
performs a host `psql` readiness probe before printing success. Check with
`bun run db:status` and `podman logs exposemap-db`.

### Migration changed after being applied

```sh
bun run db:reset
bun run db:migrate
bun run db:seed
bun run db:test:migrate
```

This destroys local data only. Never reset a database that contains content you need.

### Client build says import denied for `**/server/**`

Keep the server-only layer in `src/backend/`, not `src/server/`. Server functions in
`src/api/` must dynamically import backend modules inside handlers. A top-level backend
import from a route or component pulls `pg` and `node:crypto` into the client graph and
fails TanStack's import protection.

### Database test file is skipped

Start PostgreSQL and migrate the test database:

```sh
bun run db:up
bun run db:test:migrate
bun run test
```

### Process exits after an idle database restart

The shared pool logs `PostgreSQL pool error` instead of throwing an unhandled
EventEmitter error. Restart the dev server if the pool cannot recover; the pool
reconnects on the next query.

### Port already in use

Change the host port in `scripts/db.ts` and both URLs in `.env`, or stop the process
using `55432`/`8080`. The Vite dev server defaults to `8080`.

## Deployment

Local verification uses `bun run dev`. `bun run build` succeeds and generates a Nitro
Cloudflare Worker plus `wrangler.json`, but `pg` needs TCP and `node:crypto` scrypt needs
Node compatibility. Do not treat the Worker artifact as deployable until one of these is
chosen:

- a Node host for the existing server layer; or
- a Workers-compatible PostgreSQL driver and password strategy behind the same
  repository interfaces.

`PUBLIC_BASE_URL` must be the real HTTPS origin for canonical URLs, sitemap entries and
Open Graph metadata. Set `SESSION_COOKIE_SECURE=true` in that environment.
