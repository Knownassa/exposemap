import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { searchSchema, slugSchema } from "@/domain/validation";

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

export const getLiveReviewQueryFn = createServerFn({ method: "GET" })
  .validator(z.string().uuid())
  .handler(async ({ data }) => {
    const { setResponseHeader } = await import("@tanstack/react-start/server");
    const { sealPublicReviewChanges } = await import("@/backend/realtime");
    setResponseHeader("Cache-Control", "private, no-store");
    return sealPublicReviewChanges(data);
  });
