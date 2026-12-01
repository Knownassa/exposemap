import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/data.osm.json")({
  server: {
    handlers: {
      GET: async () => {
        if (!process.env["NEON_FUNCTION_HOST_SUFFIX"]) return new Response(null, { status: 404 });
        const { functionBaseUrl } = await import("@neon/env");
        try {
          const source = await fetch(`${functionBaseUrl("hello")}/osm-export`, {
            signal: AbortSignal.timeout(10_000),
          });
          if (source.ok && source.body) {
            return new Response(source.body, {
              headers: {
                "content-type": "application/json",
                "content-disposition": 'attachment; filename="places-bloomsbury.json"',
                "cache-control": "public, max-age=900",
              },
            });
          }
          await source.body?.cancel();
        } catch (error) {
          console.error(
            "OSM export request failed",
            error instanceof Error ? error.name : "unknown",
          );
        }
        return new Response("Source export temporarily unavailable.", { status: 503 });
      },
    },
  },
});
