import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/robots.txt")({
  server: {
    handlers: {
      GET: async () => {
        const { serverEnv } = await import("@/backend/env");
        const base = serverEnv.publicBaseUrl.replace(/\/$/, "");
        const body = `User-agent: *\nAllow: /\nDisallow: /moderation\n\nSitemap: ${base}/sitemap.xml\n`;
        return new Response(body, {
          headers: {
            "content-type": "text/plain; charset=utf-8",
            "cache-control": "public, max-age=3600",
          },
        });
      },
    },
  },
});
