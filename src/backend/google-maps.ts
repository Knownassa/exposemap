import { validateGoogleMapsShareUrl, type ParsedGoogleMapsLink } from "@/lib/google-maps-share";

const MAX_HOPS = 4;

/**
 * Follow a short link to the long one. Only the redirect's address is read,
 * never the page, and every address is checked before it is requested.
 */
export async function readGoogleMapsLink(
  input: string,
  fetcher: typeof fetch = fetch,
): Promise<ParsedGoogleMapsLink> {
  const first = validateGoogleMapsShareUrl(input);
  let current = first;
  for (let hop = 0; hop < MAX_HOPS && current.valid && current.type === "short"; hop += 1) {
    let location: string | null = null;
    try {
      const response = await fetcher(current.url, {
        method: "GET",
        redirect: "manual",
        signal: AbortSignal.timeout(5000),
      });
      await response.body?.cancel();
      location = response.headers.get("location");
    } catch {
      break;
    }
    if (!location) break;
    let next: URL;
    try {
      next = new URL(location, current.url);
      // Some regions answer with a cookie page that carries the real address.
      const onward = next.searchParams.get("continue");
      if (next.hostname === "consent.google.com" && onward) next = new URL(onward);
    } catch {
      break;
    }
    const parsed = validateGoogleMapsShareUrl(next.toString());
    if (!parsed.valid) break;
    current = parsed;
  }
  // Keep the link the person pasted: it is the short, stable one to show.
  return { ...current, url: first.url };
}
