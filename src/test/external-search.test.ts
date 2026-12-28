import { describe, expect, it } from "vitest";

import {
  googleMapsSearchUrl,
  googleMapsDirectionsUrl,
  googleWebSearchUrl,
  googleMapsPlaceUrl,
  googleMapsCenterUrl,
} from "@/lib/external-search";

describe("external search URL builders", () => {
  it("encodes query parameters", () => {
    expect(googleMapsSearchUrl("ACT Bookshop London")).toBe(
      "https://www.google.com/maps/search/?api=1&query=ACT%20Bookshop%20London",
    );
  });

  it("returns base URL for empty query", () => {
    expect(googleMapsSearchUrl("   ")).toBe("https://www.google.com/maps");
  });

  it("builds directions URL", () => {
    expect(googleMapsDirectionsUrl("Bloomsbury")).toContain("destination=Bloomsbury");
  });

  it("builds web search URL", () => {
    expect(googleWebSearchUrl("ExposeMap")).toBe("https://www.google.com/search?q=ExposeMap");
  });

  it("combines name and address", () => {
    expect(googleMapsPlaceUrl("ACT", "Bloomsbury")).toContain("ACT%20Bloomsbury");
  });

  it("builds center URL", () => {
    expect(googleMapsCenterUrl(51.5, -0.1)).toBe("https://www.google.com/maps/@51.5,-0.1,15z");
  });
});
