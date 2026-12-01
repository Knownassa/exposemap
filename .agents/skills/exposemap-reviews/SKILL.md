---
name: exposemap-reviews
description: Change ExposeMap review, voting, moderation, rating or SEO behaviour without breaking privacy, ranking or indexing invariants. Use when editing review publication, vote counts, reports, moderation actions, featured headlines, titles, sitemap rules, or their tests.
---

# ExposeMap reviews and moderation

## Non-negotiable invariants

- Public browsing is anonymous. Reviews, votes, reports, corrections and place requests
  require a signed-in user.
- Reviewer identity is never public. Public review queries return no author id, email or
  display name. `isOwn` is per-viewer only.
- One active review per user per place. Statuses are `pending`, `published`, `removed`.
- One vote per user per review, direction `-1`, `0` or `1`; `0` means clear.
- No self-voting. Enforced in the repository and by a database trigger.
- Vote counts are database-maintained in the same transaction as the vote.
- Place ratings average published star ratings only. Votes never change the rating.
- Helpfulness ordering uses the Wilson lower bound at `z = 1.96`.
- A featured clean title requires moderation approval, at least 101 upvotes and an 80%
  ratio.

## Where the rules live

| Rule | File |
| --- | --- |
| Wilson, ratings, titles, robots, featured selection, sorting | `src/domain/reviews.ts` |
| Risk assessment and held-content reasons | `src/domain/moderation.ts` |
| Validation schemas | `src/domain/validation.ts` |
| Review, vote, report and moderation repositories | `src/backend/repositories/reviews.ts` |
| Missing-place and correction moderation | `src/backend/repositories/submissions.ts` |
| Server functions and role checks | `src/api/reviews.ts`, `src/backend/auth.ts` |
| Metadata and JSON-LD | `src/domain/metadata.ts` |
| Tests | `src/test/reviews.test.ts`, `src/test/metadata.test.ts`, `src/test/db.integration.test.ts` |

## Review lifecycle

1. Low-risk firsthand text publishes immediately.
2. Emails, URLs, phone-like contact details, high-risk allegations and spam repetition
   are held as `pending`.
3. Creation writes the first `review_revisions` row and an audit event atomically.
4. A second active review for the same place is rejected by the partial unique index and
   mapped to `ReviewAlreadyExistsError`.
5. Edits re-run risk assessment and append a revision.
6. Author deletion sets `removed`, clears featured approval and nulls `published_at`.
7. Moderator actions write both `moderation_actions` and `audit_log`.

## SEO rules

| Published reviews | Title |
| --- | --- |
| 0 | `[Place] — Place Information \| ExposeMap` |
| 1–49 | `[Place] — Check Out Real Reviews \| ExposeMap` |
| 50+ | `[Place] — [count] Real Reviews \| ExposeMap` |
| Approved featured | `Review: [title] — [Place] \| ExposeMap` |

- Zero published reviews: `noindex, follow`.
- One or more: `index, follow`.
- Canonical URL on every place page.
- JSON-LD omits aggregate ratings and reviews when none are published.
- Sitemap includes `/explore` and only places with published reviews.
- `/moderation` is `noindex, nofollow`.
- Never claim Google will display a featured headline.

## Moderation flow

- `getModerationQueue` returns held reviews, open reports, open place requests,
  corrections and unfeatured published reviews with at least 101 upvotes.
- `requireModerator` allows `moderator` and `admin`.
- Actions: approve/remove/restore review; approve/revoke featured; resolve/dismiss report;
  accept/reject/duplicate place request; accept/reject correction.
- Featured approval is validated again at render time by `selectFeaturedReview`.

## Changing behaviour

1. Put pure rules in `src/domain/` and test them.
2. Keep SQL constraints and repository guards aligned; do not rely on only one layer.
3. Keep server-only imports inside `createServerFn` handlers via dynamic import.
4. Add boundary tests at exact thresholds, not just mid-range values.
5. Run `bun run test`, `bunx tsc --noEmit`, `bun run lint` and `bun run build`.
6. Update `docs/PRODUCT.md`, `docs/TASKS.md` and this skill if a policy changes.
