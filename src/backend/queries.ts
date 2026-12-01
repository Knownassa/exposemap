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
  const placesWithReputation = places.map((place) => {
    const { averageRating, reviewCount } = place;
    // Calculate reputation classification
    const config = { minReviewsForPlaceTheme: 5 } as const;
    let classification: "excellent" | "good" | "mixed" | "poor" | "very-poor" | "insufficient" =
      "insufficient";
    let accent = "#929BA8";
    let tintedSurface = "#24272D";
    if (reviewCount && reviewCount >= config.minReviewsForPlaceTheme && averageRating !== null) {
      if (averageRating >= 4.5) {
        classification = "excellent";
        accent = "#C9F36A";
        tintedSurface = "#252F1B";
      } else if (averageRating >= 3.5) {
        classification = "good";
        accent = "#68D5A0";
        tintedSurface = "#1B3028";
      } else if (averageRating >= 2.5) {
        classification = "mixed";
        accent = "#F3CF65";
        tintedSurface = "#322D1E";
      } else if (averageRating >= 2.0) {
        classification = "poor";
        accent = "#FFAA60";
        tintedSurface = "#35271F";
      } else {
        classification = "very-poor";
        accent = "#FF646B";
        tintedSurface = "#361F25";
      }
    }
    return { ...place, classification, accent, tintedSurface };
  });
  return {
    places: placesWithReputation,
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
