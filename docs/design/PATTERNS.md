# Screen patterns

## Exploration (`/explore`)

- Header with wordmark, search field and account action.
- Search is the primary control; it filters the list and the map together.
- Category control sits with the search surface, not in a separate settings screen.
- Desktop: readable results column around 380–440 px beside a dominant map.
- Mobile: explicit map/list switch with a pressed state; the map never traps the list.
- Selecting a list result selects the map pin, and selecting a pin selects the result.
- Empty, no-result, loading, map-failure and missing-address states are explicit.
- Map attribution remains visible. Basemap labels are geography, not imported records.

## Place detail (`/places/$slug`)

- Place name, category and factual location lead.
- Source, licence and verification state are shown as facts, not trust badges.
- Rating summary appears only when published reviews exist.
- Reviews are unframed reading surfaces with clear title, body, experience date and
  relationship.
- Helpfulness controls are compact but reachable; the current vote is visible.
- Report is secondary and requires sign-in. Write review is the primary action.
- Website and address appear only when present in the record.
- A held review is visible to its author as pending, never to the public.

## Writing a review

- Confirm the place before writing. The selected map place is the subject.
- Missing-place requests collect name, category, map position and optional independently
  known website/address/note.
- Signed-out users see a sign-in gate, not a form that silently discards work.
- The form labels rating, title, firsthand experience, experience date and relationship.
- Validation messages are adjacent to fields and announced.
- Publication is a real server action. The interface never claims a review was published
  when it was only staged.

## Auth and account dialogs

- One dialog handles sign-up and sign-in with a visible mode switch.
- Email and password fields are labelled; password requirements are stated.
- The dialog explains that reviews are publicly anonymous.
- Account deletion requires re-entering credentials and states the consequence.
- Dialogs trap focus and restore it on close through the existing primitive.

## Moderation (`/moderation`)

- Private, `noindex, nofollow`, role-gated.
- Sections for held reviews, open reports, place requests, corrections and high-vote
  review candidates.
- Every destructive action names its target and requires a reason.
- Empty sections say so; no fake queue counts.
- Approved featured content is exceptional and never styled as a promotional badge.

## Reports and corrections

- Report reasons are fixed options that map to policy categories.
- Details are optional and bounded.
- Duplicate open reports are rejected with a plain explanation.
- Corrections name the field, the suggested value and an optional note.
- Missing-place duplicate candidates are returned on submission and their IDs are
  stored in the audit log.
