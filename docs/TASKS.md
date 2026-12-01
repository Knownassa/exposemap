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
| Reports, corrections, missing-place moderation | Partial | Chromium report resolution passed. Missing-place approval and name correction passed in PostGIS. Location and closure corrections are recorded but do not yet change the place. |
| Rate limits | Done | Hashed-subject counters for auth, account deletion, review creation, votes, reports and submissions |
| Validation and abuse controls | Partial | Zod schemas, server-side checks, CSRF middleware and private cookies; production abuse and retention policies remain open |
| Dynamic SEO title boundaries | Done | Tests at 0, 1, 49, 50 and featured title |
| Featured eligibility boundaries | Done | Tests at 100/101 upvotes, approval and ratio; editing a review revokes featured approval |
| Canonical, Open Graph, JSON-LD, sitemap, robots and old place URLs | Done | Metadata tests and SSR smoke checks, including a stored 308 place redirect |
| 0-review place pages `noindex` | Done | `placeRobots(0)` and SSR check |
| SSR metadata for public pages | Done | `bun run dev` responses checked with curl |
| Database and migration tests | Done | Schema, PostGIS, indexes, constraints, cleanup |
| Search and matching tests | Done | Name, alias, category, bounds and duplicate detection |
| Auth and privacy tests | Done | scrypt, hashed sessions, revocation, public review privacy |
| Review, vote and moderation tests | Done | Publication, duplicate block, report uniqueness, queue actions |
| UI and accessibility tests | Partial | Auth and report dialog roles and labels verified; assistive-technology audit outstanding |
| Browser flows | Partial | Chromium smoke check covered desktop sign-up and review publication, plus mobile list search, vote switching, reporting and moderator report resolution |
| Reproducible docs | Done | README plus `docs/PRODUCT`, `ARCHITECTURE`, `DEVELOPMENT`, `ROADMAP`, `design/` |
| Production deployment | Partial | Nitro builds a Vercel Node.js function; deployed Neon connectivity and authentication remain unverified |
| Email verification, password reset, account recovery | Not started | Explicitly outside the local MVP |
| Global coverage / external place search | Partial | Dhaka OSM import (77 places) + Geoapify/Photon/Wikidata adapters (env-gated) + Universal Place Finder wired into Explore; canonical resolver wired into Explore selection flow; Google Maps Discovery Mode added (keyless external links, Expose This! workflow, share-link validation, discovery mode switch) |
| Map performance (GPU markers) | Done | Point layer uses GPU circle rendering with feature-state for selected place highlight; user position as GPU circle layer; removed DOM markers |

## Verification log — 2026-12-01

Environment: Bun 1.4.4, Node 24, Podman, PostgreSQL 17 with PostGIS 3.5 on port `55432`.

| Command | Result |
| --- | --- |
| `bun run db:reset && bun run db:migrate && bun run db:seed && bun run db:test:migrate` | 3 migrations applied to both databases; 185 places seeded; required unique index present |
| `bun run test` | 5 test files, 41 tests passed, including PostGIS integration |
| `bunx tsc --noEmit` | Passed with no diagnostics |
| `bun run lint` | 0 errors, 8 Fast Refresh warnings (six existing, two in ExposeMap components) |
| `bun run build` | Passed; Nitro generated `.output/server`, `.output/public` and `wrangler.json` |
| `bun run build:vercel` | Passed; the generated Node.js 24 handler served `/explore`, `/places/act` and `/sitemap.xml` against local PostGIS |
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

### Neon verification

- `neon deploy` deployed the OSM export Function and private `uploads` bucket on
  `production`. Four migrations applied and 185 sourced places were seeded.
- `npm run build` and `npm run build:vercel` passed. The locally started Vercel
  handler served `/explore` against Neon PostGIS with HTTP 200.
- `npm run neon:check` verified an HTTP 200 export, with all 117,995 bytes matching
  the local seed, and an HTTP 200 AI Gateway catalog with zero enabled models.
- With the built app and an expiring Neon test branch, Chromium verified managed
  signup, reload, logout and login. A published review appeared in a separate
  browser session following a Realtime commit. Test reviews were confined to
  the test branch.
- Neon Auth returned HTTP 404 for managed self-service account deletion.
  Inference was not wired or exercised. Vercel hosting was not deployed.

## Remaining work

1. Resolve the deployment mismatch and verify the chosen production runtime.
2. Run a real-browser desktop/mobile flow with keyboard and screen-reader checks.
3. Add HTTP-level tests for the server-function and CSRF boundary.
4. Verify correction and missing-place acceptance in the browser UI.
5. Add production operations: managed PostGIS, backups, monitoring, alerts and secrets.
6. Confirm legal/privacy pages, retention, account deletion and ODbL attribution.
7. Revisit the featured threshold once genuine voting volume exists.
8. Test resolver integration with live external provider data (Geoapify/Photon).
