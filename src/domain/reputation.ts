import type { Place, Review, ReviewStatus } from "./types";

/** Reputation classification thresholds (configurable). */
export interface ReputationConfig {
  /** Minimum reviews before applying place-wide reputation colours */
  minReviewsForPlaceTheme: number;
  /** Rating thresholds */
  excellentThreshold: number;
  goodThreshold: number;
  mixedThreshold: number;
  poorThreshold: number;
  veryPoorThreshold: number;
}

/** Default reputation configuration */
export const DEFAULT_REPUTATION_CONFIG: ReputationConfig = {
  minReviewsForPlaceTheme: 5,
  excellentThreshold: 4.5,
  goodThreshold: 3.5,
  mixedThreshold: 2.5,
  poorThreshold: 2.0,
  veryPoorThreshold: 1.0,
};

/** Reputation classification result */
export type ReputationClassification =
  "excellent" | "good" | "mixed" | "poor" | "very-poor" | "insufficient";

/** Reputation token mapping */
export interface ReputationTokens {
  accent: string;
  tintedSurface: string;
  text: string;
  marker: string;
}

/** Token mappings for each reputation level */
export const REPUTATION_TOKENS: Record<ReputationClassification, ReputationTokens> = {
  excellent: {
    accent: "#C9F36A",
    tintedSurface: "#252F1B",
    text: "#F4F5F2",
    marker: "#C9F36A",
  },
  good: {
    accent: "#68D5A0",
    tintedSurface: "#1B3028",
    text: "#F4F5F2",
    marker: "#68D5A0",
  },
  mixed: {
    accent: "#F3CF65",
    tintedSurface: "#322D1E",
    text: "#F4F5F2",
    marker: "#F3CF65",
  },
  poor: {
    accent: "#FFAA60",
    tintedSurface: "#35271F",
    text: "#F4F5F2",
    marker: "#FFAA60",
  },
  "very-poor": {
    accent: "#FF646B",
    tintedSurface: "#361F25",
    text: "#FFFFFF",
    marker: "#FF646B",
  },
  insufficient: {
    accent: "#929BA8",
    tintedSurface: "#24272D",
    text: "#A9AFB7",
    marker: "#929BA8",
  },
};

/**
 * Classify a reputation from an average rating and eligible review count.
 * Exact numeric comparisons are used; display rounding never changes the band.
 */
export function classifyRating(
  averageRating: number | null,
  reviewCount: number,
  config: ReputationConfig = DEFAULT_REPUTATION_CONFIG,
): ReputationClassification {
  if (!reviewCount || reviewCount < config.minReviewsForPlaceTheme || averageRating === null) {
    return "insufficient";
  }
  if (averageRating >= config.excellentThreshold) return "excellent";
  if (averageRating >= config.goodThreshold) return "good";
  if (averageRating >= config.mixedThreshold) return "mixed";
  if (averageRating >= config.poorThreshold) return "poor";
  return "very-poor";
}

/** Classify a place's reputation based on its reviews */
export function classifyReputation(
  place: Place,
  config: ReputationConfig = DEFAULT_REPUTATION_CONFIG,
): { classification: ReputationClassification; tokens: ReputationTokens } {
  const classification = classifyPlaceReputation(place, config);
  return { classification, tokens: REPUTATION_TOKENS[classification] };
}

/**
 * Authoritative place-level reputation classification, combining average rating,
 * review count and negative-review majority. Used by map markers, place results
 * and selected-place previews so all surfaces agree.
 */
export function classifyPlaceReputation(
  place: Place,
  config: ReputationConfig = DEFAULT_REPUTATION_CONFIG,
): ReputationClassification {
  const reviewCount = place.reviewCount ?? 0;
  const averageRating = place.averageRating;
  const negativeCount = place.negativeReviewCount ?? 0;
  let classification = classifyRating(averageRating, reviewCount, config);
  if (
    classification !== "insufficient" &&
    reviewCount >= config.minReviewsForPlaceTheme &&
    negativeCount / reviewCount > 0.5
  ) {
    classification = "very-poor";
  }
  return classification;
}

/** Calculate detailed reputation statistics */
export interface ReputationStats {
  totalReviews: number;
  averageRating: number | null;
  positiveCount: number;
  mixedCount: number;
  negativeCount: number;
  positivePercentage: number;
  mixedPercentage: number;
  negativePercentage: number;
  ratingDistribution: Record<number, number>; // rating -> count
  hasSufficientFeedback: boolean;
}

