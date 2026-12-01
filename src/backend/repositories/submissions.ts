import { DomainError } from "@/domain/errors";
import type { CategoryId } from "@/domain/types";
import { query, withTransaction } from "../db";
import { slugify } from "../slug";
import { findNearbyDuplicates, type DuplicateCandidate } from "./places";

export interface MissingPlaceInput {
  name: string;
  categoryId: CategoryId;
  longitude: number;
  latitude: number;
  address?: string;
  website?: string;
  note?: string;
  submittedBy: string | null;
}

export async function submitMissingPlace(
  input: MissingPlaceInput,
): Promise<{ id: string; duplicates: DuplicateCandidate[] }> {
  const duplicates = await findNearbyDuplicates({
    name: input.name,
    longitude: input.longitude,
    latitude: input.latitude,
  });
  const result = await query<{ id: string }>(
    `insert into missing_place_requests (
       submitted_by, name, category_id, location, longitude, latitude,
       address, website, note
     ) values (
       $1, $2, $3, ST_SetSRID(ST_MakePoint($4, $5), 4326)::geography, $4, $5,
       $6, $7, $8
     ) returning id`,
    [
      input.submittedBy,
      input.name.trim(),
      input.categoryId,
      input.longitude,
      input.latitude,
      input.address?.trim() || null,
      input.website?.trim() || null,
      input.note?.trim() || null,
    ],
  );
  const id = result.rows[0]!.id;
  await query(
    `insert into audit_log (actor_user_id, action, target_type, target_id, metadata)
     values ($1, 'place.request', 'missing-place', $2, $3::jsonb)`,
    [
      input.submittedBy,
      id,
      JSON.stringify({ duplicateCandidates: duplicates.map((candidate) => candidate.id) }),
    ],
  );
  return { id, duplicates };
}

export async function submitPlaceCorrection(input: {
  placeId: string;
  submittedBy: string | null;
  field: "name" | "address" | "website" | "category" | "location" | "closed";
  suggestedValue?: string;
  note?: string;
}): Promise<{ id: string }> {
  const place = await query("select id from places where id = $1", [input.placeId]);
  if (!place.rowCount) throw new DomainError("Place not found.");
  const result = await query<{ id: string }>(
    `insert into place_corrections (place_id, submitted_by, field, suggested_value, note)
     values ($1, $2, $3, $4, $5) returning id`,
    [
      input.placeId,
      input.submittedBy,
      input.field,
      input.suggestedValue?.trim() || null,
      input.note?.trim() || null,
    ],
  );
  await query(
    `insert into audit_log (actor_user_id, action, target_type, target_id, metadata)
     values ($1, 'place.correction', 'place', $2, $3::jsonb)`,
    [input.submittedBy, input.placeId, JSON.stringify({ field: input.field })],
  );
  return { id: result.rows[0]!.id };
}

