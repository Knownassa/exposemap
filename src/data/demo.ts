import type { Category, Place, PlaceRepository, Review, ReviewRepository } from "@/domain/types";
// Never use this fixture as a seed or production record. The names and narratives are invented.
const fictionalPlaces: Place[] = [
  {
    id: "demo-1",
    slug: "alder-house",
    name: "Alder House",
    category: "Offices & Organizations",
    longitude: -0.126,
    latitude: 51.516,
    locality: "London map area",
    source: "fictional-demo",
    verified: false,
  },
  {
    id: "demo-2",
    slug: "northbank-learning-centre",
    name: "Northbank Learning Centre",
    category: "Universities",
    longitude: -0.139,
    latitude: 51.524,
    locality: "London map area",
    source: "fictional-demo",
    verified: false,
  },
  {
    id: "demo-3",
    slug: "fern-and-field",
    name: "Fern & Field",
    category: "Shops",
    longitude: -0.113,
    latitude: 51.513,
    locality: "London map area",
    source: "fictional-demo",
    verified: false,
  },
  {
    id: "demo-4",
    slug: "common-ground-collective",
    name: "Common Ground Collective",
    category: "Community & NGOs",
    longitude: -0.101,
    latitude: 51.524,
    locality: "London map area",
    source: "fictional-demo",
    verified: false,
  },
  {
    id: "demo-5",
    slug: "willow-care-centre",
    name: "Willow Care Centre",
    category: "Hospitals",
    longitude: -0.151,
    latitude: 51.512,
    locality: "London map area",
    source: "fictional-demo",
    verified: false,
  },
  {
    id: "demo-6",
    slug: "morrow-studio",
    name: "Morrow Studio",
    category: "Offices & Organizations",
    longitude: -0.108,
    latitude: 51.506,
    locality: "London map area",
    source: "fictional-demo",
    verified: false,
  },
];
const fictionalReviews: Review[] = [
  {
    id: "review-demo-1",
    placeId: "demo-1",
    rating: 4,
    title: "A clear process, with a little waiting",
    experience:
      "In this fictional visit, the reception team explained each step and gave me a written checklist. I waited longer than expected, but left knowing what would happen next. A clearer appointment window would have helped.",
    experienceDate: "2026-10-12",
    relationship: "Visitor",
    publishedAt: "2026-10-15",
    upvotes: 18,
    downvotes: 2,
    moderation: "published",
  },
  {
    id: "review-demo-2",
    placeId: "demo-1",
    rating: 2,
    title: "Follow-up could be more consistent",
    experience:
      "This invented account describes a straightforward first appointment, followed by two unanswered messages. The staff were polite in person. I would have appreciated one point of contact for the follow-up.",
    experienceDate: "2026-09-08",
    relationship: "Visitor",
    publishedAt: "2026-09-10",
    upvotes: 7,
    downvotes: 3,
    moderation: "published",
  },
  {
    id: "review-demo-3",
    placeId: "demo-2",
    rating: 5,
    title: "Space to ask questions",
    experience:
      "In this fictional example, the introductory session was well organized and there was time to ask questions. The quiet reading area made a good impression.",
    experienceDate: "2026-10-20",
    relationship: "Student",
    publishedAt: "2026-10-22",
    upvotes: 9,
    downvotes: 1,
    moderation: "published",
  },
  {
    id: "review-demo-4",
    placeId: "demo-3",
    rating: 4,
    title: "Helpful and unhurried",
    experience:
      "This is an invented visit, not a real customer review. I was able to compare options without feeling rushed, and the information was easy to understand.",
    experienceDate: "2026-11-02",
    relationship: "Customer",
    publishedAt: "2026-11-03",
    upvotes: 4,
    downvotes: 0,
    moderation: "published",
  },
];
export const isDemo = import.meta.env.DEV;
export const places = isDemo ? fictionalPlaces : [];
export const reviews = isDemo ? fictionalReviews : [];
export const categories: Category[] = [
  "Offices & Organizations",
  "Universities",
  "Hospitals",
  "Shops",
  "Community & NGOs",
];
export const demoPlaceRepository: PlaceRepository = {
  async search(query, category) {
    return places.filter(
      (p) =>
        (!category || p.category === category) &&
        `${p.name} ${p.category} ${p.locality}`.toLowerCase().includes(query.toLowerCase()),
    );
  },
  async getBySlug(slug) {
    return places.find((p) => p.slug === slug) ?? null;
  },
};
export const demoReviewRepository: ReviewRepository = {
  async listByPlace(placeId) {
    return reviews.filter((r) => r.placeId === placeId);
  },
};
