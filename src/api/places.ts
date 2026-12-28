import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { searchSchema, slugSchema } from "@/domain/validation";
import type { WikidataOrg } from "@/backend/geography/wikidata";
import type { CategoryId, Place } from "@/domain/types";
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

export const resolvePlaceFn = createServerFn({ method: "POST" })
  .validator(
    z.object({
      name: z.string().min(1),
      latitude: z.number(),
      longitude: z.number(),
      category: z.string().optional(),
      sourceProvider: z.string(),
      sourceExternalId: z.string(),
      sourceUrl: z.string().nullable().optional(),
      address: z.string().nullable().optional(),
      website: z.string().nullable().optional(),
      aliases: z.array(z.string()).optional(),
      countryCode: z.string().nullable().optional(),
    }),
  )
  .handler(async ({ data }) => {
    const { resolveCanonicalPlace } = await import("@/backend/resolver");
    return resolveCanonicalPlace({
      name: data.name,
      latitude: data.latitude,
      longitude: data.longitude,
      category: (data.category as CategoryId | undefined) ?? ("other" as CategoryId),
      sourceProvider: data.sourceProvider,
      sourceExternalId: data.sourceExternalId,
      sourceUrl: data.sourceUrl ?? null,
      address: data.address ?? null,
      website: data.website ?? null,
      aliases: data.aliases ?? [],
      countryCode: data.countryCode ?? null,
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
