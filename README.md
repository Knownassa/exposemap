# Exposemap

Build the initial UI foundation for a project named ExposeMap. This is a deliberately small, frontend-only, map-first consumer review application, NOT a SaaS dashboard or a marketing landing page. Use the workspace's standard supported TypeScript/React stack; preserve existing framework conventions, prefer existing accessible UI primitives and Tailwind, don't migrate frameworks or provision any database, auth, AI, paid service, or API key. One focused build, no generated images. Keep code portable for later GitHub development with Neon/PostGIS and an SSR-capable public site. 

PRODUCT: independent global place and organization reviews. Search any office, university, hospital, shop, NGO, public-facing place etc. Select actual geographic place before review. Publicly anonymous reviews; private auth will be implemented later. Up/down votes, Wilson lower-bound ranking, separate place ratings. Future SEO: 1–49 published reviews -> "[Place] — Check Out Real Reviews | ExposeMap"; 50+ -> actual count; eligible review with >100 upvotes takes priority, subject to moderation and ratio, not guaranteed Google display. No fake real-world reviews. 

VISUAL DIRECTION: grounded editorial/cartographic, utilitarian, precise and quietly distinctive. Reference only the interaction principles of Google Maps (map/list coordination), Airbnb (map/list ergonomics), Reddit (vote ergonomics), Trustpilot (review readability). Do not imitate their brands. Use warm off-white #F7F7F3, white panels, ink #202722, forest green #176B52 primary, muted vermilion #B54735 only for negative statuses, subtle border #DDE2DB; semantic color with text labels. System/Inter sans with Bengali fallback, 4/8 spacing, 8–12px radii, restrained shadows. Clear heading scale, compact legible information density, 44px main touch targets, strong visible keyboard focus. NO oversized hero, gradient, glass, decorative blobs, generic dashboard cards, gratuitous badges, pill overload, excessive animations, marketing copy or fake counters. A small original pin/contour mark and wordmark. 

SCOPE ONLY: (1) '/' and '/explore' shared exploration experience: header wordmark, prominent searchable location field, location/category filters including Offices & Organizations, results pane and dominant interactive map. On desktop split layout roughly 380–440px list and flexible map; mobile map/list toggle with accessible bottom sheet or stacked list. On narrow widths preserve search and readable content. MapLibre GL JS with OpenFreeMap public style and attribution if feasible without keys; load client-side, provide graceful map-failure list fallback; no unauthorized external place imports. (2) Place detail route '/places/:slug': name, category, coordinates/address and website if known, source/verification info, independent reviews, rating/count only when present, sort/filter, readable review text and votes, report action and clear Write review. (3) Write review flow: select/confirm map place, or request missing place using pin + name/category + optional independently known website; then private sign-in required state and anonymous review form preview (rating, title, firsthand experience, date/relationship). No fake publication; indicate backend not connected. Navigation and relevant controls must work in preview. Do not build admin, auth, backend, AI, payments, evidence uploads, analytics, social feeds, or extra landing pages.

DATA: Keep typed Place, Organization, Review, Vote, GeoProvider and repository interfaces separate from UI; use a clearly labeled isolated development-only demonstration fixture with entirely fictional place names and reviews (no claims about actual businesses), or useful empty states. Demo data must never be production review records. Prototype local interactions may select, filter, sort and demonstrate voting, but explicitly label them non-persistent, and never claim actual submission/verification. Map and place selection should share state. Include loading/empty/error/no-results/missing-address states. No fabricated source or website. Prototype routes noindex until genuine content and production SSR exist. No forced Next.js rewrite.

REPO: create concise root DESIGN.md defining visual tokens and screen patterns, AGENTS.md defining anti-slop rules and boundaries, docs/PRODUCT.md and docs/DESIGN-RESOURCES.md listing upstream resources (pbakaus/impeccable, anthropics/skills frontend-design, nextlevelbuilder/ui-ux-pro-max-skill, vercel-labs/web-interface-guidelines, Leonxlnx/taste-skill, VoltAgent/awesome-design-md, WCAG 2.2, MapLibre examples). Links only; do not install/execute third-party skill scripts, do not import third-party content wholesale. Use reusable components, semantic HTML, keyboard navigability, responsive layout. Implement only this foundation, verify available build/typecheck once, summarize actual results and any remaining gaps. Do not publish.

This project was built with [Lovable](https://lovable.dev).

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/feab6678-ed20-4ad6-81ae-30ceb8781e9a).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```
