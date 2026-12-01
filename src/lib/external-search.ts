/**
 * Keyless external search helpers.
 *
 * These build official Google Maps / Google Search URLs that open in a new tab.
 * They are reference actions only: they never scrape or automate Google and do
 * not require any API credentials.
 *
 * See docs/integrations/PROVIDERS.md for current status and licensing notes.
 */

/** Build a Google Maps search URL for a place name or address query. */
export function googleMapsSearchUrl(query: string): string {
  const trimmed = query.trim();
  if (!trimmed) return "https://www.google.com/maps";
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(trimmed)}`;
}

/** Build a Google Maps directions URL for a destination query. */
export function googleMapsDirectionsUrl(query: string): string {
  const trimmed = query.trim();
  if (!trimmed) return "https://www.google.com/maps";
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(trimmed)}`;
}

/** Build a Google web search URL for an organization / company query. */
export function googleWebSearchUrl(query: string): string {
  const trimmed = query.trim();
  if (!trimmed) return "https://www.google.com";
  return `https://www.google.com/search?q=${encodeURIComponent(trimmed)}`;
}

/** Build a Google Maps place URL from a name and optional address. */
export function googleMapsPlaceUrl(placeName: string, address?: string | null): string {
  const parts = [placeName, address].filter(Boolean).join(" ");
  return googleMapsSearchUrl(parts || placeName);
}

/** Build a map center+zoom URL from lat/lng. */
export function googleMapsCenterUrl(latitude: number, longitude: number): string {
  return `https://www.google.com/maps/@${latitude},${longitude},15z`;
}
