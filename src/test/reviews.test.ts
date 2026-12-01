import { describe, expect, it } from "vitest";
import { futurePlaceTitle, placeRating, voteCounts, wilsonLowerBound } from "@/domain/reviews";
import type { Review } from "@/domain/types";
const review: Review = {
  id: "test",
  placeId: "test-place",
  rating: 4,
  title: "Invented",
  experience: "Invented test account",
  experienceDate: "2026-01-01",
  relationship: "Visitor",
  publishedAt: "2026-01-02",
  upvotes: 18,
  downvotes: 2,
  moderation: "published",
};
describe("Review integrity and ranking", () => {
  it("uses Wilson lower-bound ranking, not the raw upvote count", () => {
    expect(wilsonLowerBound(18, 2)).toBeCloseTo(0.699, 2);
    expect(wilsonLowerBound(18, 2)).toBeGreaterThan(wilsonLowerBound(100, 100));
    expect(wilsonLowerBound(0, 0)).toBe(0);
  });
  it("keeps place ratings separate from votes and excludes pending reviews", () => {
    expect(placeRating([review, { ...review, rating: 1, moderation: "pending" }])).toEqual({
      count: 1,
      average: 4,
    });
    expect(placeRating([])).toEqual({ count: 0, average: null });
  });
  it("demonstrates one reversible vote without mutating the review", () => {
    expect(voteCounts(review, 1)).toEqual({ up: 19, down: 2 });
    expect(voteCounts(review, -1)).toEqual({ up: 18, down: 3 });
    expect(voteCounts(review, 0)).toEqual({ up: 18, down: 2 });
    expect(review.upvotes).toBe(18);
  });
  it("uses the check-out title from 1 through 49 published reviews", () => {
    expect(futurePlaceTitle("Test Place", 1)).toBe(
      "Test Place — Check Out Real Reviews | ExposeMap",
    );
    expect(futurePlaceTitle("Test Place", 49)).toBe(
      "Test Place — Check Out Real Reviews | ExposeMap",
    );
  });
  it("uses actual published counts starting at 50 reviews", () => {
    expect(futurePlaceTitle("Test Place", 50)).toBe("Test Place — 50 Real Reviews | ExposeMap");
    expect(futurePlaceTitle("Test Place", 123)).toBe("Test Place — 123 Real Reviews | ExposeMap");
  });
});
