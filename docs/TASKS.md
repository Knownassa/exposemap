# Tasks and verification

Status legend: **Done** = implemented and verified locally; **Partial** = implemented but
one or more real-world checks remain; **Blocked** = cannot complete in this environment;
**Not started** = out of the current scope.

## Requirement status

| Area | Status | Evidence / limit |
| --- | --- | --- |
| Preserve TanStack Start, React 19, TypeScript, Tailwind 4, shadcn/Radix, MapLibre, Bun | Done | Framework and routes retained; no Next.js migration |
| Local PostgreSQL/PostGIS via Podman | Done | `scripts/db.ts`, container `exposemap-db`, port `55432`, host readiness probe |
| ExposeMap-owned migrations outside `supabase/migrations` and `drizzle/` | Done | `db/migrations/0001`–`0003`, checksummed runner |
| Genuine open geographic data with provenance | Done | 185 OSM places, ODbL-1.0, `© OpenStreetMap contributors`, extract timestamp |
| Duplicate detection for missing places | Done | PostGIS distance plus trigram similarity; integration test |
| Missing-place submissions | Done | Authenticated form, database table, moderation accept/reject/duplicate |
| Public browsing without an account | Done | `/explore` and place pages load without a viewer |
| Authenticated review publication | Done | `requireViewer()`, session cookie, scrypt credentials |
| Reviewer identity never public | Done | Public select omits author; integration test inspects keys and serialized review |
| One active review per user per place | Done | Partial unique index plus repository error mapping |
| One vote per user per review; no self-voting | Done | Composite primary key and `reject_self_vote` trigger |
| Transactional vote counts | Done | Trigger recalculates counts; concurrent-vote test |
| Vote switching and clearing | Done | Repository test and ad-hoc RPC smoke test |
| Wilson lower-bound ranking | Done | Domain tests at multiple samples |
| Place ratings separate from helpfulness | Done | `placeRating` ignores votes; tests |
| Review risk assessment and moderation queue | Done | Held email/link/allegation content; queue and action tests |
| Reports, corrections, missing-place moderation | Done | Tables, repository actions, moderation UI, integration tests |
| Rate limits | Done | Hashed-subject counters for auth, reviews, votes, reports, submissions |
| Validation and abuse controls | Done | Zod schemas, server-side checks, CSP/CSRF middleware, private cookies |
| Dynamic SEO title boundaries | Done | Tests at 0, 1, 49, 50 and featured title |
| Featured eligibility boundaries | Done | Tests at 100/101 upvotes, approval and ratio; editing a review revokes featured approval |
| Canonical, Open Graph, JSON-LD, sitemap, robots | Done | Metadata tests and SSR curl checks |
| 0-review place pages `noindex` | Done | `placeRobots(0)` and SSR check |
| SSR metadata for public pages | Done | `bun run dev` responses checked with curl |
| Database and migration tests | Done | Schema, PostGIS, indexes, constraints, cleanup |
| Search and matching tests | Done | Name, alias, category, bounds and duplicate detection |
| Auth and privacy tests | Done | scrypt, hashed sessions, revocation, public review privacy |
| Review, vote and moderation tests | Done | Publication, duplicate block, report uniqueness, queue actions |
| UI and accessibility tests | Done | Auth and report dialog roles, labels and password constraints |
| Full browser end-to-end flow | Partial | DOM and repository tests pass; no Playwright/browser automation installed |
| Reproducible docs | Done | README plus `docs/PRODUCT`, `ARCHITECTURE`, `DEVELOPMENT`, `ROADMAP`, `design/` |
| Production deployment | Blocked | Nitro build targets Workers; `pg`/`node:crypto` need Node compatibility |
| Email verification, password reset, account recovery | Not started | Explicitly outside the local MVP |
| Global coverage / external place search | Not started | Pilot area only; no external provider configured |

## Verification log — 2026-12-01

Environment: Bun 1.4.4, Node 24, Podman, PostgreSQL 17 with PostGIS 3.5 on port `55432`.

| Command | Result |
| --- | --- |
| `bun run db:reset && bun run db:migrate && bun run db:seed && bun run db:test:migrate` | 3 migrations applied to both databases; 185 places seeded; required unique index present |
| `bun run test` | 5 test files, 40 tests passed |
| `bunx tsc --noEmit` | Passed with no diagnostics |
| `bun run lint` | 0 errors, 8 warnings (existing Fast Refresh warnings in UI primitives) |
| `bun run build` | Passed; Nitro generated `.output/server`, `.output/public` and `wrangler.json` |
| `curl /` | `307` redirect to `/explore` |
| `curl /explore` | `200`; title `Explore Places & Real Reviews \| ExposeMap`; `index, follow`; canonical present |
| `curl /places/act` | `200`; title `ACT — Place Information \| ExposeMap`; `noindex, follow`; canonical present |
| Temporary one-review boundary check | `ACT — Check Out Real Reviews \| ExposeMap`; `index, follow`; JSON-LD `reviewCount: 1`; sitemap included `/places/act`; after deleting the temporary review, title returned to place information, robots returned to `noindex`, and sitemap excluded the page |
| `curl /sitemap.xml` | `200`; lists `/explore`; no redirect root; no zero-review places |
| `curl /robots.txt` | `200`; disallows `/moderation`; advertises sitemap |
| Ad-hoc server-function smoke test | Sign-up/session, review publication, duplicate block, self-vote block, upvote, switch, clear, report, anonymous public view, held high-risk review all behaved as expected |

The smoke test used the real TanStack server-function protocol against
`http://localhost:8080` and the local development database. Its temporary accounts were
deleted afterwards. It is not committed because it depends on the dev server's generated
RPC ids; the durable coverage is in `src/test/db.integration.test.ts`.

## Remaining work

1. Resolve the deployment mismatch and verify the chosen production runtime.
2. Run a real-browser desktop/mobile flow with keyboard and screen-reader checks.
3. Add HTTP-level tests for the server-function and CSRF boundary.
4. Verify moderation, correction and missing-place acceptance in the browser UI, not only
   through repositories.
5. Add production operations: managed PostGIS, backups, monitoring, alerts and secrets.
6. Confirm legal/privacy pages, retention, account deletion and ODbL attribution.
7. Revisit the featured threshold once genuine voting volume exists.
