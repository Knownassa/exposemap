# Architecture

## Shape

ExposeMap keeps the existing TanStack Start application and adds a server layer instead
of migrating frameworks. The runtime is Bun for local development and scripts, Vite for
the application build, React 19 for the interface, and PostgreSQL with PostGIS for
persistence.

```
Browser
  └─ React routes and components
       └─ src/api/*             createServerFn RPC bridge
            └─ src/backend/*    server-only queries and repositories
                 └─ pg ───────── PostgreSQL + PostGIS (Podman locally)
```

### Directory map

| Path | Responsibility |
| --- | --- |
| `src/routes/` | TanStack file routes, SSR loaders and `head()` metadata |
| `src/components/expose/` | Product components: explore, map, place detail, review, auth, moderation |
| `src/components/ui/` | Existing shadcn/Radix primitives |
| `src/domain/` | Framework-free types, validation, ranking, moderation risk, SEO helpers |
| `src/api/` | Client-safe server-function modules. Only `createServerFn` exports live here. |
| `src/backend/` | Server-only auth, database, rate limits, repositories and query composition |
| `db/migrations/` | ExposeMap-owned SQL migrations |
| `db/seed/` | Generated OpenStreetMap seed and provenance |
| `scripts/` | Database lifecycle, migration, seed, import and moderator utilities |
| `src/test/` | Domain, metadata, UI, routing and database integration tests |

### Why `src/backend` rather than `src/server`

TanStack Start's Vite import protection denies client imports matching `**/server/**`.
Route files must import server functions, so those functions live in `src/api/`. The
server-only modules behind them live in `src/backend/`, and every server function loads
them with dynamic `import()` inside the handler. This keeps `pg`, `node:crypto` and
database repositories out of the browser graph. Naming the layer `src/server` breaks the
client build even when the code would only execute on the server.

## Request flows

### Server-rendered page

1. TanStack runs the route loader during SSR.
2. The loader calls a server function such as `loadExploreFn` or `getPlacePageFn`.
3. The server function dynamically imports `src/backend/queries.ts`, which composes
   repository calls.
4. Repositories use the shared `pg` pool.
5. The route's `head()` builds title, description, robots, canonical, Open Graph and
   JSON-LD from the same data used to render the page.

The root route loads the viewer once and wraps the app in `AuthProvider`. Public pages
do not require a viewer.

### Browser action

1. A component calls a server function from `src/api/`.
2. TanStack sends the framed server-function request with CSRF middleware enabled for
   server functions.
3. Validation runs with a Zod schema from `src/domain/validation.ts`.
4. The handler enforces authentication, role checks, rate limits and domain rules.
5. Repository transactions update PostgreSQL and write audit records.
6. The component receives a discriminated result (`{ ok: true, data }` or
   `{ ok: false, message }`) and refreshes route data.

### Server routes

`/sitemap.xml` and `/robots.txt` are TanStack server routes. They import backend modules
dynamically inside their handlers for the same client-boundary reason.

## Data model

All ExposeMap tables live in `db/migrations/`, not in Lovable-managed directories.

| Table | Purpose |
| --- | --- |
| `categories` | Fixed place taxonomy and display order |
| `source_records` | Provider, external id, URL, licence, attribution and import metadata |
| `organizations` | Optional parent organization |
| `places` | Geographic point (`geography(Point,4326)`), address, category, source and verification |
| `place_names` | Aliases and former names used by search |
| `place_addresses` | Current and historical address rows |
| `place_location_history` | Location changes with provenance |
| `users` | Email, scrypt password hash, role and optional display name |
| `sessions` | Hashed session tokens with expiry and last-seen time |
| `reviews` | One active review per author and place, status, ratings, vote counts and featured approval |
| `review_revisions` | Every authored edit |
| `review_votes` | `(review_id, user_id)` primary key with direction `-1` or `1` |
| `review_reports` | Open/resolved/dismissed reports with one open report per reviewer and review |
| `place_corrections` | Suggested field changes awaiting moderation |
| `missing_place_requests` | Community place requests with a map position |
| `moderation_actions` | Auditable moderator decisions |
| `audit_log` | Security and content events |
| `rate_limits` | Hashed-subject counters per scope and window |
| `seo_metadata` | Per-place overrides and featured review reference |
| `redirects` | Reserved redirect table |
| `app_settings` | Featured-review policy and future settings |

Important database guarantees:

- `reviews_one_active_per_user_place_idx` is a partial unique index over
  `(place_id, author_id)` where status is `pending` or `published`.
- `review_votes` primary key prevents duplicate votes; the `reject_self_vote` trigger
  rejects self-votes even if repository code is bypassed.
- `review_votes_refresh_counts` recalculates counts after insert, update or delete.
- `review_reports_one_open_per_user_idx` prevents duplicate open reports.
- GiST, trigram and category indexes support map bounds, name search and filters.

## Authentication and privacy

