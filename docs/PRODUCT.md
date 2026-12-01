# ExposeMap

Independent global geographic place and organization reviews. Offices, universities, hospitals, shops and public-facing NGOs are first-class categories. A review belongs to a confirmed geographic place, not an unlocated organization name.

## This foundation
Frontend only on the existing TanStack Start / React / TypeScript stack. / and /explore share map/list exploration. /places/$slug shows place facts, source, reviews and independent place ratings. Review and missing-place requests are previews; sign-in and publication are unavailable. Votes and forms live only in component memory and reset when unmounted. No browser storage or backend calls.

All demonstration names and narratives are invented and exposed only in development mode. Real basemap labels are not imported place records. Illustrative fixture coordinates do not identify actual establishments. Production has an empty repository. Do not use the fixture to seed a future database.

## Future boundaries, not implemented
Private authentication with publicly anonymous review authors; moderation, abuse controls and real voting; Neon/PostGIS repositories, genuine place sources, published-review count and server-rendered public content. Geographic provider and repository interfaces are independent of UI. No current provider performs external place searches.

Helpful review ordering uses the Wilson lower bound with z=1.96. Place ratings average published review ratings and never derive from vote totals.

Future SEO: 1–49 published reviews → “[Place] — Check Out Real Reviews | ExposeMap”; 50+ → actual published count. An eligible review with strictly more than 100 upvotes may take priority only after moderation and ratio eligibility. The ratio and eligibility policy remain undefined; do not invent a threshold or guarantee Google display. All prototype content routes remain noindex, nofollow. The future title helper is tested but not used for prototype metadata.

## Acceptance and gaps
MapLibre loads client-side with explicit worker URL, OpenFreeMap Positron and attribution. Failure leaves list selection usable; retry is available. Missing-place pins may be positioned by map click or numeric coordinates. No sign-in, requests, reviews, votes or reports are transmitted. Genuine content, production SSR indexing, server repositories, authentication and moderation require a later scope.