export async function moderateMissingPlace(input: {
  moderatorId: string;
  requestId: string;
  action: "accept" | "reject" | "duplicate";
  reason: string;
  duplicateOfPlaceId?: string;
}): Promise<{ placeId?: string }> {
  return withTransaction(async (client) => {
    const request = await client.query<{
      id: string;
      name: string;
      category_id: CategoryId;
      longitude: number;
      latitude: number;
      address: string | null;
      website: string | null;
      status: string;
    }>(
      `select id, name, category_id, longitude, latitude, address, website, status
         from missing_place_requests where id = $1 for update`,
      [input.requestId],
    );
    const row = request.rows[0];
    if (!row) throw new DomainError("Place request not found.");
    if (row.status !== "open") throw new DomainError("Place request is no longer open.");

    let placeId: string | undefined;
    if (input.action === "accept") {
      const base = slugify(row.name) || "community-place";
      let slug = base;
      let suffix = 2;
      while ((await client.query("select 1 from places where slug = $1", [slug])).rowCount) {
        slug = `${base}-${suffix}`;
        suffix += 1;
      }
      const inserted = await client.query<{ id: string }>(
        `insert into places (
           slug, name, category_id, location, longitude, latitude, locality, address,
           website, source_kind, source_external_id, source_url, verification
         ) values (
           $1, $2, $3, ST_SetSRID(ST_MakePoint($4, $5), 4326)::geography, $4, $5,
           'Community submission', $6, $7, 'community-request', $8, null, 'community'
         ) returning id`,
        [
          slug,
          row.name,
          row.category_id,
          row.longitude,
          row.latitude,
          row.address,
          row.website,
          `request/${row.id}`,
        ],
      );
      placeId = inserted.rows[0]!.id;
      await client.query(
        `insert into place_addresses (place_id, line1, locality, is_current)
         values ($1, $2, 'Community submission', true)`,
        [placeId, row.address],
      );
      await client.query(
        `insert into place_location_history (place_id, location, note)
         values ($1, ST_SetSRID(ST_MakePoint($2, $3), 4326)::geography, 'Accepted community request')`,
        [placeId, row.longitude, row.latitude],
      );
    }

    const status =
      input.action === "accept" ? "accepted" : input.action === "reject" ? "rejected" : "duplicate";
    await client.query(
      `update missing_place_requests
          set status = $2, reviewed_by = $3, reviewed_at = now(),
              duplicate_of_place_id = $4
        where id = $1`,
      [input.requestId, status, input.moderatorId, input.duplicateOfPlaceId ?? null],
    );
    await client.query(
      `insert into moderation_actions (moderator_id, target_type, target_id, action, reason)
       values ($1, 'missing-place', $2, $4, $3)`,
      [
        input.moderatorId,
        input.requestId,
        input.reason,
        input.action === "accept"
          ? "accept-place"
          : input.action === "reject"
            ? "reject-place"
            : "mark-duplicate",
      ],
    );
    await client.query(
      `insert into audit_log (actor_user_id, action, target_type, target_id, metadata)
       values ($1, $2, 'missing-place', $3, $4::jsonb)`,
      [
        input.moderatorId,
        `moderation.missing-place.${input.action}`,
        input.requestId,
        JSON.stringify({ reason: input.reason, placeId: placeId ?? null }),
      ],
    );
    return placeId ? { placeId } : {};
  });
}

export async function moderateCorrection(input: {
  moderatorId: string;
  correctionId: string;
  action: "accept" | "reject";
  reason: string;
}): Promise<void> {
  await withTransaction(async (client) => {
    const correction = await client.query<{
      id: string;
      place_id: string;
      field: string;
      suggested_value: string | null;
      status: string;
    }>(
      `select id, place_id, field, suggested_value, status
         from place_corrections where id = $1 for update`,
      [input.correctionId],
    );
    const row = correction.rows[0];
    if (!row) throw new DomainError("Correction not found.");
    if (row.status !== "open") throw new DomainError("Correction is no longer open.");

    if (input.action === "accept" && row.suggested_value) {
      switch (row.field) {
        case "name":
          await client.query("update places set name = $2 where id = $1", [
            row.place_id,
            row.suggested_value,
          ]);
          break;
        case "address":
          await client.query("update places set address = $2 where id = $1", [
            row.place_id,
            row.suggested_value,
          ]);
          await client.query(
            `update place_addresses set line1 = $2 where place_id = $1 and is_current`,
            [row.place_id, row.suggested_value],
          );
          break;
        case "website":
          await client.query("update places set website = $2 where id = $1", [
            row.place_id,
            row.suggested_value,
          ]);
          break;
        case "category":
          await client.query("update places set category_id = $2 where id = $1", [
            row.place_id,
            row.suggested_value,
          ]);
          break;
        default:
          break;
      }
    }
    await client.query(
      `update place_corrections set status = $2, reviewed_by = $3, reviewed_at = now()
        where id = $1`,
      [input.correctionId, input.action === "accept" ? "accepted" : "rejected", input.moderatorId],
    );
    await client.query(
      `insert into audit_log (actor_user_id, action, target_type, target_id, metadata)
       values ($1, $2, 'place', $3, $4::jsonb)`,
      [
        input.moderatorId,
        `moderation.correction.${input.action}`,
        row.place_id,
        JSON.stringify({ reason: input.reason, correctionId: row.id }),
      ],
    );
  });
}
