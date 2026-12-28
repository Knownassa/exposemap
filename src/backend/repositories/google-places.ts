import { query, withTransaction } from "../db";
import { slugify } from "../slug";
import { findNearbyDuplicates, searchPlaces, type DuplicateCandidate } from "./places";
import { DomainError } from "@/domain/errors";
import type { CategoryId } from "@/domain/types";
import type { ParsedGoogleMapsLink } from "@/lib/google-maps-share";

const SOURCE = "google-maps-link";
/** How far the saved pin may be from the pin written in the link. */
const LINK_PIN_METERS = 500;
const SAME_PLACE_METERS = 300;

export interface PlaceMatch {
  id: string;
  slug: string;
  name: string;
  distanceMeters: number | null;
}

export function metersBetween(a: [number, number], b: [number, number]): number {
  const rad = Math.PI / 180;
  const dLat = (b[0] - a[0]) * rad;
  const dLng = (b[1] - a[1]) * rad;
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(a[0] * rad) * Math.cos(b[0] * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * 6_371_000 * Math.asin(Math.sqrt(h));
}

/** The place this exact link, or this Google place, was already given to. */
export async function findLinkedPlace(link: ParsedGoogleMapsLink): Promise<string | null> {
  const result = await query<{ slug: string }>(
    `select slug from places
      where google_maps_url = $1 or (source_kind = $2 and source_external_id = $3)
      limit 1`,
    [link.url, SOURCE, link.key],
  );
  return result.rows[0]?.slug ?? null;
}

export async function findMatches(link: ParsedGoogleMapsLink): Promise<PlaceMatch[]> {
  if (!link.query) return [];
  if (link.latitude !== null && link.longitude !== null) {
    const nearby = await findNearbyDuplicates({
      name: link.query,
      latitude: link.latitude,
      longitude: link.longitude,
      radiusMeters: SAME_PLACE_METERS,
    });
    return nearby.map(toMatch);
  }
  const places = await searchPlaces({ query: link.query, limit: 5 });
  return places.map(({ id, slug, name }) => ({ id, slug, name, distanceMeters: null }));
}

function toMatch({ id, slug, name, distanceMeters }: DuplicateCandidate): PlaceMatch {
  return { id, slug, name, distanceMeters };
}

/** Save the link on a place that has none, only when the link's pin is at that place. */
async function attachLink(
  placeId: string,
  link: ParsedGoogleMapsLink,
  userId: string,
): Promise<boolean> {
  if (link.latitude === null || link.longitude === null) return false;
  const result = await query(
    `update places set google_maps_url = $2
      where id = $1 and google_maps_url is null
        and ST_DWithin(location, ST_SetSRID(ST_MakePoint($3, $4), 4326)::geography, $5)`,
    [placeId, link.url, link.longitude, link.latitude, SAME_PLACE_METERS],
  );
  if (!result.rowCount) return false;
  await audit(userId, "place.google-link", placeId, { url: link.url });
  return true;
}

async function audit(userId: string, action: string, placeId: string, metadata: object) {
  await query(
    `insert into audit_log (actor_user_id, action, target_type, target_id, metadata)
     values ($1, $2, 'place', $3, $4::jsonb)`,
    [userId, action, placeId, JSON.stringify(metadata)],
  );
}

export type ImportResult =
  | { status: "created" | "existing"; slug: string; linked: boolean }
  | { status: "check"; matches: PlaceMatch[] };

export async function importGooglePlace(input: {
  link: ParsedGoogleMapsLink;
  name: string;
  categoryId: CategoryId;
  latitude: number;
  longitude: number;
  userId: string;
  /** The person says this existing place is the one in the link. */
  attachTo?: string;
  /** The person says none of the near matches is it. */
  addAnyway?: boolean;
}): Promise<ImportResult> {
  const { link, userId } = input;
  const already = await findLinkedPlace(link);
  if (already) return { status: "existing", slug: already, linked: true };

  if (input.attachTo) {
    const place = await query<{ slug: string }>("select slug from places where id = $1", [
      input.attachTo,
    ]);
    if (!place.rows[0]) throw new DomainError("Place not found.");
    const linked = await attachLink(input.attachTo, link, userId);
    return { status: "existing", slug: place.rows[0].slug, linked };
  }

  if (
    link.latitude !== null &&
    link.longitude !== null &&
    metersBetween([link.latitude, link.longitude], [input.latitude, input.longitude]) >
      LINK_PIN_METERS
  ) {
    throw new DomainError("The pin is far from the place in the link. Move it closer.");
  }

  const nearby = await findNearbyDuplicates({
    name: input.name,
    latitude: input.latitude,
    longitude: input.longitude,
    radiusMeters: 200,
  });
  const same = nearby.find((item) => item.similarity > 0.7 && item.distanceMeters <= 50);
  if (same) {
    const linked = await attachLink(same.id, link, userId);
    return { status: "existing", slug: same.slug, linked };
  }
  if (nearby.length && !input.addAnyway) return { status: "check", matches: nearby.map(toMatch) };

  const created = await withTransaction(async (client) => {
    const base = slugify(input.name) || "place";
    let slug = base;
    let suffix = 2;
    while ((await client.query("select 1 from places where slug = $1", [slug])).rowCount) {
      slug = `${base}-${suffix}`;
      suffix += 1;
    }
    const inserted = await client.query<{ id: string; slug: string }>(
      `insert into places (
         slug, name, category_id, location, longitude, latitude,
         source_kind, source_external_id, google_maps_url, verification
       ) values (
         $1, $2, $3, ST_SetSRID(ST_MakePoint($4, $5), 4326)::geography, $4, $5,
         $6, $7, $8, 'community'
       )
       on conflict (source_kind, source_external_id) do nothing
       returning id, slug`,
      [
        slug,
        input.name.trim(),
        input.categoryId,
        input.longitude,
        input.latitude,
        SOURCE,
        link.key,
        link.url,
      ],
    );
    return inserted.rows[0] ?? null;
  });
  if (!created) {
    const winner = await findLinkedPlace(link);
    if (!winner) throw new DomainError("Could not add the place. Try again.");
    return { status: "existing", slug: winner, linked: true };
  }
  await audit(userId, "place.google-import", created.id, { url: link.url });
  return { status: "created", slug: created.slug, linked: true };
}
