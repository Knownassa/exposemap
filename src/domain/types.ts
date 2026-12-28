export const categoryIds = [
  "offices-organizations",
  "universities",
  "hospitals-healthcare",
  "shops",
  "community-ngos",
  "restaurants-cafes",
  "hotels",
  "government",
  "schools",
  "factories-industry",
  "services",
  "culture",
  "transport",
  "other",
] as const;

export type CategoryId = (typeof categoryIds)[number];

export interface Category {
  id: CategoryId;
  label: string;
}

export type Verification = "imported" | "community" | "verified" | "claimed";

export interface PlaceSource {
  provider: string;
  externalId: string | null;
  url: string | null;
  license: string | null;
  attribution: string | null;
}

export interface Organization {
  id: string;
  name: string;
  slug: string;
  website: string | null;
  placeIds: string[];
}

export interface Place {
  id: string;
  slug: string;
  name: string;
  category: CategoryId;
  categoryLabel: string;
  longitude: number;
  latitude: number;
  locality: string | null;
  address: string | null;
  postcode: string | null;
  website: string | null;
  phone: string | null;
  organizationId: string | null;
  organizationName: string | null;
  parentPlaceId: string | null;
  kind: string;
  source: PlaceSource;
  /** The Google Maps link a member gave for this place, if any. */
  googleMapsUrl?: string | null;
  verification: Verification;
  reviewCount: number;
  averageRating: number | null;
  negativeReviewCount: number;
}

export type ReviewStatus = "pending" | "published" | "removed";

export interface Review {
  id: string;
  placeId: string;
  rating: number;
  title: string;
  body: string;
  experienceDate: string;
  relationship: string;
  publishedAt: string;
  upvotes: number;
  downvotes: number;
  status: ReviewStatus;
  featuredApproved: boolean;
  viewerVote: -1 | 0 | 1;
  isOwn: boolean;
  issueType?: string | null;
}

export interface ReviewReport {
  id: string;
  reviewId: string;
  reason: string;
  details: string | null;
  status: "open" | "resolved" | "dismissed";
  createdAt: string;
}

export interface Viewer {
  id: string;
  email: string;
  role: "member" | "moderator" | "admin";
  displayName: string | null;
}

export interface MapBounds {
  west: number;
  south: number;
  east: number;
  north: number;
}

export interface PlaceSearchInput {
  query: string;
  category?: CategoryId | "";
  bounds?: MapBounds;
  limit?: number;
}

export interface GeoProvider {
  search(input: PlaceSearchInput): Promise<Place[]>;
  reverse(longitude: number, latitude: number): Promise<Place | null>;
}

export interface PlaceRepository {
  search(input: PlaceSearchInput): Promise<Place[]>;
  getBySlug(slug: string): Promise<Place | null>;
  listSitemapPlaces(): Promise<Place[]>;
}

export interface ReviewRepository {
  listByPlace(placeId: string): Promise<Review[]>;
}

export interface FeaturedReviewPolicy {
  minUpvotes: number;
  minRatio: number;
  requireModerationApproval: boolean;
}

export interface ReviewSummary {
  count: number;
  average: number | null;
}
