import { describe, expect, it } from "vitest";

import { calculateReputationTimeline } from "@/domain/reputation";
import type { Review } from "@/domain/types";

function review(id: string, rating: number, publishedAt: string): Review {
  return {
    id,
    placeId: "place-1",
    rating,
    title: `Review ${id}`,
    body: "A firsthand account that is long enough to be realistic.",
    experienceDate: "2026-01-01",
    relationship: "Visitor",
    publishedAt,
    upvotes: 0,
    downvotes: 0,
    status: "published",
    featuredApproved: false,
    viewerVote: 0,
    isOwn: false,
  };
}

describe("calculateReputationTimeline", () => {
  it("returns empty for no reviews", () => {
    expect(calculateReputationTimeline([])).toEqual([]);
  });

  it("builds cumulative averages in chronological order", () => {
    const reviews = [
      review("b", 4, "2026-02-01T00:00:00.000Z"),
      review("a", 2, "2026-01-01T00:00:00.000Z"),
    ];
    const timeline = calculateReputationTimeline(reviews);
    expect(timeline).toHaveLength(2);
    expect(timeline[0]!).toMatchObject({ date: "2026-01-01", average: 2, count: 1 });
    expect(timeline[1]!).toMatchObject({ date: "2026-02-01", average: 3, count: 2 });
  });

  it("excludes pending and removed reviews", () => {
    const pending: Review = { ...review("p", 5, "2026-03-01T00:00:00.000Z"), status: "pending" };
    const removed: Review = { ...review("r", 1, "2026-03-02T00:00:00.000Z"), status: "removed" };
    const timeline = calculateReputationTimeline([
      pending,
      removed,
      review("a", 3, "2026-01-01T00:00:00.000Z"),
    ]);
    expect(timeline).toHaveLength(1);
    expect(timeline[0]!.count).toBe(1);
  });
});
