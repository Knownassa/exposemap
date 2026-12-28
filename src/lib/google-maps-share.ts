/**
 * Read a Google Maps link that a person pasted.
 *
 * Only what is written in the link itself is read: the place name, the pin and
 * the place's Google id. No Google page is loaded and no business details
 * (address, phone, rating, reviews, photos, hours) are copied. Short links are
 * expanded on the server by following redirects only (see backend/google-maps.ts).
 */

const GOOGLE_HOST =
  /^(www\.|maps\.)?google\.(com|com\.au|com\.bd|com\.my|com\.pk|com\.sa|com\.sg|co\.in|co\.jp|co\.uk|ae|ca|de|fr)$/;
const MAX_LENGTH = 2000;

export type GoogleMapsLinkType = "place" | "search" | "directions" | "short" | "unknown";

export interface ParsedGoogleMapsLink {
  url: string;
  type: GoogleMapsLinkType;
  /** Place name written in the link, if any. */
  query: string | null;
  /** Pin written in the link, if any. Not a verified coordinate. */
  latitude: number | null;
  longitude: number | null;
  /** Stable id for the same place pasted twice. */
  key: string;
  valid: boolean;
  error: string | null;
}

function invalid(url: string, error: string): ParsedGoogleMapsLink {
  return {
    url,
    type: "unknown",
    query: null,
    latitude: null,
    longitude: null,
    key: "",
    valid: false,
    error,
  };
}

function decode(value: string): string {
  const spaced = value.replace(/\+/g, " ");
  try {
    return decodeURIComponent(spaced);
  } catch {
    return spaced;
  }
}

function pair(value: string | null | undefined): [number, number] | null {
  const match = value?.replace(/\+/g, "").match(/^\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*$/);
  return match ? inRange(Number(match[1]), Number(match[2])) : null;
}

function inRange(latitude: number, longitude: number): [number, number] | null {
  return Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180 ? [latitude, longitude] : null;
}

/** A `q` value is often "Name, street, city". Keep the name only. */
function nameFrom(value: string | null | undefined): string | null {
  if (!value || pair(value)) return null;
  const name = value.split(",")[0]?.trim();
  return name ? name.slice(0, 200) : null;
}

export function validateGoogleMapsShareUrl(input: string): ParsedGoogleMapsLink {
  const trimmed = input.trim();
  if (!trimmed) return invalid("", "Please paste a Google Maps link.");
  if (trimmed.length > MAX_LENGTH) return invalid(trimmed, "That link is too long.");

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return invalid(trimmed, "That does not look like a valid URL.");
  }
  if (parsed.protocol !== "https:") {
    return invalid(trimmed, "Only HTTPS Google Maps links are accepted.");
  }
  if (parsed.port || parsed.username || parsed.password) {
    return invalid(trimmed, "That is not a recognized Google Maps link.");
  }

  const host = parsed.hostname.toLowerCase();
  const path = parsed.pathname;
  const short =
    host === "maps.app.goo.gl" || (host === "goo.gl" && path.startsWith("/maps/"));
  const isMaps =
    GOOGLE_HOST.test(host) && (host.startsWith("maps.") || /^\/maps(\/|$)/.test(path));
  if (!short && !isMaps) return invalid(trimmed, "That is not a recognized Google Maps link.");

  if (short) {
    return {
      url: trimmed,
      type: "short",
      query: null,
      latitude: null,
      longitude: null,
      key: `short:${host}${path}`,
      valid: true,
      error: null,
    };
  }

  const params = parsed.searchParams;
  let type: GoogleMapsLinkType = "unknown";
  let query: string | null = null;

  const placeSegment = path.match(/\/maps\/place\/([^/]+)/)?.[1];
  const searchSegment = path.match(/\/maps\/search\/([^/]+)/)?.[1];
  if (placeSegment) {
    type = "place";
    query = nameFrom(decode(placeSegment));
  } else if (path.startsWith("/maps/search")) {
    type = "search";
    query = nameFrom(params.get("query") ?? params.get("q") ?? decode(searchSegment ?? ""));
  } else if (path.startsWith("/maps/dir")) {
    type = "directions";
    query = nameFrom(params.get("destination"));
  } else if (path.includes("/@")) {
    type = "place";
  } else {
    query = nameFrom(params.get("q") ?? params.get("query"));
    if (query || params.has("cid")) type = "place";
  }

  // `!3d…!4d…` is the pin. `@lat,lng` is only where the screen was centred.
  const whole = decode(path + parsed.search);
  const pins = [...whole.matchAll(/!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/g)];
  const pin = pins.at(-1);
  const centre = whole.match(/\/@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/);
  const found =
    (pin ? inRange(Number(pin[1]), Number(pin[2])) : null) ??
    (centre ? inRange(Number(centre[1]), Number(centre[2])) : null) ??
    pair(params.get("q")) ??
    pair(params.get("query")) ??
    pair(params.get("ll")) ??
    pair(params.get("destination")) ??
    pair(searchSegment ? decodeURIComponent(searchSegment) : null);

  const googleId =
    whole.match(/!1s(0x[0-9a-f]+:0x[0-9a-f]+)/i)?.[1] ?? params.get("ftid") ?? params.get("cid");
  const key = googleId
    ? `id:${googleId.toLowerCase()}`
    : query && found
      ? `at:${query.toLowerCase()}@${found[0].toFixed(4)},${found[1].toFixed(4)}`
      : `url:${trimmed}`;

  return {
    url: trimmed,
    type,
    query,
    latitude: found?.[0] ?? null,
    longitude: found?.[1] ?? null,
    key: key.slice(0, 500),
    valid: true,
    error: null,
  };
}

export function buildGoogleMapsSearchUrl(query: string): string {
  const trimmed = query.trim();
  if (!trimmed) return "https://www.google.com/maps";
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(trimmed)}`;
}
