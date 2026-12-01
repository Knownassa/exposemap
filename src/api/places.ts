import { createServerFn } from "@tanstack/react-start";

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
    return loadPlacePage(data.slug);
  });
