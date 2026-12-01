import type { Review } from "./types";
export function wilsonLowerBound(up: number, down: number): number {
  const n = up + down;
  if (n <= 0) return 0;
  const z = 1.96,
    p = up / n;
  return (
    (p + (z * z) / (2 * n) - z * Math.sqrt((p * (1 - p) + (z * z) / (4 * n)) / n)) /
    (1 + (z * z) / n)
  );
}
export function placeRating(reviews: Review[]) {
  const published = reviews.filter((r) => r.moderation === "published");
  return {
    count: published.length,
    average: published.length
      ? published.reduce((sum, r) => sum + r.rating, 0) / published.length
      : null,
  };
}
export function futurePlaceTitle(name: string, publishedCount: number) {
  return `${name} — ${publishedCount >= 50 ? `${publishedCount} Real Reviews` : "Check Out Real Reviews"} | ExposeMap`;
}
export function voteCounts(review: Review, direction: -1 | 0 | 1) {
  return {
    up: review.upvotes + (direction === 1 ? 1 : 0),
    down: review.downvotes + (direction === -1 ? 1 : 0),
  };
}
