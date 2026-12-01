import { describe, expect, it } from "vitest";

import { assessReviewRisk } from "@/domain/moderation";
import {
  DEFAULT_FEATURED_POLICY,
  futurePlaceTitle,
  isFeaturedEligible,
  placeRating,
  placeRobots,
  placeTitle,
  selectFeaturedReview,
  sortReviews,
  voteCounts,
  voteRatio,
  wilsonLowerBound,
} from "@/domain/reviews";
import type { Review } from "@/domain/types";

function makeReview(overrides: Partial<Review> = {}): Review {
  return {
    id: "review-1",
    placeId: "place-1",
    rating: 4,
    title: "A useful firsthand experience",
    body: "I visited in person and this describes what I personally experienced at the place.",
    experienceDate: "2026-01-01",
    relationship: "Visitor",
    publishedAt: "2026-01-02T00:00:00.000Z",
    upvotes: 18,
    downvotes: 2,
    status: "published",
    featuredApproved: false,
    viewerVote: 0,
    isOwn: false,
    ...overrides,
  };
}

describe("Wilson lower-bound ranking", () => {
  it("ranks a strong small sample above a perfect tiny sample", () => {
    expect(wilsonLowerBound(18, 2)).toBeGreaterThan(wilsonLowerBound(100, 100));
    expect(wilsonLowerBound(18, 2)).toBeCloseTo(0.699, 2);
    expect(wilsonLowerBound(0, 0)).toBe(0);
  });

  it("increases with evidence at the same ratio", () => {
    expect(wilsonLowerBound(80, 20)).toBeGreaterThan(wilsonLowerBound(8, 2));
  });
});

describe("place ratings", () => {
  it("averages published star ratings and excludes pending or removed reviews", () => {
    const reviews = [
      makeReview({ rating: 4 }),
      makeReview({ id: "review-2", rating: 1, status: "pending" }),
      makeReview({ id: "review-3", rating: 5, status: "removed" }),
    ];
    expect(placeRating(reviews)).toEqual({ count: 1, average: 4 });
    expect(placeRating([])).toEqual({ count: 0, average: null });
  });

  it("keeps ratings independent of vote counts", () => {
    const lowVotes = makeReview({ rating: 4, upvotes: 1, downvotes: 0 });
    const highVotes = makeReview({ rating: 4, upvotes: 500, downvotes: 0 });
    expect(placeRating([lowVotes])).toEqual(placeRating([highVotes]));
  });
});

describe("one reversible vote without mutating the review", () => {
  it("adds, reverses and clears a vote", () => {
    const review = makeReview();
    expect(voteCounts(review, 1)).toEqual({ up: 19, down: 2 });
    expect(voteCounts(review, -1)).toEqual({ up: 18, down: 3 });
    expect(voteCounts(review, 0)).toEqual({ up: 18, down: 2 });
    expect(review.upvotes).toBe(18);
  });
});

describe("SEO title boundaries", () => {
  it("uses place information at zero published reviews", () => {
    expect(placeTitle({ name: "Test Place", publishedCount: 0 })).toBe(
      "Test Place — Place Information | ExposeMap",
    );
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
    expect(futurePlaceTitle("Test Place", 100)).toBe("Test Place — 100 Real Reviews | ExposeMap");
    expect(futurePlaceTitle("Test Place", 123)).toBe("Test Place — 123 Real Reviews | ExposeMap");
  });

  it("gives a featured headline title only when provided", () => {
    const featured = makeReview({ title: "Why this place matters" });
    expect(placeTitle({ name: "Test Place", publishedCount: 10, featured })).toBe(
      "Review: Why this place matters — Test Place | ExposeMap",
    );
  });

  it("indexes only places with at least one published review", () => {
    expect(placeRobots(0)).toBe("noindex, follow");
    expect(placeRobots(1)).toBe("index, follow");
  });
});

