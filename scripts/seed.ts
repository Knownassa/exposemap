#!/usr/bin/env bun
import { readFile } from "node:fs/promises";
import path from "node:path";
import { Pool } from "pg";

const DATABASE_URL =
  process.env.DATABASE_URL ?? "postgres://exposemap:exposemap@127.0.0.1:55432/exposemap";

interface SeedPlace {
  slug: string;
  name: string;
  category: string;
  source: string;
  sourceExternalId: string;
  sourceUrl: string;
  latitude: number;
  longitude: number;
  locality: string;
  address: string | null;
  postcode: string | null;
  website: string | null;
  phone: string | null;
  organization: string | null;
  aliases: string[];
}

interface SeedFile {
  attribution: string;
  license: string;
  licenseUrl: string;
  osmTimestamp: string;
  bbox: { west: number; south: number; east: number; north: number };
  countryCode?: string;
  places: SeedPlace[];
}

function slugify(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 90);
}

async function main() {
  const seedFile = process.argv[2] ?? "places-bloomsbury.json";
  const seed = JSON.parse(
    await readFile(path.join(process.cwd(), "db", "seed", seedFile), "utf8"),
  ) as SeedFile;
  const countryCode = seed.countryCode ?? (seedFile.includes("dhaka") ? "BD" : "GB");

  const pool = new Pool({ connectionString: DATABASE_URL, max: 2 });
  const client = await pool.connect();
  try {
    await client.query("begin");
    const source = await client.query<{ id: string }>(
      `insert into source_records (provider, external_id, url, license, attribution, metadata)
       values ('openstreetmap', $1, $2, $3, $4, $5::jsonb)
       on conflict (provider, external_id) do update
         set url = excluded.url, license = excluded.license,
             attribution = excluded.attribution, metadata = excluded.metadata
       returning id`,
      [
        `${seedFile.replace(/\.json$/, "")}-${seed.osmTimestamp}`,
        `https://www.openstreetmap.org/#map=16/${((seed.bbox.south + seed.bbox.north) / 2).toFixed(4)}/${((seed.bbox.west + seed.bbox.east) / 2).toFixed(4)}`,
        seed.license,
        seed.attribution,
        JSON.stringify({
          bbox: seed.bbox,
          osmTimestamp: seed.osmTimestamp,
          licenseUrl: seed.licenseUrl,
        }),
      ],
    );
    const sourceId = source.rows[0]!.id;

    let created = 0;
    let updated = 0;
    for (const place of seed.places) {
      let organizationId: string | null = null;
      if (place.organization) {
        const org = await client.query<{ id: string }>(
          `insert into organizations (slug, name, website, source_record_id)
           values ($1, $2, $3, $4)
           on conflict (slug) do update set name = excluded.name
           returning id`,
          [
            `org-${slugify(place.organization) || "organization"}`,
            place.organization,
            place.website,
            sourceId,
          ],
        );
        organizationId = org.rows[0]!.id;
      }

      const existing = await client.query<{ id: string }>(
        "select id from places where source_kind = 'openstreetmap' and source_external_id = $1",
        [place.sourceExternalId],
      );
      const result = await client.query<{ id: string }>(
        `insert into places (
           slug, name, category_id, organization_id, location, longitude, latitude,
           locality, address, postcode, country_code, website, phone, source_record_id,
           source_kind, source_external_id, source_url, verification
         ) values (
           $1, $2, $3, $4,
           ST_SetSRID(ST_MakePoint($5, $6), 4326)::geography, $5, $6,
           $7, $8, $9, $15, $10, $11, $12,
           'openstreetmap', $13, $14, 'imported'
         )
         on conflict (source_kind, source_external_id) do update set
           name = excluded.name,
           category_id = excluded.category_id,
           organization_id = excluded.organization_id,
           location = excluded.location,
           longitude = excluded.longitude,
           latitude = excluded.latitude,
           locality = excluded.locality,
           address = excluded.address,
           postcode = excluded.postcode,
           country_code = excluded.country_code,
           website = excluded.website,
           phone = excluded.phone,
           source_record_id = excluded.source_record_id,
           source_url = excluded.source_url
         returning id`,
        [
          place.slug,
          place.name,
          place.category,
          organizationId,
          place.longitude,
          place.latitude,
          place.locality,
          place.address,
          place.postcode,
          place.website,
          place.phone,
          sourceId,
          place.sourceExternalId,
          place.sourceUrl,
          countryCode,
        ],
      );
      const placeId = result.rows[0]!.id;
      if (existing.rowCount) updated += 1;
      else created += 1;

      await client.query("update place_addresses set is_current = false where place_id = $1", [
        placeId,
      ]);
      await client.query(
        `insert into place_addresses
           (place_id, line1, locality, postcode, country_code, is_current, source_record_id)
         values ($1, $2, $3, $4, $6, true, $5)`,
        [placeId, place.address, place.locality, place.postcode, sourceId, countryCode],
      );

      await client.query(
        `insert into place_names (place_id, name, kind, source_record_id)
         values ($1, $2, 'primary', $3)
         on conflict (place_id, lower(name)) do nothing`,
        [placeId, place.name, sourceId],
      );
      for (const alias of place.aliases) {
        await client.query(
          `insert into place_names (place_id, name, kind, source_record_id)
           values ($1, $2, 'alias', $3)
           on conflict (place_id, lower(name)) do nothing`,
          [placeId, alias, sourceId],
        );
      }

      await client.query(
        `insert into place_location_history (place_id, location, note, source_record_id)
         select $1, ST_SetSRID(ST_MakePoint($2, $3), 4326)::geography,
                'Initial OpenStreetMap import', $4
         where not exists (
           select 1 from place_location_history
            where place_id = $1 and note = 'Initial OpenStreetMap import'
         )`,
        [placeId, place.longitude, place.latitude, sourceId],
      );
    }
    await client.query("commit");
    console.log(
      `Seeded ${seed.places.length} genuine OpenStreetMap places (${created} created, ${updated} updated).`,
    );
    console.log(`Attribution: ${seed.attribution} · ${seed.license}`);
  } catch (error) {
    await client.query("rollback");
    throw error;
  } finally {
    client.release();
    await pool.end();
  }
}

await main();
