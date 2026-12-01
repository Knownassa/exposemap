import { createRealtime, rawSql } from "@neon/realtime/server";

import { serverEnv } from "./env";

export async function sealPublicReviewChanges(placeId: string) {
  const url = process.env["NEON_REALTIME_URL"];
  const secret = process.env["NEON_REALTIME_SECRET"];
  if (!url || !secret) return null;

  const db = decodeURIComponent(new URL(serverEnv.databaseUrl).pathname.slice(1));
  const realtime = createRealtime({ secret, db });
  const query = await realtime.seal({
    query: rawSql<{ id: string; updated_at: Date }>(
      `select id, updated_at from reviews
       where place_id = $1::uuid and status = 'published'`,
      [placeId],
    ),
  });
  return { url, query };
}
