import { query, withTransaction } from "./db";
import { slugify } from "./slug";
import { findNearbyDuplicates } from "./repositories/places";
import type { CategoryId } from "@/domain/types";

export interface ResolveCandidate {
  name: string;
  latitude: number;
  longitude: number;
  category?: CategoryId | undefined;
  sourceProvider: string;
  sourceExternalId: string;
  sourceUrl?: string | null;
  address?: string | null;
  website?: string | null;
  aliases?: string[];
  countryCode?: string | null;
}

export type ResolveStatus = "existing" | "created" | "duplicate" | "uncertain";

export interface ResolveResult {
  placeId: string;
  slug: string;
  status: ResolveStatus;
  duplicateCandidates: Array<{
    id: string;
    slug: string;
    name: string;
    distanceMeters: number;
    similarity: number;
  }>;
}

const EXACT_DISTANCE_METERS = 50;
const NEAR_DISTANCE_METERS = 200;

export async function resolveCanonicalPlace(candidate: ResolveCandidate): Promise<ResolveResult> {
  // 1. Exact source match.
  const exact = await query<{ id: string; slug: string }>(
    `select id, slug from places where source_kind = $1 and source_external_id = $2 limit 1`,
    [candidate.sourceProvider, candidate.sourceExternalId],
  );
  if (exact.rows[0]) {
    return {
      placeId: exact.rows[0].id,
      slug: exact.rows[0].slug,
      status: "existing",
      duplicateCandidates: [],
    };
  }

  // 2. Find nearby duplicates by name + geo.
  const duplicates = await findNearbyDuplicates({
    name: candidate.name,
    longitude: candidate.longitude,
    latitude: candidate.latitude,
    radiusMeters: NEAR_DISTANCE_METERS,
  });

  // Strong match: same name similarity high + very close.
  const strongMatch = duplicates.find(
    (d) => d.similarity > 0.7 && d.distanceMeters <= EXACT_DISTANCE_METERS,
  );
  if (strongMatch) {
    return {
      placeId: strongMatch.id,
      slug: strongMatch.slug,
      status: "duplicate",
      duplicateCandidates: duplicates,
    };
  }

  // Uncertain: close but not certain.
  const uncertainMatch = duplicates.find(
    (d) => d.similarity > 0.4 && d.distanceMeters <= NEAR_DISTANCE_METERS,
  );
  if (uncertainMatch) {
    // Don't auto-create; return uncertain with candidates for moderation.
    return {
      placeId: uncertainMatch.id,
      slug: uncertainMatch.slug,
      status: "uncertain",
      duplicateCandidates: duplicates,
    };
  }

  // 3. Create new canonical place (concurrent-safe via unique constraint).
  return withTransaction(async (client) => {
    const base = slugify(candidate.name) || "place";
    let slug = base;
    let suffix = 2;
    while ((await client.query("select 1 from places where slug = $1", [slug])).rowCount) {
      slug = `${base}-${suffix}`;
      suffix += 1;
    }

    // Source record.
    const source = await client.query<{ id: string }>(
      `insert into source_records (provider, external_id, url, license, attribution, metadata)
       values ($1, $2, $3, $4, $5, $6::jsonb)
       on conflict (provider, external_id) do update set url = excluded.url
       returning id`,
      [
        candidate.sourceProvider,
        candidate.sourceExternalId,
        candidate.sourceUrl ?? null,
        "mixed",
        candidate.sourceProvider,
        JSON.stringify({ resolved: true }),
      ],
    );
    const sourceId = source.rows[0]!.id;

    const inserted = await client.query<{ id: string; slug: string }>(
      `insert into places (
         slug, name, category_id, location, longitude, latitude, locality, address,
         website, source_record_id, source_kind, source_external_id, source_url, verification
       ) values (
         $1, $2, $3, ST_SetSRID(ST_MakePoint($4, $5), 4326)::geography, $4, $5,
         $6, $7, $8, $9, $10, $11, $12, 'community'
       )
       on conflict (source_kind, source_external_id) do update set name = excluded.name
       returning id, slug`,
      [
        slug,
        candidate.name.trim(),
        candidate.category ?? "other",
        candidate.longitude,
        candidate.latitude,
        candidate.countryCode ?? null,
        candidate.address ?? null,
        candidate.website ?? null,
        sourceId,
        candidate.sourceProvider,
        candidate.sourceExternalId,
        candidate.sourceUrl ?? null,
      ],
    );
    const place = inserted.rows[0]!;

    await client.query(
      `insert into place_names (place_id, name, kind, source_record_id)
       values ($1, $2, 'primary', $3)
       on conflict (place_id, lower(name)) do nothing`,
      [place.id, candidate.name, sourceId],
    );
    for (const alias of candidate.aliases ?? []) {
      await client.query(
        `insert into place_names (place_id, name, kind, source_record_id)
         values ($1, $2, 'alias', $3)
         on conflict (place_id, lower(name)) do nothing`,
        [place.id, alias, sourceId],
      );
    }

    return {
      placeId: place.id,
      slug: place.slug,
      status: "created",
      duplicateCandidates: duplicates,
    };
  });
}
