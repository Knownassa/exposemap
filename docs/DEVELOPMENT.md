# Development

## Prerequisites

- Bun 1.4 or newer.
- Node.js 24, Podman, and the PostgreSQL `psql` client.
- Free TCP port `55432` for the local PostGIS container.
- No cloud account, database add-on or API key is required.

The application runs through `bun run dev` on Node. See [Deployment](#deployment) for
the separate Vercel build.

## First setup

```sh
cp .env.example .env
bun install --frozen-lockfile
bun run db:up
bun run db:migrate
bun run db:seed
bun run dev
```

`bun run db:up` starts `postgis/postgis:17-3.5-alpine` as container `exposemap-db` with
volume `exposemap-pgdata`, waits for the container server, then waits for a real host
connection on `127.0.0.1:55432`. The image briefly runs a temporary init server, so the
script checks host connectivity before it ensures the test database exists.

The development database is `exposemap` and the test database is `exposemap_test`.
Both use user/password `exposemap` locally. These credentials are development-only.

## Environment

`.env` is loaded by Bun and Vite for local Podman development. Keep the environments separate:

| File | Used for |
| --- | --- |
| `.env` | Local app and development database |
| `.env.test.local` | `TEST_DATABASE_URL` for Vitest and `db:test:migrate`; defaults to the local test database when omitted |
| `.env.vercel.local` | Vercel Production runtime values; set `PUBLIC_BASE_URL` to the final HTTPS origin before importing |
| `.env.neon-admin.local` | Neon operator credentials for migrations, uploads and service checks; keep out of Vercel |

All four files are gitignored. `.env.example` documents the local defaults:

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
Applied filenames and SHA-256 checksums are stored in `schema_migrations`. Add a new
numbered migration for schema changes. Reset is for disposable local databases only.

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

Change the host port in `scripts/db.ts`, `.env` and `.env.test.local`, or stop the process
using `55432`/`8080`. The Vite dev server defaults to `8080`.

## Deployment

Use [TanStack Start on Vercel](https://vercel.com/docs/frameworks/full-stack/tanstack-start)
with Node.js 24 and Fluid Compute. `vercel.json` selects the framework and runs
`bun run build:vercel`, which writes the Nitro artifact to `.vercel/output`. Leave
Vercel's output directory override unset. `bun run build` remains available for Lovable.

1. Use the linked Neon project and a separate branch for previews. Place the
   Vercel Functions region near the Neon compute. Keep previews behind Vercel Deployment
   Protection while testing.
2. On the preview branch, set `DATABASE_URL_UNPOOLED` in your local shell or a private
   environment file to the direct URL from Neon. Run the commands below on that branch
   first. The migration creates PostGIS, `pgcrypto` and `pg_trgm`; the seed contains
   only the attributed OpenStreetMap records. Keep migrations outside the Vercel build.

   ```sh
   DATABASE_URL="${DATABASE_URL_UNPOOLED:?Set the direct Neon URL first}" bun run db:migrate
   DATABASE_URL="${DATABASE_URL_UNPOOLED:?Set the direct Neon URL first}" bun run db:seed
   ```

   Run `neon deploy --no-env-pull` on the intended branch and
   `bun --env-file=.env.neon-admin.local run neon:upload-osm` with the matching
   admin environment to publish the attributed OSM snapshot. The bucket
   remains private; the Function serves only the fixed public export key.

3. Set these server-side variables in Vercel, scoped separately to Preview and Production:

   | Variable | Value |
   | --- | --- |
   | `DATABASE_URL` | The corresponding branch's [pooled Neon URL](https://neon.com/docs/connect/connection-pooling), with TLS options from Neon |
   | `PUBLIC_BASE_URL` | The HTTPS origin for that environment; production should use the canonical domain |
   | `PRIVACY_SALT` | A distinct random secret per environment |
   | `SESSION_COOKIE_SECURE` | `true` |
   | `NEON_AUTH_BASE_URL` | The branch's managed Auth URL |
   | `NEON_AUTH_COOKIE_SECRET` | A distinct 32+ character secret generated for the app |
   | `NEON_REALTIME_URL`, `NEON_REALTIME_SECRET` | Branch Realtime endpoint and server-side signing secret |
   | `NEON_BRANCH_ID`, `NEON_FUNCTION_HOST_SUFFIX` | Resolve the branch's Function for the public source export |

4. Deploy a preview and verify `/explore`, a place page and `/sitemap.xml`. On the
   preview branch, also verify sign-up, session persistence, review publication,
   vote switching and moderator access. Apply the same migrations and seed to
   production using its **direct** URL before deploying production.

Keep connection strings and the privacy salt out of Git and out of `VITE_` variables.
Do not point `TEST_DATABASE_URL` at production: the integration suite writes test records.

To refresh operator credentials without overwriting local settings, use
`neon env pull --branch <branch> --file .env.neon-admin.local`. Add the actual app
origins to your Neon Auth and Realtime configuration before hosting. New accounts use
Neon Auth when both Auth settings are present; existing first-party accounts keep their
credentials. To promote an existing managed user, run `moderator:create` with
`MODERATOR_EMAIL` on the intended database.

Managed Auth on the verification branch returned `404` for self-service account
deletion. The app reports that failure and leaves the linked user intact. Resolve
this through a verified operator deletion process before enabling public signup.

Run `bun --env-file=.env.neon-admin.local run neon:check <running-app-origin>` to verify PostGIS, compare the source
download byte-for-byte, and check the AI Gateway model catalog. This check sends no
inference request. Neon currently reports zero enabled models, and ExposeMap has no
Neon inference path.
