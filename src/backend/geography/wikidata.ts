/**
 * Wikidata adapter (server-only, keyless).
 *
 * Provides organization enrichment (description, website, official name) via
 * the free Wikidata SPARQL endpoint. No API key required. Results are cached
 * in-memory with a TTL to avoid excessive requests.
 */

const SPARQL_ENDPOINT = "https://query.wikidata.org/sparql";
const CACHE_TTL = 60 * 60 * 1000; // 1 hour
const REQUEST_TIMEOUT = 8000;

interface CacheEntry {
  value: WikidataOrg | null;
  expiresAt: number;
}

const cache = new Map<string, CacheEntry>();

export interface WikidataOrg {
  id: string;
  label: string;
  description: string | null;
  website: string | null;
  wikipediaUrl: string | null;
  wikidataUrl: string;
}

function normalizeKey(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]/g, "");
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
 * Search Wikidata for an organization by name and return the best match.
 * Returns null when no match is found or on failure (never throws).
 */
export async function searchWikidataOrg(name: string): Promise<WikidataOrg | null> {
  const key = normalizeKey(name);
  const cached = cache.get(key);
  if (cached && cached.expiresAt > Date.now()) return cached.value;

  try {
    const sparql = `
      SELECT ?item ?itemLabel ?itemDescription ?website ?wikipedia WHERE {
        ?item rdfs:label "${name.replace(/"/g, '\\"')}"@en .
        OPTIONAL { ?item wdt:P856 ?website . }
        OPTIONAL { ?item wdt:P1324 ?source . }
        SERVICE wikibase:label { bd:serviceParam wikibase:language "en" . }
        OPTIONAL {
          ?wikipedia schema:about ?item .
          ?wikipedia schema:isPartOf <https://en.wikipedia.org/> .
        }
      }
      LIMIT 1
    `.trim();

    const url = `${SPARQL_ENDPOINT}?query=${encodeURIComponent(sparql)}&format=json`;
    const res = await fetchWithTimeout(url, REQUEST_TIMEOUT);
    if (!res.ok) {
      cache.set(key, { value: null, expiresAt: Date.now() + CACHE_TTL });
      return null;
    }
    const data = (await res.json()) as {
      results?: { bindings?: Array<Record<string, { value: string }>> };
    };
    const bindings = data.results?.bindings ?? [];
    if (bindings.length === 0) {
      cache.set(key, { value: null, expiresAt: Date.now() + CACHE_TTL });
      return null;
    }
    const b = bindings[0]!;
    const id = (b["item"]?.value ?? "").split("/").pop() ?? "";
    const result: WikidataOrg = {
      id,
      label: b["itemLabel"]?.value ?? name,
      description: b["itemDescription"]?.value ?? null,
      website: b["website"]?.value ?? null,
      wikipediaUrl: b["wikipedia"]?.value ?? null,
      wikidataUrl: `https://www.wikidata.org/wiki/${id}`,
    };
    cache.set(key, { value: result, expiresAt: Date.now() + CACHE_TTL });
    return result;
  } catch {
    cache.set(key, { value: null, expiresAt: Date.now() + CACHE_TTL });
    return null;
  }
}

/**
 * Clear the in-memory cache (useful for tests).
 */
export function clearWikidataCache(): void {
  cache.clear();
}
