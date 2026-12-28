/**
 * Server-only Geoapify adapter.
 *
 * Disabled unless GEOAPIFY_ENABLED=true and GEOAPIFY_API_KEY is set.
 * Never exposes the API key to the browser. All requests are server-side.
 * Implements request deduplication, in-memory caching, timeouts and quota
 * protection via a simple per-process request counter.
 */

import { serverEnv } from "../env";

const GEOAPIFY_BASE = "https://api.geoapify.com/v2";
const TIMEOUT_MS = 8000;
const CACHE_TTL_MS = 5 * 60 * 1000;
const MAX_REQUESTS_PER_MINUTE = 30;

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

const cache = new Map<string, CacheEntry<unknown>>();
const inflight = new Map<string, Promise<unknown>>();
let requestCount = 0;
let requestWindowStart = Date.now();

function isAvailable(): boolean {
  return (
    process.env["GEOAPIFY_ENABLED"] === "true" && Boolean(process.env["GEOAPIFY_API_KEY"]?.trim())
  );
}

function getApiKey(): string {
  return process.env["GEOAPIFY_API_KEY"]!.trim();
}

function checkQuota(): boolean {
  const now = Date.now();
  if (now - requestWindowStart > 60_000) {
    requestWindowStart = now;
    requestCount = 0;
  }
  if (requestCount >= MAX_REQUESTS_PER_MINUTE) return false;
  requestCount += 1;
  return true;
}

async function fetchWithTimeout(url: string): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    return await fetch(url, { signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

function cacheGet<T>(key: string): T | null {
  const entry = cache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    cache.delete(key);
    return null;
  }
  return entry.value as T;
}

function cacheSet<T>(key: string, value: T): void {
  cache.set(key, { value, expiresAt: Date.now() + CACHE_TTL_MS });
}

export interface GeoapifyPlace {
  id: string;
  name: string;
  latitude: number;
  longitude: number;
  address: string | null;
  city: string | null;
  country: string | null;
  categories: string[];
  website: string | null;
  phone: string | null;
  source: "geoapify";
}

function mapFeature(feature: {
  properties?: Record<string, unknown>;
  geometry?: { coordinates?: [number, number] };
}): GeoapifyPlace | null {
  const props = feature.properties ?? {};
  const name = (props["name"] as string | undefined)?.trim();
  if (!name) return null;
  const coords = feature.geometry?.coordinates;
  if (!coords || coords.length < 2) return null;
  const lon = Number(coords[0]);
  const lat = Number(coords[1]);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  const categories = Array.isArray(props["categories"]) ? (props["categories"] as string[]) : [];
  return {
    id: String(props["place_id"] ?? props["osm_id"] ?? `${lat},${lon}`),
    name,
    latitude: lat,
    longitude: lon,
    address: (props["formatted"] as string | undefined) ?? null,
    city: (props["city"] as string | undefined) ?? null,
    country: (props["country"] as string | undefined) ?? null,
    categories,
    website: (props["website"] as string | undefined) ?? null,
    phone: (props["phone"] as string | undefined) ?? null,
    source: "geoapify",
  };
}

export async function geoapifySearch(
  query: string,
  options: {
    limit?: number;
    bbox?: { west: number; south: number; east: number; north: number };
  } = {},
): Promise<GeoapifyPlace[]> {
  if (!isAvailable()) return [];
  if (!query.trim()) return [];
  const cacheKey = `search:${query}:${JSON.stringify(options)}`;
  const cached = cacheGet<GeoapifyPlace[]>(cacheKey);
  if (cached) return cached;

  const existing = inflight.get(cacheKey);
  if (existing) return existing as Promise<GeoapifyPlace[]>;

  const promise = (async () => {
    if (!checkQuota()) return [];
    try {
      const params = new URLSearchParams({
        text: query.trim(),
        apiKey: getApiKey(),
        limit: String(options.limit ?? 20),
      });
      if (options.bbox) {
        const { west, south, east, north } = options.bbox;
        params.set("filter", `rect:${west},${south},${east},${north}`);
      }
      const url = `${GEOAPIFY_BASE}/places?${params.toString()}`;
      const response = await fetchWithTimeout(url);
      if (!response.ok) return [];
      const data = (await response.json()) as { features?: unknown[] };
      const results = (data.features ?? [])
        .map((f) =>
          mapFeature(
            f as {
              properties?: Record<string, unknown>;
              geometry?: { coordinates?: [number, number] };
            },
          ),
        )
        .filter((p): p is GeoapifyPlace => p !== null);
      cacheSet(cacheKey, results);
      return results;
    } catch {
      return [];
    } finally {
      inflight.delete(cacheKey);
    }
  })();

  inflight.set(cacheKey, promise);
  return promise;
}

export async function geoapifyReverseGeocode(
  latitude: number,
  longitude: number,
): Promise<GeoapifyPlace | null> {
  if (!isAvailable()) return null;
  const cacheKey = `reverse:${latitude.toFixed(5)},${longitude.toFixed(5)}`;
  const cached = cacheGet<GeoapifyPlace | null>(cacheKey);
  if (cached !== null) return cached;

  if (!checkQuota()) return null;
  try {
    const params = new URLSearchParams({
      lat: String(latitude),
      lon: String(longitude),
      apiKey: getApiKey(),
    });
    const url = `${GEOAPIFY_BASE}/geocode/reverse?${params.toString()}`;
    const response = await fetchWithTimeout(url);
    if (!response.ok) return null;
    const data = (await response.json()) as { features?: unknown[] };
    const result =
      (data.features ?? [])
        .map((f) =>
          mapFeature(
            f as {
              properties?: Record<string, unknown>;
              geometry?: { coordinates?: [number, number] };
            },
          ),
        )
        .find((p): p is GeoapifyPlace => p !== null) ?? null;
    cacheSet(cacheKey, result);
    return result;
  } catch {
    return null;
  }
}

export async function geoapifyAutocomplete(
  text: string,
  options: { limit?: number } = {},
): Promise<GeoapifyPlace[]> {
  if (!isAvailable()) return [];
  if (!text.trim()) return [];
  const cacheKey = `autocomplete:${text}:${options.limit ?? 10}`;
  const cached = cacheGet<GeoapifyPlace[]>(cacheKey);
  if (cached) return cached;

  if (!checkQuota()) return [];
  try {
    const params = new URLSearchParams({
      text: text.trim(),
      apiKey: getApiKey(),
      limit: String(options.limit ?? 10),
    });
    const url = `${GEOAPIFY_BASE}/geocode/autocomplete?${params.toString()}`;
    const response = await fetchWithTimeout(url);
    if (!response.ok) return [];
    const data = (await response.json()) as { features?: unknown[] };
    const results = (data.features ?? [])
      .map((f) =>
        mapFeature(
          f as {
            properties?: Record<string, unknown>;
            geometry?: { coordinates?: [number, number] };
          },
        ),
      )
      .filter((p): p is GeoapifyPlace => p !== null);
    cacheSet(cacheKey, results);
    return results;
  } catch {
    return [];
  }
}

export function isGeoapifyAvailable(): boolean {
  return isAvailable();
}
