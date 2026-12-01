/**
 * Server-only geographic provider availability registry.
 *
 * This module reads environment configuration and reports which optional
 * discovery providers are available. It never makes external requests and
 * never exposes credentials. Missing keys simply mark a provider as
 * "not-configured", which is a normal state, not an error.
 *
 * See docs/integrations/PROVIDERS.md for licensing and terms notes.
 */

export type ProviderStatus = "available" | "not-configured" | "disabled";

export interface ProviderInfo {
  id: string;
  name: string;
  capabilities: string[];
  status: ProviderStatus;
  attribution?: string;
}

function statusFor(key: string | undefined, enabled: boolean): ProviderStatus {
  if (!enabled) return "disabled";
  if (!key || key.trim() === "") return "not-configured";
  return "available";
}

export function getProviderAvailability(): ProviderInfo[] {
  const geoapifyEnabled = process.env["GEOAPIFY_ENABLED"] === "true";
  const tavilyEnabled = process.env["TAVILY_ENABLED"] === "true";
  const braveEnabled = process.env["BRAVE_SEARCH_ENABLED"] === "true";
  const photonEnabled = process.env["PHOTON_ENABLED"] === "true";

  return [
    {
      id: "openstreetmap",
      name: "OpenStreetMap (imported)",
      capabilities: ["discovery", "categories"],
      status: "available",
      attribution: "© OpenStreetMap contributors (ODbL-1.0)",
    },
    {
      id: "openfreemap",
      name: "OpenFreeMap (basemap)",
      capabilities: ["basemap"],
      status: "available",
      attribution: "OpenFreeMap / OpenMapTiles",
    },
    {
      id: "geoapify",
      name: "Geoapify",
      capabilities: ["discovery", "autocomplete", "reverse-geocode", "place-details"],
      status: statusFor(process.env["GEOAPIFY_API_KEY"], geoapifyEnabled),
      attribution: "Geoapify",
    },
    {
      id: "tavily",
      name: "Tavily",
      capabilities: ["website", "organization-search"],
      status: statusFor(process.env["TAVILY_API_KEY"], tavilyEnabled),
      attribution: "Tavily",
    },
    {
      id: "brave-search",
      name: "Brave Search",
      capabilities: ["website", "organization-search"],
      status: statusFor(process.env["BRAVE_SEARCH_API_KEY"], braveEnabled),
      attribution: "Brave Search",
    },
    {
      id: "photon",
      name: "Photon",
      capabilities: ["discovery", "autocomplete", "reverse-geocode"],
      status: statusFor(process.env["PHOTON_BASE_URL"], photonEnabled),
      attribution: "Komoot Photon",
    },
    {
      id: "wikidata",
      name: "Wikidata",
      capabilities: ["organization-enrichment"],
      status: process.env["WIKIDATA_ENABLED"] === "false" ? "disabled" : "available",
      attribution: "Wikidata (CC0)",
    },
    {
      id: "google-maps",
      name: "Google Maps (external link)",
      capabilities: ["external-search"],
      status: "available",
      attribution: "Google Maps (keyless URL)",
    },
  ];
}