describe("featured headline policy boundaries", () => {
  it("requires moderation approval, 101 upvotes and an 80 percent ratio", () => {
    expect(DEFAULT_FEATURED_POLICY.minUpvotes).toBe(101);
    expect(DEFAULT_FEATURED_POLICY.minRatio).toBe(0.8);
    expect(DEFAULT_FEATURED_POLICY.requireModerationApproval).toBe(true);
  });

  it("rejects 100 upvotes and accepts 101 with a safe ratio", () => {
    expect(
      isFeaturedEligible(
        makeReview({ upvotes: 100, downvotes: 0, featuredApproved: true }),
        DEFAULT_FEATURED_POLICY,
      ),
    ).toBe(false);
    expect(
      isFeaturedEligible(
        makeReview({ upvotes: 101, downvotes: 0, featuredApproved: true }),
        DEFAULT_FEATURED_POLICY,
      ),
    ).toBe(true);
  });

  it("rejects unapproved, low-ratio and non-published reviews", () => {
    expect(
      isFeaturedEligible(makeReview({ upvotes: 200, downvotes: 0, featuredApproved: false })),
    ).toBe(false);
    expect(
      isFeaturedEligible(makeReview({ upvotes: 101, downvotes: 26, featuredApproved: true })),
    ).toBe(false);
    expect(
      isFeaturedEligible(
        makeReview({ status: "pending", upvotes: 200, downvotes: 0, featuredApproved: true }),
      ),
    ).toBe(false);
    expect(voteRatio(101, 26)).toBeLessThan(0.8);
  });

  it("selects the eligible review with the strongest Wilson score", () => {
    const strong = makeReview({
      id: "strong",
      upvotes: 150,
      downvotes: 10,
      featuredApproved: true,
      title: "Strong approval",
    });
    const weak = makeReview({
      id: "weak",
      upvotes: 101,
      downvotes: 24,
      featuredApproved: true,
      title: "Weak approval",
    });
    expect(selectFeaturedReview([weak, strong], DEFAULT_FEATURED_POLICY)?.id).toBe("strong");
  });
});

describe("review sorting", () => {
  const older = makeReview({ id: "older", rating: 5, publishedAt: "2026-01-01T00:00:00.000Z" });
  const newer = makeReview({
    id: "newer",
    rating: 3,
    upvotes: 2,
    downvotes: 0,
    publishedAt: "2026-02-01T00:00:00.000Z",
  });

  it("sorts by newest, highest and lowest", () => {
    expect(sortReviews([older, newer], "newest")[0]?.id).toBe("newer");
    expect(sortReviews([older, newer], "highest")[0]?.id).toBe("older");
    expect(sortReviews([older, newer], "lowest")[0]?.id).toBe("newer");
  });

  it("sorts by helpfulness using the Wilson lower bound", () => {
    const helpful = makeReview({ id: "helpful", upvotes: 20, downvotes: 1 });
    const raw = makeReview({ id: "raw", upvotes: 21, downvotes: 10 });
    expect(sortReviews([raw, helpful], "helpful")[0]?.id).toBe("helpful");
  });
});

describe("review risk assessment", () => {
  it("publishes ordinary firsthand reviews immediately", () => {
    const assessment = assessReviewRisk({
      title: "Clear and calm",
      body: "I visited in person and the staff explained each step clearly.",
    });
    expect(assessment.status).toBe("published");
    expect(assessment.reasons).toEqual([]);
  });

  it("holds contact details, links and high-risk allegations", () => {
    expect(
      assessReviewRisk({
        title: "Contact me",
        body: "Reach me at someone@example.test about my visit to this place.",
      }).status,
    ).toBe("pending");
    expect(
      assessReviewRisk({
        title: "More information",
        body: "See https://example.test for the details of my experience here.",
      }).status,
    ).toBe("pending");
    expect(
      assessReviewRisk({
        title: "Allegation",
        body: "I want to describe an allegation of fraud that I personally experienced.",
      }).status,
    ).toBe("pending");
  });
});
