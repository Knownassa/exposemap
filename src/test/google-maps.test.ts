import { describe, expect, it } from "vitest";

import { readGoogleMapsLink } from "@/backend/google-maps";
import { validateGoogleMapsShareUrl } from "@/lib/google-maps-share";

const PLACE =
  "https://www.google.com/maps/place/Daffodil+Polytechnic+Institute/@23.7500,90.3700,17z/data=!3m1!4b1!4m6!3m5!1s0x3755bf:0x1a2b!8m2!3d23.7541!4d90.3765!16s%2Fg%2F11abc";

describe("Google Maps links", () => {
  it("reads the name and the pin, keeping capital letters", () => {
    const link = validateGoogleMapsShareUrl(PLACE);
    expect(link.valid).toBe(true);
    expect(link.query).toBe("Daffodil Polytechnic Institute");
    expect(link.latitude).toBe(23.7541);
    expect(link.longitude).toBe(90.3765);
    expect(link.key).toBe("id:0x3755bf:0x1a2b");
  });

  it("keeps only the name from a q value that also holds an address", () => {
    const link = validateGoogleMapsShareUrl(
      "https://maps.google.com/maps?q=City+College,+12+Road,+Dhaka&ftid=0x1:0x2",
    );
    expect(link.query).toBe("City College");
    expect(link.latitude).toBeNull();
  });

  it("reads coordinate links", () => {
    const link = validateGoogleMapsShareUrl("https://www.google.com.bd/maps?q=23.75,90.39");
    expect(link.query).toBeNull();
    expect([link.latitude, link.longitude]).toEqual([23.75, 90.39]);
  });

  it.each([
    "http://www.google.com/maps/place/A",
    "https://www.google.com/search?q=A",
    "https://google.com.evil.example/maps/place/A",
    "https://evil.example/maps/place/A",
    "https://goo.gl/abc",
    "https://user@www.google.com/maps/place/A",
    "javascript:alert(1)",
  ])("refuses %s", (url) => {
    expect(validateGoogleMapsShareUrl(url).valid).toBe(false);
  });

  it("expands a short link by its redirect and keeps the pasted address", async () => {
    const seen: string[] = [];
    const fetcher = (async (url: string) => {
      seen.push(url);
      return new Response(null, { status: 302, headers: { location: PLACE } });
    }) as unknown as typeof fetch;
    const link = await readGoogleMapsLink("https://maps.app.goo.gl/AbC123", fetcher);
    expect(seen).toEqual(["https://maps.app.goo.gl/AbC123"]);
    expect(link.url).toBe("https://maps.app.goo.gl/AbC123");
    expect(link.query).toBe("Daffodil Polytechnic Institute");
  });

  it("never requests an address outside Google Maps", async () => {
    const seen: string[] = [];
    const fetcher = (async (url: string) => {
      seen.push(url);
      return new Response(null, { status: 302, headers: { location: "https://evil.example/x" } });
    }) as unknown as typeof fetch;
    const link = await readGoogleMapsLink("https://maps.app.goo.gl/AbC123", fetcher);
    expect(seen).toHaveLength(1);
    expect(link.query).toBeNull();
  });
});
