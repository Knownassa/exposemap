import { describe, expect, it } from "vitest";

import { absoluteUrl, buildPageHead, buildPlaceHead } from "@/domain/metadata";
import type { Place, Review } from "@/domain/types";

const place: Place = {
  id: "place-1",
  slug: "example-place",
  name: "Example Place",
  category: "other",
  categoryLabel: "Other Places",
  longitude: -0.1278,
  latitude: 51.5185,
  locality: "Bloomsbury, London",
  address: "1 Example Street",
  postcode: "WC1A 1AA",
  website: "https://example.test",
  phone: null,
  organizationId: null,
  organizationName: null,
  parentPlaceId: null,
  kind: "place",
  source: {
    provider: "openstreetmap",
    externalId: "node/1",
    url: "https://www.openstreetmap.org/node/1",
    license: "ODbL-1.0",
    attribution: "© OpenStreetMap contributors",
  },
  verification: "imported",
  reviewCount: 0,
  averageRating: null,
  negativeReviewCount: 0,
};

function review(id: string, rating = 4): Review {
  return {
    id,
    placeId: place.id,
    rating,
    title: `Review ${id}`,
    body: `A firsthand account for review ${id} that is long enough to be realistic.`,
    experienceDate: "2026-01-01",
    relationship: "Visitor",
    publishedAt: "2026-01-02T00:00:00.000Z",
    upvotes: 3,
    downvotes: 0,
    status: "published",
    featuredApproved: false,
    viewerVote: 0,
    isOwn: false,
  };
}

function meta(head: { meta: Array<Record<string, unknown>> }, key: string): unknown {
  const entry = head.meta.find(
    (item) =>
      item["name"] === key || item["property"] === key || (key === "title" && "title" in item),
  );
  return entry?.["content"] ?? entry?.["title"];
}

describe("absolute URLs", () => {
  it("joins paths without duplicate slashes", () => {
    expect(absoluteUrl("https://exposemap.example", "/places/a")).toBe(
      "https://exposemap.example/places/a",
    );
    expect(absoluteUrl("https://exposemap.example/", "/places/a")).toBe(
      "https://exposemap.example/places/a",
    );
  });
});

describe("place page metadata", () => {
  it("marks a place with no reviews noindex and avoids review claims", () => {
    const head = buildPlaceHead({
      place,
      reviews: [],
      featured: null,
      baseUrl: "https://exposemap.example",
    });
    expect(meta(head, "robots")).toBe("noindex, follow");
    expect(meta(head, "title")).toBe("Example Place — Place Information | ExposeMap");
    expect(head.links).toEqual([
      { rel: "canonical", href: "https://exposemap.example/places/example-place" },
    ]);
    const structured = JSON.parse(head.scripts[0]!.children);
    expect(structured["@type"]).toBe("Place");
    expect(structured.aggregateRating).toBeUndefined();
  });

  it("indexes a place at one review with the check-out title", () => {
    const head = buildPlaceHead({
      place,
      reviews: [review("a")],
      featured: null,
      baseUrl: "https://exposemap.example",
    });
    expect(meta(head, "robots")).toBe("index, follow");
    expect(meta(head, "title")).toBe("Example Place — Check Out Real Reviews | ExposeMap");
    const structured = JSON.parse(head.scripts[0]!.children);
    expect(structured.aggregateRating.reviewCount).toBe(1);
  });

  it("uses the actual count at 50 reviews", () => {
    const reviews = Array.from({ length: 50 }, (_, index) => review(String(index)));
    const head = buildPlaceHead({
      place,
      reviews,
      featured: null,
      baseUrl: "https://exposemap.example",
    });
    expect(meta(head, "title")).toBe("Example Place — 50 Real Reviews | ExposeMap");
    expect(meta(head, "robots")).toBe("index, follow");
  });

  it("uses the featured review headline when moderation approved", () => {
    const featured = { ...review("featured"), featuredApproved: true, upvotes: 150 };
    const head = buildPlaceHead({
      place,
      reviews: [featured],
      featured,
      baseUrl: "https://exposemap.example",
    });
    expect(meta(head, "title")).toBe("Review: Review featured — Example Place | ExposeMap");
  });
});

describe("generic page metadata", () => {
  it("sets canonical, robots and Open Graph defaults", () => {
    const head = buildPageHead({
      title: "Explore | ExposeMap",
      description: "Explore places.",
      path: "/explore",
      baseUrl: "https://exposemap.example",
    });
    expect(meta(head, "robots")).toBe("index, follow");
    expect(head.links[0]).toEqual({
      rel: "canonical",
      href: "https://exposemap.example/explore",
    });
    expect(meta(head, "og:title")).toBe("Explore | ExposeMap");
  });
});
