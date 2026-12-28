import { query } from "../db";
import type {
  Category,
  CategoryId,
  MapBounds,
  Place,
  PlaceSearchInput,
  Verification,
} from "@/domain/types";

interface PlaceRow {
  id: string;
  slug: string;
  name: string;
  category_id: CategoryId;
  category_label: string;
  longitude: number;
  latitude: number;
  locality: string | null;
  address: string | null;
  postcode: string | null;
  website: string | null;
  phone: string | null;
  organization_id: string | null;
  organization_name: string | null;
  parent_place_id: string | null;
  kind: string;
  verification: Verification;
  google_maps_url: string | null;
  source_provider: string | null;
  source_external_id: string | null;
  source_url: string | null;
  source_license: string | null;
  source_attribution: string | null;
  published_review_count: number | string;
  average_rating: number | string | null;
  negative_review_count: number | string | null;
}

const PLACE_SELECT = `
  select p.id, p.slug, p.name, p.category_id, c.label as category_label,
         p.longitude, p.latitude, p.locality, p.address, p.postcode, p.website, p.phone,
         p.organization_id, o.name as organization_name, p.parent_place_id, p.kind,
         p.verification, p.google_maps_url,
         sr.provider as source_provider, sr.external_id as source_external_id,
         coalesce(p.source_url, sr.url) as source_url,
         sr.license as source_license, sr.attribution as source_attribution,
         (select count(*) from reviews r
           where r.place_id = p.id and r.status = 'published') as published_review_count,
         (select avg(r.rating) from reviews r
           where r.place_id = p.id and r.status = 'published') as average_rating,
         (select count(*) from reviews r
           where r.place_id = p.id and r.status = 'published' and r.rating <= 2) as negative_review_count
    from places p
    join categories c on c.id = p.category_id
    left join organizations o on o.id = p.organization_id
    left join source_records sr on sr.id = p.source_record_id
`;

function mapPlace(row: PlaceRow): Place {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    category: row.category_id,
    categoryLabel: row.category_label,
    longitude: Number(row.longitude),
    latitude: Number(row.latitude),
    locality: row.locality,
    address: row.address,
    postcode: row.postcode,
    website: row.website,
    phone: row.phone,
    organizationId: row.organization_id,
    organizationName: row.organization_name,
    parentPlaceId: row.parent_place_id,
    kind: row.kind,
    verification: row.verification,
    googleMapsUrl: row.google_maps_url,
    source: {
      provider: row.source_provider ?? "community",
      externalId: row.source_external_id,
      url: row.source_url,
      license: row.source_license,
      attribution: row.source_attribution,
    },
    reviewCount: Number(row.published_review_count),
    averageRating: row.average_rating === null ? null : Number(row.average_rating),
    negativeReviewCount: Number(row.negative_review_count ?? 0),
  };
}

export async function listCategories(): Promise<Category[]> {
  const result = await query<{ id: CategoryId; label: string }>(
    "select id, label from categories order by sort_order",
  );
  return result.rows;
}

export async function searchPlaces(input: PlaceSearchInput): Promise<Place[]> {
  const values: unknown[] = [];
  const conditions: string[] = [];
  const search = input.query.trim();
  let searchParam: number | null = null;

  if (search) {
    values.push(search);
    searchParam = values.length;
    conditions.push(`(
      p.name ilike '%' || $${searchParam} || '%'
      or coalesce(p.address, '') ilike '%' || $${searchParam} || '%'
      or coalesce(p.locality, '') ilike '%' || $${searchParam} || '%'
      or exists (
        select 1 from place_names pn
         where pn.place_id = p.id and pn.name ilike '%' || $${searchParam} || '%'
      )
      or similarity(p.name, $${searchParam}) > 0.22
    )`);
  }
  if (input.category) {
    values.push(input.category);
    conditions.push(`p.category_id = $${values.length}`);
  }
  if (input.bounds) {
    const { west, south, east, north } = input.bounds;
    if (west <= east) {
      values.push(west, south, east, north);
      const i = values.length - 3;
      conditions.push(
        `ST_Intersects(p.location, ST_MakeEnvelope($${i}, $${i + 1}, $${i + 2}, $${i + 3}, 4326)::geography)`,
      );
    } else {
      values.push(west, south, 180, north);
      const a = values.length - 3;
      values.push(-180, south, east, north);
      const b = values.length - 3;
      conditions.push(
        `(ST_Intersects(p.location, ST_MakeEnvelope($${a}, $${a + 1}, $${a + 2}, $${a + 3}, 4326)::geography) or ST_Intersects(p.location, ST_MakeEnvelope($${b}, $${b + 1}, $${b + 2}, $${b + 3}, 4326)::geography))`,
      );
    }
  }
  const limit = Math.min(Math.max(input.limit ?? 250, 1), 500);
  values.push(limit);

  const order = searchParam
    ? `(p.name ilike $${searchParam} || '%') desc,
       similarity(p.name, $${searchParam}) desc,
       (p.name ilike '%' || $${searchParam} || '%') desc,`
    : "";

  const result = await query<PlaceRow>(
    `${PLACE_SELECT}
     where ${conditions.length ? conditions.join(" and ") : "true"}
     order by ${order} published_review_count desc, p.name asc
     limit $${values.length}`,
    values,
  );
  return result.rows.map(mapPlace);
}