/** Calculate reputation stats from reviews */
export function calculateReputationStats(
  reviews: Review[],
  config: ReputationConfig = DEFAULT_REPUTATION_CONFIG,
): ReputationStats {
  const publishedReviews = reviews.filter((review) => review.status === "published");

  const totalReviews = publishedReviews.length;
  const ratingDistribution: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };

  let positiveCount = 0;
  let mixedCount = 0;
  let negativeCount = 0;

  for (const review of publishedReviews) {
    const rating = review.rating;
    if (rating in ratingDistribution) {
      ratingDistribution[rating] = (ratingDistribution[rating] ?? 0) + 1;
    }

    if (rating >= 4) {
      positiveCount++;
    } else if (rating === 3) {
      mixedCount++;
    } else {
      negativeCount++;
    }
  }

  const positivePercentage = totalReviews > 0 ? (positiveCount / totalReviews) * 100 : 0;
  const mixedPercentage = totalReviews > 0 ? (mixedCount / totalReviews) * 100 : 0;
  const negativePercentage = totalReviews > 0 ? (negativeCount / totalReviews) * 100 : 0;

  const averageRating =
    totalReviews > 0
      ? publishedReviews.reduce((sum, review) => sum + review.rating, 0) / totalReviews
      : null;

  return {
    totalReviews,
    averageRating,
    positiveCount,
    mixedCount,
    negativeCount,
    positivePercentage,
    mixedPercentage,
    negativePercentage,
    ratingDistribution,
    hasSufficientFeedback: totalReviews >= config.minReviewsForPlaceTheme,
  };
}

/**
 * Place-wide theming from real review statistics. A majority of negative
 * experiences (1–2 stars) can escalate the band, but only once the place has
 * enough eligible reviews; a single popular complaint never turns a place red.
 */
export function classifyReputationStats(
  stats: ReputationStats,
  config: ReputationConfig = DEFAULT_REPUTATION_CONFIG,
): { classification: ReputationClassification; tokens: ReputationTokens } {
  let classification = classifyRating(stats.averageRating, stats.totalReviews, config);
  if (classification !== "insufficient" && stats.negativePercentage > 50) {
    classification = "very-poor";
  }
  return { classification, tokens: REPUTATION_TOKENS[classification] };
}

/** Determine if a place has predominantly negative reputation */
export function hasPredominantlyNegativeReputation(
  stats: ReputationStats,
  config: ReputationConfig = DEFAULT_REPUTATION_CONFIG,
): boolean {
  if (!stats.hasSufficientFeedback) return false;
  return stats.negativePercentage > 50;
}

/** Get the reputation label text */
export function getReputationLabel(
  classification: ReputationClassification,
  stats: ReputationStats,
  config: ReputationConfig = DEFAULT_REPUTATION_CONFIG,
): string {
  if (classification === "insufficient") {
    return `${stats.totalReviews} reviews`;
  }
  return `${
    classification.charAt(0).toUpperCase() + classification.slice(1)
  } (${stats.averageRating?.toFixed(1) ?? "N/A"})`;
}

/** A single point on a place's reputation timeline */
export interface ReputationTimelinePoint {
  /** ISO date (YYYY-MM-DD) when this review was published */
  date: string;
  /** Cumulative average rating after this review */
  average: number;
  /** Cumulative published review count after this review */
  count: number;
}

/**
 * Build a chronological reputation timeline from published reviews.
 * Each point reflects the cumulative average after that review was published.
 * Points are sorted by publication date (then by review id for stability).
 */
export function calculateReputationTimeline(reviews: Review[]): ReputationTimelinePoint[] {
  const published = reviews
    .filter((review) => review.status === "published")
    .slice()
    .sort((a, b) => {
      const dateCompare = a.publishedAt.localeCompare(b.publishedAt);
      if (dateCompare !== 0) return dateCompare;
      return a.id.localeCompare(b.id);
    });

  const points: ReputationTimelinePoint[] = [];
  let sum = 0;
  for (let i = 0; i < published.length; i++) {
    const review = published[i]!;
    sum += review.rating;
    points.push({
      date: review.publishedAt.slice(0, 10),
      average: sum / (i + 1),
      count: i + 1,
    });
  }
  return points;
}

/** Get the reputation subtitle/text */
export function getReputationSubtitle(
  classification: ReputationClassification,
  stats: ReputationStats,
): string {
  if (classification === "insufficient") {
    return `Limited feedback — ${stats.totalReviews} published review${stats.totalReviews !== 1 ? "s" : ""}`;
  }
  const positiveLabel =
    stats.positivePercentage > 0
      ? `${stats.positivePercentage.toFixed(0)}% positive`
      : "No positive reviews";
  const mixedLabel =
    stats.mixedPercentage > 0 ? `${stats.mixedPercentage.toFixed(0)}% mixed` : "No mixed reviews";
  const negativeLabel =
    stats.negativePercentage > 0
      ? `${stats.negativePercentage.toFixed(0)}% negative`
      : "No negative reviews";
  return `${positiveLabel} | ${mixedLabel} | ${negativeLabel}`;
}
