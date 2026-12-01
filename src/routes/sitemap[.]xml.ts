import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/sitemap.xml")({
  server: {
    handlers: {
      GET: async () => {
        const { listSitemapPlaces } = await import("@/backend/repositories/places");
        const { serverEnv } = await import("@/backend/env");
        const places = await listSitemapPlaces();
        const base = serverEnv.publicBaseUrl.replace(/\/$/, "");
        const staticPages = [
          { loc: `${base}/about`, changefreq: "monthly", priority: "0.5" },
          { loc: `${base}/ranking`, changefreq: "monthly", priority: "0.5" },
          { loc: `${base}/guidelines`, changefreq: "monthly", priority: "0.5" },
          { loc: `${base}/privacy`, changefreq: "monthly", priority: "0.5" },
        ];
        const entries = [
          { loc: `${base}/explore`, changefreq: "daily", priority: "0.9" },
          ...staticPages,
          ...places.map((place) => ({
            loc: `${base}/places/${place.slug}`,
            changefreq: "weekly",
            priority: "0.7",
          })),
        ];
        const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${entries
  .map(
    (entry) =>
      `  <url><loc>${entry.loc}</loc><changefreq>${entry.changefreq}</changefreq><priority>${entry.priority}</priority></url>`,
  )
  .join("\n")}
</urlset>`;
        return new Response(xml, {
          headers: {
            "content-type": "application/xml; charset=utf-8",
            "cache-control": "no-cache",
          },
        });
      },
    },
  },
});
