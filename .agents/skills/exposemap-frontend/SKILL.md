---
name: exposemap-frontend
description: Change ExposeMap's map-first interface while preserving its cartographic design, TanStack Start boundaries and accessibility. Use when editing explore, place detail, map/list coordination, auth, review, report, correction or moderation components, styles, or responsive behaviour.
---

# ExposeMap frontend

## Stack and boundaries

- TanStack Start file routes, React 19, TypeScript, Tailwind CSS 4, shadcn/Radix.
- Do not migrate to Next.js or replace the existing design system.
- Load MapLibre dynamically after hydration with its explicit Vite worker URL.
- Keep basemap attribution visible. Server evaluation must not touch browser APIs.
- Server functions live in `src/api/`; server-only code lives in `src/backend/`.
- Never top-level import `src/backend/*` from a route or component. It pulls `pg` and
  `node:crypto` into the client and fails TanStack import protection.
- Use the existing accessible primitives; do not build bespoke dialogs, menus or toggles.
- Keep votes and form drafts in component memory until the user submits; do not imply
  persistence that did not happen.

## Visual direction

Grounded, editorial and cartographic. Warm off-white canvas, white panels, forest green
primary, vermilion only for negative status, quiet borders. Compact information density,
strong hierarchy and readable review text.

Never add:

- hero sections, marketing copy or landing pages;
- gradients, glass, decorative blobs, generated imagery;
- dashboards, fake counters, invented popularity or verification badges;
- pill overload, gratuitous badges, excessive animation;
- one-off page colours that bypass semantic tokens;
- fake place records or fictional reviews in production paths.

## Map performance

- Point markers use GPU-accelerated MapLibre circle layers, not DOM markers.
- Selected place highlight uses `setFeatureState` on the `exposemap-points` layer.
- User position is rendered via the `exposemap-user-position` GPU circle layer.
- Cluster layer handles 30+ places automatically.
- Do not reintroduce DOM markers for point data.

## Routes and screens

| Route | Expectation |
| --- | --- |
| `/` | Redirect to `/explore` |
| `/explore` | Search, category filter, results list and dominant map share selection, progressive discovery (local + external providers) |
| `/places/$slug` | Factual place header, source, rating only when reviews exist, readable reviews, reputation timeline, nearby alternatives |
| `/moderation` | Private, role-gated, `noindex, nofollow` |

Explore desktop: results column roughly 380–440 px, flexible map. Mobile: explicit
map/list switch with pressed state, search remains full width. Preserve empty, loading,
no-result, map-failure and missing-address states.

## Interaction rules

- Selecting a result selects the pin; selecting a pin selects the result.
- Vote buttons show the current direction and allow switching or clearing.
- Review publication is a real server action. Show pending vs published honestly.
- Signed-out actions open the auth dialog instead of discarding work.
- Destructive moderation actions require a reason and identify the target.
- Use semantic HTML and labelled landmarks; keep 44 px touch targets and visible focus.

## Metadata

- Public pages set their own `head()`; do not remove the root defaults.
- Place metadata comes from `buildPlaceHead`; never hand-write review counts or ratings.
- Zero published reviews means `noindex, follow` and no aggregate rating in JSON-LD.
- `/moderation` must stay `noindex, nofollow`.
- `PUBLIC_BASE_URL` controls canonical and sitemap origins.

## Verification

```sh
bun run test
bunx tsc --noEmit
bun run lint
bun run build
```

Check SSR metadata with the dev server:

```sh
bun run dev
curl -sS http://localhost:8080/explore | grep -E '<title>|robots|canonical'
curl -sS http://localhost:8080/sitemap.xml
```

Tests cover dialog accessibility and routing. A full browser keyboard and screen-reader
pass remains outstanding; do not claim it without doing it.
