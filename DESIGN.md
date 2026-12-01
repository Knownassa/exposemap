# ExposeMap design

## Tokens
- Canvas #F7F7F3; panels #FFFFFF; ink #202722.
- Primary forest #176B52; negative-only vermilion #B54735; border #DDE2DB.
- Tokens live in global CSS as OKLCH semantic roles, never page-specific hardcoded colors.
- System sans, Bengali fallback; body 14–15px, result names 17px, section headings 20–26px, place heading 30–36px.
- 4/8px spacing system; 8px controls and panels, at most 12px corners; restrained shadows only for map overlays.
- Main controls 44px minimum; visible two-pixel focus; text always accompanies status colors.

## Screens
- / redirects to /explore: wordmark, search, category filter, 410px desktop list and flexible dominant map.
- Narrow screens keep search full width and switch between map and list with pressed-state controls.
- Place detail: readable unframed reviews, separate rating summary, factual location/source column. No invented website or address.
- Review dialog: confirm place, require sign-in, and submit a real anonymous review; missing-place requests use a map pin and category.
- Map pins select the same place as the list. Basemap geography is not a verification claim about a place record.
- Loading, map failure/retry, no results, empty reviews, missing address and unknown place states are explicit.

## Boundaries
No dashboard, landing page, hero, gradients, glass, decorative blobs, excessive pills, invented popularity metrics, or generated imagery. Keep visual hierarchy cartographic, editorial and quiet. Use accessible existing primitives and semantic HTML. Respect reduced motion.
