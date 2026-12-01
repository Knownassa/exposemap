import { categoryIds, type Category, type CategoryId } from "./types";

export const CATEGORY_LABELS: Record<CategoryId, string> = {
  "offices-organizations": "Offices & Organizations",
  universities: "Universities",
  "hospitals-healthcare": "Hospitals & Healthcare",
  shops: "Shops",
  "community-ngos": "Community & NGOs",
  "restaurants-cafes": "Restaurants & Cafés",
  hotels: "Hotels",
  government: "Government & Public Services",
  schools: "Schools",
  "factories-industry": "Factories & Industry",
  services: "Services",
  culture: "Culture & Museums",
  transport: "Transport",
  other: "Other Places",
};

export const CATEGORY_OPTIONS: Category[] = categoryIds.map((id) => ({
  id,
  label: CATEGORY_LABELS[id],
}));

export function categoryLabel(id: string): string {
  return CATEGORY_LABELS[id as CategoryId] ?? "Other Places";
}
