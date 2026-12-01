import { GetObjectCommand } from "@aws-sdk/client-s3";

import { osmStorage } from "./src/backend/osm-storage";
import { OSM_EXPORT_BUCKET, OSM_EXPORT_KEY } from "./src/domain/osm-export";

export default {
  async fetch(request: Request): Promise<Response> {
    if (request.method !== "GET" || new URL(request.url).pathname !== "/osm-export") {
      return new Response(null, { status: 404 });
    }
    // The sole exported object is the attributed, public OSM extract. Other bucket keys stay private.
    try {
      const object = await osmStorage.send(
        new GetObjectCommand({ Bucket: OSM_EXPORT_BUCKET, Key: OSM_EXPORT_KEY }),
      );
      return new Response(object.Body?.transformToWebStream(), {
        headers: {
          "content-type": "application/json",
          "cache-control": "public, max-age=900",
        },
      });
    } catch (error) {
      console.error("OSM export unavailable", error instanceof Error ? error.name : "unknown");
      return new Response(null, { status: 503 });
    }
  },
};
