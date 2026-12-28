import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { searchSchema, slugSchema } from "@/domain/validation";
import { categoryIds } from "@/domain/types";
import type { WikidataOrg } from "@/backend/geography/wikidata";
import type { Place } from "@/domain/types";
import type { DuplicateCandidate } from "@/backend/repositories/places";

export const loadExploreFn = createServerFn({ method: "GET" }).handler(async () => {
  const { loadExploreData } = await import("@/backend/queries");
  return loadExploreData();
});

export const searchPlacesFn = createServerFn({ method: "GET" })
  .validator(searchSchema)
  .handler(async ({ data }) => {
    const { searchPlaces } = await import("@/backend/repositories/places");
    return searchPlaces({
      query: data.query,
      ...(data.category ? { category: data.category } : {}),
      ...(data.bounds ? { bounds: data.bounds } : {}),
      ...(data.limit ? { limit: data.limit } : {}),
    });
  });

export const getPlacePageFn = createServerFn({ method: "GET" })
  .validator(slugSchema)
  .handler(async ({ data }) => {
    const { loadPlacePage } = await import("@/backend/queries");
    const page = await loadPlacePage(data.slug);
    if (page) return page;
    const { getPlaceRedirect } = await import("@/backend/repositories/places");
    const redirect = await getPlaceRedirect(data.slug);
    return redirect ? { redirect } : null;
  });

export const getProviderAvailabilityFn = createServerFn({ method: "GET" }).handler(async () => {
  const { getProviderAvailability } = await import("@/backend/geography/providers");
  return getProviderAvailability();
});

export const discoverPlacesFn = createServerFn({ method: "GET" })
  .validator(
    z.object({ query: z.string(), limit: z.number().optional(), bounds: z.any().optional() }),
  )
  .handler(async ({ data }) => {
    const { searchPlaces } = await import("@/backend/repositories/places");
    const { geoapifySearch } = await import("@/backend/geography/geoapify");
    const { photonSearch } = await import("@/backend/geography/photon");
    const [local, geoExternal, photonExternal] = await Promise.all([
      searchPlaces({
        query: data.query,
        limit: data.limit ?? 25,
        ...(data.bounds ? { bounds: data.bounds } : {}),
      }),
      geoapifySearch(data.query, {
        limit: data.limit ?? 15,
        ...(data.bounds ? { bbox: data.bounds } : {}),
      }),
      photonSearch(data.query, {
        limit: data.limit ?? 15,
        ...(data.bounds ? { bbox: data.bounds } : {}),
      }),
    ]);
    const convertedPhoton = photonExternal.map((p, i) => ({
      id: `photon-${p.id}`,
      slug: `photon-${p.id}`,
      name: p.name,
      category: "other" as const,
      categoryLabel: "External (Photon)",
      longitude: p.longitude,
      latitude: p.latitude,
      locality: p.city,
      address: null,
      postcode: null,
      website: null,
      phone: null,
      organizationId: null,
      organizationName: null,
      parentPlaceId: null,
      kind: "place",
      verification: "imported" as const,
      source: {
        provider: "photon",
        externalId: p.id,
        url: null,
        license: null,
        attribution: "Komoot Photon",
      },
      reviewCount: 0,
      averageRating: null,
      negativeReviewCount: 0,
    }));
    const mergedExternal = [
      ...geoExternal.map((p, i) => ({
        id: `geoapify-${p.id}`,
        slug: `geoapify-${p.id}`,
        name: p.name,
        category: "other" as const,
        categoryLabel: "External (Geoapify)",
        longitude: p.longitude,
        latitude: p.latitude,
        locality: p.city,
        address: p.address,
        postcode: null,
        website: p.website,
        phone: p.phone,
        organizationId: null,
        organizationName: null,
        parentPlaceId: null,
        kind: "place",
        verification: "imported" as const,
        source: {
          provider: "geoapify",
          externalId: p.id,
          url: null,
          license: null,
          attribution: "Geoapify",
        },
        reviewCount: 0,
        averageRating: null,
        negativeReviewCount: 0,
      })),
      ...convertedPhoton,
    ];
    return { local, external: mergedExternal };
  });