- Passwords are hashed with `node:crypto` scrypt (`N=16384`, `r=8`, `p=1`, 64-byte key)
  and stored as `scrypt$N$r$p$salt$hash`.
- Sessions use a random 32-byte token in an `httpOnly`, `sameSite=lax` cookie. Only the
  SHA-256 hash of the token is stored in `sessions`.
- `SESSION_COOKIE_SECURE=true` is required when served over HTTPS.
- `requireViewer()` protects review, vote, report and submission actions.
  `requireModerator()` additionally requires the `moderator` or `admin` role.
- Public review queries select no author identity. `isOwn` is computed for the current
  viewer only and is never used to reveal who wrote a review to anyone else.
- Rate limits hash the subject with `PRIVACY_SALT` before storage. Subjects are user ids
  for signed-in actions and request IPs for sign-up/sign-in.
- Account deletion removes the user row, which cascades to sessions, reviews and votes.
  The audit entry records the deleted email without retaining credentials.

First-party auth was chosen over installing Better Auth to keep the local MVP
dependency-light and auditable. The boundary is deliberately small; a later move to a
managed provider must preserve the same `Viewer` shape and privacy rules.

## Review lifecycle

1. `createReview` assesses risk from title and body.
2. Ordinary firsthand text is inserted as `published` with `published_at = now()`.
3. Text containing an email address, URL, phone-like contact detail or high-risk
   allegation is inserted as `pending` with a moderation note.
4. The first revision and an audit event are written in the same transaction.
5. A partial unique index rejects a second active review by the same author for the
   place. The repository maps PostgreSQL `23505` to `ReviewAlreadyExistsError`.
6. Edits re-run risk assessment and append a revision. Removing one's own review sets
   `removed`, clears featured approval and nulls `published_at`.
7. Moderators can approve, remove or restore reviews. Every action writes both a
   `moderation_actions` row and an `audit_log` row.

## Voting and ranking

- `voteOnReview` locks the review row, rejects missing, unpublished or own reviews, then
  upserts or deletes the single vote row.
- The database trigger recomputes counts before the transaction returns them.
- The UI receives the current counts and the viewer's direction, so switching a vote is
  idempotent from the user's perspective.
- Helpfulness ordering uses `wilsonLowerBound(up, down)` in `src/domain/reviews.ts`.
- Place ratings are the mean of published star ratings. They are computed from reviews,
  not from vote totals.

## Moderation

`getModerationQueue()` returns held reviews, open reports, open place requests,
corrections and published reviews with at least 101 upvotes that are not yet featured.
The `/moderation` route is gated by `requireModerator()` and returns an explicit
not-allowed state for signed-out or non-moderator viewers.

Featured approval has two layers:

- `moderateReviewFn` checks `isFeaturedEligible` before recording `approve-featured`.
- `selectFeaturedReview` re-checks eligibility and chooses the strongest Wilson score
  among eligible reviews at render time.

## Search and duplicate detection

- `searchPlaces` combines case-insensitive name/address/locality matching, alias
  matching and `pg_trgm` similarity. Category and map bounds narrow the result.
- Results order by prefix match, similarity, published review count and name.
- `findNearbyDuplicates` uses PostGIS `ST_DWithin` (200 m by default) plus name
  similarity or containment. Missing-place submissions return candidate duplicates to
  the contributor and store them in the audit metadata; a moderator can mark the request
  as a duplicate.

## SEO

`src/domain/metadata.ts` and `src/domain/reviews.ts` own the rules:

- `placeTitle` chooses place-information, check-out, real-count or approved-featured
  titles.
- `placeRobots` returns `noindex, follow` only at zero published reviews.
- `buildPlaceHead` emits canonical, Open Graph, Twitter card and JSON-LD. JSON-LD omits
  aggregate ratings and reviews when none are published.
- `/sitemap.xml` lists `/explore` and places with published reviews.
- `/robots.txt` disallows `/moderation` and advertises the sitemap.
- `PUBLIC_BASE_URL` controls absolute canonical and sitemap URLs.

## Data import and provenance

`scripts/import-osm.ts` fetches the configured OpenStreetMap bounding box, classifies
places into ExposeMap categories and writes `db/seed/places-bloomsbury.json`. The seed
records the OSM timestamp, bounding box, licence, licence URL and attribution.
`scripts/seed.ts` upserts source records, organizations, places, aliases and current
addresses without creating reviews or claims.

## Deployment boundary

The Vite/Nitro build currently targets Cloudflare Workers. `pg` requires TCP sockets and
`node:crypto` scrypt requires a Node-compatible runtime, so the Worker artifact is not
assumed to run. Local SSR and server functions are verified on Node through
`bun run dev`. Before production, choose one:

1. deploy the Nitro output to a Node host and keep `pg`; or
2. move repositories to a Workers-compatible Postgres driver such as Neon HTTP and
   replace scrypt with a Workers-compatible password/session strategy.

The rest of the application boundary already isolates that decision in `src/backend/`.
