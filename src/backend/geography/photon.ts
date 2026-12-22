/**
 * Photon adapter (server-only, keyless).
 *
 * Photon is a free, open-source geocoding service from Komoot based on
 * OpenStreetMap data. No API key required. Results are cached in-memory
 * with a TTL to avoid excessive requests.
 *
 * https://photon.komoot.io/
 */

const PHOTON_BASE = process.env["PHOTON_BASE_URL"] ?? "https://photon.komoot.io";
const CACHE_TTL = 5 * 60 * 1000; // 5 minutes
const REQUEST_TIMEOUT = 8000;

interface CacheEntry {
  value: PhotonResult[];
  expiresAt: number;
}

const cache = new Map<string, CacheEntry>();

export interface PhotonResult {
  id: string;
  name: string;
  city: string | null;
  country: string | null;
  latitude: number;
  longitude: number;
  osmId: number | null;
  osmType: string | null;
}

function normalizeKey(q: string): string {
  return q.toLowerCase().trim();
}

async function fetchWithTimeout(url: string, ms: number): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  try {
    return await fetch(url, { signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Search Photon for places matching a query.
 * Returns an empty array on failure (never throws).
 */
export async function photonSearch(
  query: string,
  opts: {
    limit?: number;
    bbox?: { west: number; south: number; east: number; north: number };
  } = {},
): Promise<PhotonResult[]> {
  if (!query.trim()) return [];
  const cacheKey = `${normalizeKey(query)}:${JSON.stringify(opts)}`;
  const cached = cache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) return cached.value;

  try {
    const params = new URLSearchParams();
    params.set("q", query);
    params.set("limit", String(opts.limit ?? 15));
    if (opts.bbox) {
      params.set(
        "bbox",
        `${opts.bbox.west},${opts.bbox.south},${opts.bbox.east},${opts.bbox.north}`,
      );
    }
    const url = `${PHOTON_BASE}/api/?${params.toString()}`;
    const res = await fetchWithTimeout(url, REQUEST_TIMEOUT);
    if (!res.ok) {
      cache.set(cacheKey, { value: [], expiresAt: Date.now() + CACHE_TTL });
      return [];
    }
    const data = (await res.json()) as {
      features?: Array<{
        properties?: Record<string, unknown>;
        geometry?: { coordinates?: [number, number] };
      }>;
    };
    const results: PhotonResult[] = (data.features ?? []).map((f, i) => {
      const props = f.properties ?? {};
      const coords = f.geometry?.coordinates ?? [0, 0];
      return {
        id: String(props["osm_id"] ?? i),
        name: String(props["name"] ?? props["street"] ?? "Unknown"),
        city: props["city"] ? String(props["city"]) : null,
        country: props["country"] ? String(props["country"]) : null,
        latitude: coords[1],
        longitude: coords[0],
        osmId: props["osm_id"] ? Number(props["osm_id"]) : null,
        osmType: props["osm_type"] ? String(props["osm_type"]) : null,
      };
    });
    cache.set(cacheKey, { value: results, expiresAt: Date.now() + CACHE_TTL });
    return results;
  } catch {
    cache.set(cacheKey, { value: [], expiresAt: Date.now() + CACHE_TTL });
    return [];
  }
}

/**
 * Clear the in-memory cache (useful for tests).
 */
export function clearPhotonCache(): void {
  cache.clear();
}