export async function getPlaceBySlug(slug: string): Promise<Place | null> {
  const result = await query<PlaceRow>(`${PLACE_SELECT} where p.slug = $1 limit 1`, [slug]);
  return result.rows[0] ? mapPlace(result.rows[0]) : null;
}

export async function getPlaceRedirect(slug: string) {
  const result = await query<{ slug: string; status_code: 301 | 302 | 307 | 308 }>(
    `select p.slug, r.status_code
       from redirects r join places p on r.to_path = '/places/' || p.slug
      where r.from_path = $1`,
    [`/places/${slug}`],
  );
  return result.rows[0] ?? null;
}

export async function listSitemapPlaces(limit = 5000): Promise<Place[]> {
  const result = await query<PlaceRow>(
    `${PLACE_SELECT}
     where exists (
       select 1 from reviews r where r.place_id = p.id and r.status = 'published'
     )
     order by p.updated_at desc
     limit $1`,
    [limit],
  );
  return result.rows.map(mapPlace);
}

export async function getCoverageStats(): Promise<{
  placeCount: number;
  categoryCount: number;
  publishedReviewCount: number;
  sourceAttribution: string | null;
  sourceLicense: string | null;
  osmTimestamp: string | null;
}> {
  const result = await query<{
    place_count: string;
    category_count: string;
    review_count: string;
    attribution: string | null;
    license: string | null;
    osm_timestamp: string | null;
  }>(
    `select
       (select count(*) from places) as place_count,
       (select count(distinct category_id) from places) as category_count,
       (select count(*) from reviews where status = 'published') as review_count,
       (select attribution from source_records order by fetched_at desc limit 1) as attribution,
       (select license from source_records order by fetched_at desc limit 1) as license,
       (select metadata->>'osmTimestamp' from source_records order by fetched_at desc limit 1) as osm_timestamp`,
  );
  const row = result.rows[0]!;
  return {
    placeCount: Number(row.place_count),
    categoryCount: Number(row.category_count),
    publishedReviewCount: Number(row.review_count),
    sourceAttribution: row.attribution,
    sourceLicense: row.license,
    osmTimestamp: row.osm_timestamp,
  };
}

export interface DuplicateCandidate {
  id: string;
  slug: string;
  name: string;
  distanceMeters: number;
  similarity: number;
}

export async function findNearbyDuplicates(input: {
  name: string;
  longitude: number;
  latitude: number;
  radiusMeters?: number;
}): Promise<DuplicateCandidate[]> {
  const result = await query<{
    id: string;
    slug: string;
    name: string;
    distance_m: number;
    similarity: number;
  }>(
    `with target as (
       select ST_SetSRID(ST_MakePoint($2, $3), 4326)::geography as location
     )
     select p.id, p.slug, p.name,
            ST_Distance(p.location, target.location) as distance_m,
            similarity(p.name, $1) as similarity
       from places p, target
      where ST_DWithin(p.location, target.location, $4)
        and (similarity(p.name, $1) > 0.3 or p.name ilike '%' || $1 || '%')
      order by distance_m asc
      limit 5`,
    [input.name, input.longitude, input.latitude, input.radiusMeters ?? 200],
  );
  return result.rows.map((row) => ({
    id: row.id,
    slug: row.slug,
    name: row.name,
    distanceMeters: Math.round(Number(row.distance_m)),
    similarity: Number(row.similarity),
  }));
}

export function boundsAround(longitude: number, latitude: number, meters: number): MapBounds {
  const latDelta = meters / 111_320;
  const lonDelta = meters / (111_320 * Math.cos((latitude * Math.PI) / 180));
  return {
    west: longitude - lonDelta,
    south: latitude - latDelta,
    east: longitude + lonDelta,
    north: latitude + latDelta,
  };
}
