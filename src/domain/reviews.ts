import type { FeaturedReviewPolicy, Place, Review, ReviewSummary } from "./types";

export const DEFAULT_FEATURED_POLICY: FeaturedReviewPolicy = {
  minUpvotes: 101,
  minRatio: 0.8,
  requireModerationApproval: true,
};

/** Wilson score lower bound for a Bernoulli proportion (z = 1.96). */
export function wilsonLowerBound(up: number, down: number, z = 1.96): number {
  const n = up + down;
  if (n <= 0) return 0;
  const p = up / n;
  return (
    (p + (z * z) / (2 * n) - z * Math.sqrt((p * (1 - p) + (z * z) / (4 * n)) / n)) /
    (1 + (z * z) / n)
  );
}

type RatableReview = Pick<Review, "rating" | "status">;

/** Place rating is the mean of published star ratings, never derived from votes. */
export function placeRating(reviews: RatableReview[]): ReviewSummary {
  const published = reviews.filter((review) => review.status === "published");
  return {
    count: published.length,
    average: published.length
      ? published.reduce((sum, review) => sum + review.rating, 0) / published.length
      : null,
  };
}

/** Title rule for places with at least one published review. */
export function futurePlaceTitle(name: string, publishedCount: number): string {
  return `${name} — ${
    publishedCount >= 50 ? `${publishedCount} Real Reviews` : "Check Out Real Reviews"
  } | ExposeMap`;
}

export function placeTitle(input: {
  name: string;
  publishedCount: number;
  featured?: Review | null;
}): string {
  if (input.featured) return `Review: ${input.featured.title} — ${input.name} | ExposeMap`;
  if (input.publishedCount <= 0) return `${input.name} — Place Information | ExposeMap`;
  return futurePlaceTitle(input.name, input.publishedCount);
}

export function placeRobots(publishedCount: number): "index, follow" | "noindex, follow" {
  return publishedCount > 0 ? "index, follow" : "noindex, follow";
}

export function voteRatio(up: number, down: number): number {
  const total = up + down;
  return total > 0 ? up / total : 0;
}

/** A featured headline requires moderation approval and the configured ratio safeguards. */
export function isFeaturedEligible(
  review: Pick<Review, "status" | "upvotes" | "downvotes" | "featuredApproved" | "title">,
  policy: FeaturedReviewPolicy = DEFAULT_FEATURED_POLICY,
): boolean {
  if (review.status !== "published") return false;
  if (policy.requireModerationApproval && !review.featuredApproved) return false;
  if (review.upvotes < policy.minUpvotes) return false;
  if (review.title.trim().length < 3) return false;
  return voteRatio(review.upvotes, review.downvotes) >= policy.minRatio;
}

export function selectFeaturedReview(
  reviews: Review[],
  policy: FeaturedReviewPolicy = DEFAULT_FEATURED_POLICY,
): Review | null {
  const eligible = reviews.filter((review) => isFeaturedEligible(review, policy));
  eligible.sort(
    (a, b) =>
      wilsonLowerBound(b.upvotes, b.downvotes) - wilsonLowerBound(a.upvotes, a.downvotes) ||
      b.upvotes - a.upvotes ||
      b.publishedAt.localeCompare(a.publishedAt),
  );
  return eligible[0] ?? null;
}

export type ReviewSort = "helpful" | "newest" | "highest" | "lowest";

export function sortReviews(reviews: Review[], sort: ReviewSort): Review[] {
  const copy = [...reviews];
  switch (sort) {
    case "newest":
      return copy.sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
    case "highest":
      return copy.sort((a, b) => b.rating - a.rating || b.publishedAt.localeCompare(a.publishedAt));
    case "lowest":
      return copy.sort((a, b) => a.rating - b.rating || b.publishedAt.localeCompare(a.publishedAt));
    case "helpful":
    default:
      return copy.sort(
        (a, b) =>
          wilsonLowerBound(b.upvotes, b.downvotes) - wilsonLowerBound(a.upvotes, a.downvotes) ||
          b.upvotes - a.upvotes ||
          b.publishedAt.localeCompare(a.publishedAt),
      );
  }
}

/** Kept for the original prototype tests: one reversible vote without mutating input. */
export function voteCounts(review: Pick<Review, "upvotes" | "downvotes">, direction: -1 | 0 | 1) {
  return {
    up: review.upvotes + (direction === 1 ? 1 : 0),
    down: review.downvotes + (direction === -1 ? 1 : 0),
  };
}

export function placeSummary(place: Place): string {
  return place.address ?? place.locality ?? "Address unavailable";
}
