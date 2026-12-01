# Roadmap

## Delivered in the local MVP

- [x] Genuine OpenStreetMap place data for central Bloomsbury with provenance,
  attribution and reproducible import.
- [x] PostgreSQL/PostGIS schema owned by ExposeMap, with constraints, indexes and
  transactional vote counts.
- [x] Anonymous public browsing and publicly anonymous reviews.
- [x] First-party accounts, scrypt hashing, hashed sessions and role checks.
- [x] One active review per person per place; edits, revisions and author deletion.
- [x] Risk-based review publication and a moderation queue.
- [x] Reversible voting, no self-voting, Wilson lower-bound helpfulness ordering.
- [x] Separate place rating average, independent of votes.
- [x] Reports, corrections and missing-place requests with duplicate detection.
- [x] Dynamic titles, canonical URLs, Open Graph, JSON-LD, sitemap and robots rules.
- [x] Automated domain, metadata, UI, routing and database tests.
- [x] Documentation, design boundaries and a local verification log.

## Next: required before a public launch

- [ ] Choose and verify the production runtime. Resolve the Cloudflare Worker versus
  `pg`/`node:crypto` mismatch.
- [ ] Provision a managed PostgreSQL with PostGIS, apply migrations, and verify the
  connection pool under load.
- [ ] Replace development secrets and cookie settings; enable HTTPS and secure cookies.
- [ ] Run a browser-based end-to-end pass on desktop and mobile for sign-up, review,
  vote switching, reporting, moderation, corrections and missing-place acceptance.
- [ ] Add automated HTTP-level tests around the server-function boundary and CSRF
  behaviour.
- [ ] Back up and restore drill for the production database.
- [ ] Basic operational monitoring: error reporting, slow queries, pool saturation,
  moderation queue age.
- [ ] Confirm legal pages, privacy notice, retention policy and account-deletion
  procedure with the owner.
- [ ] Review OpenStreetMap attribution placement and ODbL obligations with the public
  design.
- [ ] Load a production data refresh process, not a one-off seed.

## Later

- [ ] Per-place SEO overrides managed through moderation rather than direct SQL.
- [ ] Search pagination and server-side filtering for larger coverage.
- [ ] Reviewer reputation and coordinated-voting detection beyond rate limits.
- [ ] Organization merge and duplicate-place merge workflows.
- [ ] Email verification, password reset and account recovery.
- [ ] Accessibility audit with assistive technology and real keyboard-only testing.
- [ ] Optional image/evidence uploads with moderation and storage controls.
- [ ] Multilingual place names and review translation, only with clear provenance.

## Open decisions

1. **Hosting.** A Node host preserves the current `pg` stack. A Workers host requires a
   compatible driver and password/session strategy. The latter is more work but aligns
   with the existing Nitro target.
2. **Featured headline threshold.** The current policy is 101 upvotes and an 80% ratio
   with explicit moderation approval. This is implemented and tested, but unrealistic
   with a small pilot population. It may need an area-specific or time-based variant.
3. **Review authentication level.** Accounts are required for review publication.
   Whether email verification is mandatory at launch is unresolved.
4. **Moderation staffing.** The queue and actions exist, but response-time commitments
   and escalation do not.
5. **Coverage expansion.** The pilot is one London extract. A wider import needs a
   repeatable source refresh, incremental updates and a way to record closures.

## Explicit blockers

- The built artifact targets Cloudflare Workers while persistence uses `pg` over TCP.
  Local development is verified on Node only.
- No browser automation is installed. DOM tests cover dialogs, but full interactive
  flows have not been driven through a real browser in this environment.
- No production database, domain, TLS certificate, backup policy or monitoring exists.
- The featured-title path cannot be exercised with genuine 101-vote content in a fresh
  local database; it is covered by deterministic tests instead.
