# Product

## Purpose

ExposeMap is an independent, map-first review site for places and organizations that are
normally hard to review on consumer maps: offices, universities, hospitals, shops, NGOs,
government services, schools, factories, hotels and cultural institutions. Every review
attaches to a confirmed geographic place. A review is a firsthand account, not an
unlocated complaint about a brand.

## Current delivery

The repository contains a working **local MVP**, not a public launch:

- The covered area is central Bloomsbury, London, defined by
  `bbox=-0.132,51.516,-0.124,51.521`.
- 185 real places are imported from OpenStreetMap with ODbL-1.0 provenance.
- Coverage is intentionally labelled. The interface must not imply global or unverified
  coverage.
- Public browsing is anonymous. Reviews, votes, reports, corrections and place requests
  require a signed-in account, but reviewer identity is never exposed publicly.
- Reviews and votes persist in PostgreSQL. There is no browser-storage or fixture-only
  mode in production paths.

## Users and jobs

| User | Job to be done |
| --- | --- |
| Anonymous visitor | Find a place, understand what it is, read firsthand experiences and compare places. |
| Signed-in reviewer | Record one review for a place they have actually dealt with, without publishing their identity. |
| Signed-in voter | Mark a review as helpful or not helpful, and change or clear that vote. |
| Reporter | Flag a review for privacy, harassment, spam, impersonation, coordinated voting or missing firsthand detail. |
| Contributor | Suggest a correction or request a missing place with a map position and category. |
| Moderator | Review held content, resolve reports, approve or remove reviews, and approve featured headlines only within policy. |

## Rules that the product relies on

### Reviews

- A review records a star rating, a title, a firsthand experience, an experience date,
  and the reviewer's relationship to the place.
- Only one active review per person per place is allowed. Editing updates that review;
  deleting marks it removed. The database enforces this with a partial unique index.
- Low-risk reviews publish immediately. Content containing contact details, links or
  high-risk allegations is held as `pending` for moderation.
- Public review data never includes an author id, email or display name.
- Place ratings average published star ratings. Votes do not change the rating.

### Voting

- One vote per signed-in user per review, stored with a composite primary key.
- Votes can be up, down, switched or cleared.
- Self-voting is rejected in the repository and by a database trigger.
- Vote counts are maintained by a database trigger inside the same transaction.
- Helpful ordering uses the Wilson score lower bound at `z = 1.96`, so a small number
  of unanimous votes does not outrank a substantial strong sample.

### Moderation

- Held reviews, open reports, missing-place requests and corrections form one queue.
- Moderator actions are recorded in `moderation_actions` and `audit_log`.
- Moderation can approve, remove or restore a review; approve or revoke a featured
  headline; resolve or dismiss a report; accept, reject or mark a place request as a
  duplicate; and accept or reject a correction.
- Reports are limited to one open report per reviewer per review.

### Featured headline policy

A featured review may take title priority only when all of these are true:

- the review is published;
- a moderator has explicitly approved it as featured;
- it has at least **101** eligible upvotes;
- its upvote ratio is at least **80%**;
- its title is at least three characters.

The policy is stored in `app_settings` and can be read from environment defaults. Meeting
the policy does not guarantee a search engine will display that headline. A place with
no eligible featured review uses the normal rules below.

### Titles and indexing

| Published reviews | Title | Robots |
| --- | --- | --- |
| 0 | `[Place] — Place Information \| ExposeMap` | `noindex, follow` |
| 1–49 | `[Place] — Check Out Real Reviews \| ExposeMap` | `index, follow` |
| 50+ | `[Place] — [count] Real Reviews \| ExposeMap` | `index, follow` |
| Eligible featured review | `Review: [title] — [Place] \| ExposeMap` | `index, follow` |

Place pages also emit a canonical URL and JSON-LD `Place` data. Aggregate ratings and
individual reviews are included only when published reviews exist. The sitemap contains
`/explore` and only places with at least one published review. `/moderation` is
`noindex, nofollow`.

## Non-goals and honest limits

- No global place coverage, external place search, geocoding provider or map editing.
- No public content claims until a place has a genuine published review.
- No reviewer profiles, follower graph, social feed, images, evidence uploads, payments,
  advertising or analytics.
- No AI-generated reviews, summaries or moderation decisions.
- No claim that an imported OpenStreetMap record is verified or claimed by the business.
- No production deployment yet. The current build target and database driver need to be
  reconciled before public hosting.
- No guarantee that a title, rich result or featured headline appears in search engines.

## Success signals for the pilot

- A visitor can move between map, list and place detail without losing context.
- A reviewer can authenticate, publish one honest review and see it attributed to nobody.
- A voter can change their mind without creating duplicate counts.
- A moderator can clear the queue with every action auditable.
- Search engines can crawl only pages with genuine published content.
