export type Category =
  "Offices & Organizations" | "Universities" | "Hospitals" | "Shops" | "Community & NGOs";
export interface Organization {
  id: string;
  name: string;
  placeIds: string[];
}
export interface Place {
  id: string;
  slug: string;
  name: string;
  category: Category;
  longitude: number;
  latitude: number;
  locality: string;
  address?: string;
  website?: string;
  organizationId?: string;
  source: "fictional-demo" | "community-request";
  verified: boolean;
}
export interface Review {
  id: string;
  placeId: string;
  rating: number;
  title: string;
  experience: string;
  experienceDate: string;
  relationship: string;
  publishedAt: string;
  upvotes: number;
  downvotes: number;
  moderation: "published" | "pending" | "removed";
}
export interface Vote {
  reviewId: string;
  direction: -1 | 0 | 1;
}
export interface GeoProvider {
  search(query: string): Promise<Place[]>;
  reverse(longitude: number, latitude: number): Promise<Place | null>;
}
export interface PlaceRepository {
  search(query: string, category?: Category): Promise<Place[]>;
  getBySlug(slug: string): Promise<Place | null>;
}
export interface ReviewRepository {
  listByPlace(placeId: string): Promise<Review[]>;
}
