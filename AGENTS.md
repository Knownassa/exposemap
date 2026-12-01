<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## ExposeMap architecture and anti-slop boundaries
- Preserve TanStack Start routing, React, TypeScript and SSR-safe module boundaries; this keeps the frontend portable to later public SSR work.
- Keep Place, Organization, Review, Vote, GeoProvider and repository interfaces in the domain layer, independent of presentation; real repositories may replace each other without changing models.
- Serve genuine sourced records only. The OpenStreetMap seed is real, attributed and reproducible; never reintroduce fictional places or reviews, and never seed demonstration content into production paths.
- Load MapLibre dynamically after hydration with its explicit Vite worker URL, and preserve basemap attribution; server evaluation must not touch browser APIs.
- Share map/list selection within the exploration screen. Votes, reviews, reports and requests persist through authenticated server functions; drafts stay in component memory until submitted.
- Keep server functions in `src/api/` and server-only code in `src/backend/`; top-level backend imports from routes or components break TanStack client import protection.
- Use existing accessible buttons/dialogs, semantic global tokens, keyboard focus and mobile map/list controls; avoid one-off styling and inaccessible bespoke primitives.
- Do not add dashboards, marketing sections, hero imagery, gradients, glass, decorative blobs, fake counters or pill overload; this is a compact cartographic consumer experience.
- Apply the documented indexing rules: zero published reviews is `noindex, follow`; indexed place pages require genuine published reviews; `/moderation` stays `noindex, nofollow`. Production indexing still requires production SSR validation.
- The local MVP implements PostgreSQL/PostGIS persistence, first-party authentication, reviews, voting and moderation. Do not add AI, paid services or third-party skill execution without explicit scope; later integrations need their own review.
- ExposeMap-owned migrations live in `db/migrations/`. Do not edit `supabase/migrations/` or `drizzle/`.

