import { describe, expect, it } from "vitest";

import {
  calculateReputationStats,
  classifyPlaceReputation,
  classifyReputationStats,
} from "@/domain/reputation";
import { searchSchema } from "@/domain/validation";
import type { Place, Review } from "@/domain/types";

function classify(averageRating: number | null, reviewCount: number, negativeReviewCount: number) {
  return classifyPlaceReputation({ averageRating, reviewCount, negativeReviewCount } as Place);
}

describe("place reputation boundaries", () => {
  it("does not color fewer than five reviews", () => {
    for (const count of [0, 1, 4])
      expect(classify(count ? 1 : null, count, count)).toBe("insufficient");
    expect(classify(5, 5, 0)).toBe("excellent");
  });
  it("uses strict negative majority and the same red band on both surfaces", () => {
    expect(classify(3, 6, 3)).toBe("mixed");
    expect(classify(3, 6, 4)).toBe("very-poor");
    expect(
      classifyReputationStats({
        ...calculateReputationStats([]),
        totalReviews: 6,
        averageRating: 3,
        negativePercentage: 66.6,
      }).classification,
    ).toBe("very-poor");
  });
  it("honors exact rating thresholds", () => {
    expect(classify(4.5, 5, 0)).toBe("excellent");
    expect(classify(3.5, 5, 0)).toBe("good");
    expect(classify(2.5, 5, 0)).toBe("mixed");
    expect(classify(2, 5, 0)).toBe("poor");
  });
  it("ignores unpublished reviews and vote counts", () => {
    const reviews = [
      { rating: 5, status: "published", upvotes: 0, downvotes: 10 },
      { rating: 1, status: "removed", upvotes: 999, downvotes: 0 },
    ] as Review[];
    const stats = calculateReputationStats(reviews);
    expect(stats.totalReviews).toBe(1);
    expect(stats.averageRating).toBe(5);
  });
});

describe("viewport validation", () => {
  it("accepts antimeridian bounds but rejects inverted latitude", () => {
    expect(
      searchSchema.safeParse({ bounds: { west: 170, east: -170, south: -10, north: 10 } }).success,
    ).toBe(true);
    expect(
      searchSchema.safeParse({ bounds: { west: 0, east: 1, south: 10, north: -10 } }).success,
    ).toBe(false);
  });
});
