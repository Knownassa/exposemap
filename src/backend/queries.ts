import { selectFeaturedReview } from "@/domain/reviews";
import { AuthRequiredError, ForbiddenError, getCurrentViewer, requireModerator } from "./auth";
import {
  getCoverageStats,
  getPlaceBySlug,
  listCategories,
  searchPlaces,
} from "./repositories/places";
import {
  getFeaturedPolicy,
  getModerationQueue,
  getPlaceReviews,
  getViewerPendingReview,
} from "./repositories/reviews";

export async function loadExploreData() {
  const [places, categories, coverage, viewer] = await Promise.all([
    searchPlaces({ query: "", limit: 300 }),
    listCategories(),
    getCoverageStats(),
    getCurrentViewer(),
  ]);
  return {
    places,
    categories,
    coverage,
    viewer,
    hasOsmExport: Boolean(
      process.env["NEON_BRANCH_ID"] && process.env["NEON_FUNCTION_HOST_SUFFIX"],
    ),
  };
}

export async function loadPlacePage(slug: string) {
  const place = await getPlaceBySlug(slug);
  if (!place) return null;
  const viewer = await getCurrentViewer();
  const [reviews, pendingReview, policy] = await Promise.all([
    getPlaceReviews(place.id, viewer?.id ?? null),
    getViewerPendingReview(place.id, viewer?.id ?? null),
    getFeaturedPolicy(),
  ]);
  return {
    place,
    reviews,
    pendingReview,
    featuredReview: selectFeaturedReview(reviews, policy),
    viewer,
    canModerate: viewer?.role === "moderator" || viewer?.role === "admin",
  };
}

export async function loadModerationQueue() {
  try {
    await requireModerator();
    return { allowed: true as const, queue: await getModerationQueue() };
  } catch (error) {
    if (error instanceof AuthRequiredError || error instanceof ForbiddenError) {
      return { allowed: false as const, message: error.message };
    }
    throw error;
  }
}