export const discoverExternalPlacesFn = createServerFn({ method: "GET" })
  .validator(z.object({ query: z.string(), limit: z.number().optional() }))
  .handler(async ({ data }) => {
    const { geoapifySearch } = await import("@/backend/geography/geoapify");
    return geoapifySearch(data.query, { limit: data.limit ?? 15 });
  });

/**
 * Turn a result from an outside search into an ExposeMap place. It writes to the
 * database, so it needs a signed-in person and is rate limited.
 */
export const resolvePlaceFn = createServerFn({ method: "POST" })
  .validator(
    z.object({
      name: z.string().trim().min(1).max(200),
      latitude: z.number().min(-90).max(90),
      longitude: z.number().min(-180).max(180),
      category: z.enum(categoryIds).optional(),
      sourceProvider: z.enum(["photon", "geoapify"]),
      sourceExternalId: z.string().min(1).max(300),
      address: z.string().max(300).nullable().optional(),
      website: z
        .string()
        .max(500)
        .regex(/^https?:\/\//)
        .nullable()
        .optional(),
    }),
  )
  .handler(async ({ data }) => {
    const [{ requireViewer }, { consumeRateLimit }, { resolveCanonicalPlace }] = await Promise.all([
      import("@/backend/auth"),
      import("@/backend/rate-limit"),
      import("@/backend/resolver"),
    ]);
    const viewer = await requireViewer();
    const limit = await consumeRateLimit({
      scope: "place:resolve",
      subject: viewer.id,
      limit: 20,
      windowSeconds: 24 * 60 * 60,
    });
    if (!limit.allowed) throw new Error("Daily place limit reached.");
    return resolveCanonicalPlace({
      name: data.name,
      latitude: data.latitude,
      longitude: data.longitude,
      category: data.category ?? "other",
      sourceProvider: data.sourceProvider,
      sourceExternalId: data.sourceExternalId,
      address: data.address ?? null,
      website: data.website ?? null,
    });
  });

export const wikidataEnrichmentFn = createServerFn({ method: "GET" })
  .validator(z.object({ query: z.string(), limit: z.number().optional() }))
  .handler(async ({ data }) => {
    const { searchWikidataOrg } = await import("@/backend/geography/wikidata");
    const results: WikidataOrg[] = [];
    // Perform up to 3 concurrent searches for the query terms
    const query = data.query;
    const terms = query.split(/\s+/).filter(Boolean);
    const concurrent = terms.length > 3 ? 3 : terms.length;
    const tasks = terms.map((term) =>
      searchWikidataOrg(term)
        .then((r) => r)
        .catch(() => null),
    );
    const resolved = await Promise.all([...tasks]);
    for (const r of resolved) {
      if (r) results.push(r);
    }
    return { results, totalSearched: terms.length };
  });

export const getLiveReviewQueryFn = createServerFn({ method: "GET" })
  .validator(z.string().uuid())
  .handler(async ({ data }) => {
    const { setResponseHeader } = await import("@tanstack/react-start/server");
    const { sealPublicReviewChanges } = await import("@/backend/realtime");
    setResponseHeader("Cache-Control", "private, no-store");
    return sealPublicReviewChanges(data);
  });

export const findNearbyPlacesFn = createServerFn({ method: "GET" })
  .validator(z.object({ placeId: z.string(), radiusMeters: z.number().optional() }))
  .handler(async ({ data }) => {
    const { findNearbyDuplicates } = await import("@/backend/repositories/places");
    const placeId = data.placeId;
    const radius = data.radiusMeters ?? 500;
    let place: Place | null = null;
    let nearby: DuplicateCandidate[] = [];
    try {
      const { searchPlaces } = await import("@/backend/repositories/places");
      const allPlaces = await searchPlaces({ query: "", limit: 1 });
      place = allPlaces.find((p) => p.id === placeId) ?? null;
      if (place) {
        nearby = await findNearbyDuplicates({
          name: place.name,
          longitude: place.longitude,
          latitude: place.latitude,
          radiusMeters: radius,
        });
      }
    } catch {
      // nearby alternatives unavailable; keep empty array
    }
    return { place, nearby };
  });
