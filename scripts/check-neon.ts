import { readFile } from "node:fs/promises";

import { Client } from "pg";

const appOrigin = process.argv[2];
const databaseUrl = process.env.DATABASE_URL;
const gatewayUrl = process.env.NEON_AI_GATEWAY_BASE_URL;
const gatewayToken = process.env.NEON_AI_GATEWAY_TOKEN;
if (!appOrigin || !databaseUrl || !gatewayUrl || !gatewayToken) {
  throw new Error("Load the Neon branch environment and pass the running app's origin.");
}

const db = new Client({ connectionString: databaseUrl, connectionTimeoutMillis: 10_000 });
try {
  await db.connect();
  const result = await db.query<{ postgis: string; places: number }>(
    "select postgis_version() as postgis, (select count(*)::int from places) as places",
  );
  console.log("Neon Postgres:", result.rows[0]);
} finally {
  await db.end();
}

const download = await fetch(new URL("/data.osm.json", appOrigin), {
  signal: AbortSignal.timeout(20_000),
});
const expected = await readFile(new URL("../db/seed/places-bloomsbury.json", import.meta.url));
const actual = Buffer.from(await download.arrayBuffer());
if (!download.ok || !actual.equals(expected)) {
  throw new Error(`OSM export did not match the seed (HTTP ${download.status}).`);
}
console.log(
  `App → Neon Function → Object Storage: HTTP ${download.status}, ${actual.length} bytes`,
);

const models = await fetch(new URL("/v1/models", gatewayUrl), {
  headers: { Authorization: `Bearer ${gatewayToken}` },
  signal: AbortSignal.timeout(10_000),
});
if (!models.ok) throw new Error(`Neon AI Gateway model catalog: HTTP ${models.status}`);
const catalog = (await models.json()) as { data: Array<{ enabled: boolean }> };
console.log(
  `Neon AI Gateway model catalog: HTTP ${models.status}, ${catalog.data.filter((model) => model.enabled).length} enabled`,
);
