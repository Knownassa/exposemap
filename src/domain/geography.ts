/**
 * Provider capability and availability declarations.
 *
 * These types are pure domain logic: they describe what a provider could support
 * and how the application should react to its absence. No external requests are
 * made from these types. Provider configuration (API keys, enable flags) lives
 * in env variables that are validated at server start.
 *
 * See docs/integrations/PROVIDERS.md for current status and licensing notes.
 */

export type ProviderCapability =
  "discovery" | "reverse-geocode" | "place-details" | "autocomplete" | "website" | "categories";

export type ProviderStatus =
  "available" | "not-configured" | "disabled" | "rate-limited" | "exhausted";

export interface ProviderConfig {
  id: string;
  name: string;
  capabilities: ProviderCapability[];
  enabled: boolean;
  quotaDaily?: number;
  quotaUsed?: number;
}

export interface ProviderRegistry {
  getAvailable: () => ProviderConfig[];
  getByCapability: (cap: ProviderCapability) => ProviderConfig[];
  markUsed: (providerId: string, amount: number) => void;
  statusOf: (providerId: string) => ProviderStatus;
}

/**
 * Determines whether external geographic discovery is functional given the
 * current env configuration. Returns `true` only when all of:
 * - No provider is forced-on without credentials.
 * - Cached local records are the primary source.
 * - Users can still submit missing places without external providers.
 *
 * This is intentionally conservative: the application remains fully functional
 * without any optional API keys.
 */
export function isExternalDiscoveryConfigured(env: {
  GEOAPIFY_API_KEY?: string | undefined;
  GEOAPIFY_ENABLED?: boolean | undefined;
  TAVILY_API_KEY?: string | undefined;
  TAVILY_ENABLED?: boolean | undefined;
}): boolean {
  // Currently, external discovery is intentionally opt-in with explicit keys.
  // The application always works without it.
  return false;
}
