import { placeRobots, placeTitle } from "./reviews";
import type { Place, Review } from "./types";

export interface PageHeadInput {
  title: string;
  description: string;
  path: string;
  baseUrl: string;
  robots?: string;
  structuredData?: unknown;
}

export function absoluteUrl(baseUrl: string, path: string): string {
  return new URL(path, baseUrl.endsWith("/") ? baseUrl : `${baseUrl}/`).toString();
}

export function buildPageHead(input: PageHeadInput) {
  const canonical = absoluteUrl(input.baseUrl, input.path);
  return {
    meta: [
      { title: input.title },
      { name: "description", content: input.description },
      { name: "robots", content: input.robots ?? "index, follow" },
      { property: "og:title", content: input.title },
      { property: "og:description", content: input.description },
      { property: "og:type", content: "website" },
      { property: "og:url", content: canonical },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [{ rel: "canonical", href: canonical }],
    ...(input.structuredData
      ? {
          scripts: [
            {
              type: "application/ld+json",
              children: JSON.stringify(input.structuredData).replace(/</g, "\\u003c"),
            },
          ],
        }
      : {}),
  };
}

export function buildPlaceHead(input: {
  place: Place;
  reviews: Review[];
  featured: Review | null;
  baseUrl: string;
}) {
  const { place, reviews, featured } = input;
  const count = reviews.length;
  const title = placeTitle({ name: place.name, publishedCount: count, featured });
  const locality = place.locality ? ` in ${place.locality}` : "";
  const description = count
    ? `${count} independent community review${count === 1 ? "" : "s"}${locality} for ${place.name}. Read firsthand experiences, ratings and place information.`
    : `Place information for ${place.name}${locality}. No published community reviews yet.`;
  const canonical = absoluteUrl(input.baseUrl, `/places/${place.slug}`);

  const structuredData = {
    "@context": "https://schema.org",
    "@type": "Place",
    name: place.name,
    url: canonical,
    ...(place.address
      ? {
          address: {
            "@type": "PostalAddress",
            streetAddress: place.address,
            addressLocality: place.locality ?? undefined,
            postalCode: place.postcode ?? undefined,
            addressCountry: "GB",
          },
        }
      : {}),
    ...(place.website ? { sameAs: [place.website] } : {}),
    geo: {
      "@type": "GeoCoordinates",
      latitude: place.latitude,
      longitude: place.longitude,
    },
    ...(count
      ? {
          aggregateRating: {
            "@type": "AggregateRating",
            ratingValue: Number(
              (reviews.reduce((sum, review) => sum + review.rating, 0) / count).toFixed(2),
            ),
            reviewCount: count,
            bestRating: 5,
            worstRating: 1,
          },
          review: reviews.slice(0, 10).map((review) => ({
            "@type": "Review",
            name: review.title,
            reviewBody: review.body,
            datePublished: review.publishedAt,
            author: { "@type": "Person", name: "Anonymous reviewer" },
            reviewRating: {
              "@type": "Rating",
              ratingValue: review.rating,
              bestRating: 5,
              worstRating: 1,
            },
          })),
        }
      : {}),
  };

  return {
    meta: [
      { title },
      { name: "description", content: description },
      { name: "robots", content: placeRobots(count) },
      { property: "og:title", content: title },
      { property: "og:description", content: description },
      { property: "og:type", content: "article" },
      { property: "og:url", content: canonical },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [{ rel: "canonical", href: canonical }],
    scripts: [
      {
        type: "application/ld+json",
        children: JSON.stringify(structuredData).replace(/</g, "\\u003c"),
      },
    ],
  };
}
