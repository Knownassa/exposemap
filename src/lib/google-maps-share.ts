/**
 * Google Maps share-link validation and parsing.
 *
 * These helpers validate and extract information from Google Maps share URLs
 * without scraping, embedding, or requiring API keys. They are reference actions only.
 *
 * Supported URL patterns:
 * - https://www.google.com/maps/place/... (place URLs)
 * - https://www.google.com/maps/search/?api=1&query=... (search URLs)
 * - https://maps.app.goo.gl/... (short links)
 * - https://goo.gl/maps/... (legacy short links)
 *
 * These do NOT extract business details from Google's internal interface.
 * They only validate the URL structure and extract any explicitly encoded
 * query/coordinate information present in the URL itself.
 */

const ALLOWED_HOSTS = new Set([
  "www.google.com",
  "google.com",
  "maps.google.com",
  "maps.app.goo.gl",
  "goo.gl",
]);

export type GoogleMapsLinkType = "place" | "search" | "directions" | "short" | "unknown";

export interface ParsedGoogleMapsLink {
  url: string;
  type: GoogleMapsLinkType;
  /** Query or place name extracted from URL parameters (if present). */
  query: string | null;
  /** Latitude extracted from URL (if present). Not a verified business coordinate. */
  latitude: number | null;
  /** Longitude extracted from URL (if present). Not a verified business coordinate. */
  longitude: number | null;
  /** Whether the URL is a valid Google Maps share link. */
  valid: boolean;
  /** Human-readable reason if invalid. */
  error: string | null;
}

/**
 * Validate that a string is a safe Google Maps share URL.
 * Returns null if the URL is invalid or potentially malicious.
 */
export function validateGoogleMapsShareUrl(input: string): ParsedGoogleMapsLink {
  const trimmed = input.trim();
  if (!trimmed) {
    return {
      url: "",
      type: "unknown",
      query: null,
      latitude: null,
      longitude: null,
      valid: false,
      error: "Please paste a Google Maps link.",
    };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return {
      url: trimmed,
      type: "unknown",
      query: null,
      latitude: null,
      longitude: null,
      valid: false,
      error: "That does not look like a valid URL.",
    };
  }

  // Only allow HTTPS.
  if (parsed.protocol !== "https:") {
    return {
      url: trimmed,
      type: "unknown",
      query: null,
      latitude: null,
      longitude: null,
      valid: false,
      error: "Only HTTPS Google Maps links are accepted.",
    };
  }

  // Check host against allowlist.
  const host = parsed.hostname.toLowerCase();
  if (!ALLOWED_HOSTS.has(host)) {
    return {
      url: trimmed,
      type: "unknown",
      query: null,
      latitude: null,
      longitude: null,
      valid: false,
      error: "That is not a recognized Google Maps link.",
    };
  }

  // Determine link type and extract info.
  const path = parsed.pathname.toLowerCase();
  let type: GoogleMapsLinkType = "unknown";
  let query: string | null = null;
  let latitude: number | null = null;
  let longitude: number | null = null;

  // Short links: maps.app.goo.gl or goo.gl/maps
  if (host === "maps.app.goo.gl" || (host === "goo.gl" && path.startsWith("/maps"))) {
    type = "short";
    // Short links don't encode coordinates directly; they redirect.
    // We accept them as valid references only.
  }
  // Place URLs: /maps/place/...
  else if (path.includes("/maps/place/")) {
    type = "place";
    // Extract place name from path segment after /place/
    const placeMatch = path.match(/\/maps\/place\/([^/]+)/);
    if (placeMatch && placeMatch[1]) {
      try {
        query = decodeURIComponent(placeMatch[1].replace(/\+/g, " "));
      } catch {
        query = placeMatch[1];
      }
    }
  }
  // Search URLs: /maps/search/ or /maps/search/?api=1&query=...
  else if (path.includes("/maps/search")) {
    type = "search";
    const q = parsed.searchParams.get("query") ?? parsed.searchParams.get("q");
    if (q) {
      query = q;
    }
    // Try to extract coordinates from query if present (e.g., "40.7,-74.0")
    if (q) {
      const coordMatch = q.match(/^(-?\d+\.?\d*)\s*,\s*(-?\d+\.?\d*)$/);
      if (coordMatch && coordMatch[1] && coordMatch[2]) {
        latitude = parseFloat(coordMatch[1]);
        longitude = parseFloat(coordMatch[2]);
      }
    }
  }
  // Directions URLs
  else if (path.includes("/maps/dir")) {
    type = "directions";
    const dest = parsed.searchParams.get("destination");
    if (dest) query = dest;
  }
  // Center URLs: /maps/@lat,lng,zoom
  else if (path.includes("/maps/@")) {
    type = "place";
    const coordMatch = path.match(/\/maps\/@(-?\d+\.?\d*),(-?\d+\.?\d*)/);
    if (coordMatch && coordMatch[1] && coordMatch[2]) {
      latitude = parseFloat(coordMatch[1]);
      longitude = parseFloat(coordMatch[2]);
    }
  }

  // Also check for query param with coordinates in any URL type.
  if (latitude === null) {
    const ll = parsed.searchParams.get("ll") ?? parsed.searchParams.get("center");
    if (ll) {
      const coordMatch = ll.match(/^(-?\d+\.?\d*)\s*,\s*(-?\d+\.?\d*)$/);
      if (coordMatch && coordMatch[1] && coordMatch[2]) {
        latitude = parseFloat(coordMatch[1]);
        longitude = parseFloat(coordMatch[2]);
      }
    }
  }

  // Validate coordinates if present.
  if (latitude !== null && (latitude < -90 || latitude > 90)) {
    latitude = null;
    longitude = null;
  }
  if (longitude !== null && (longitude < -180 || longitude > 180)) {
    latitude = null;
    longitude = null;
  }

  return {
    url: trimmed,
    type,
    query,
    latitude,
    longitude,
    valid: true,
    error: null,
  };
}

/**
 * Build a Google Maps search URL from a query string.
 * Re-exported for convenience.
 */
export function buildGoogleMapsSearchUrl(query: string): string {
  const trimmed = query.trim();
  if (!trimmed) return "https://www.google.com/maps";
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(trimmed)}`;
}
