import { createAuthServer, extractNeonAuthCookies } from "@neon/auth/server";
import { getRequest, setCookie } from "@tanstack/react-start/server";

export function getManagedAuth() {
  const baseUrl = process.env["NEON_AUTH_BASE_URL"];
  const cookieSecret = process.env["NEON_AUTH_COOKIE_SECRET"];
  if (!baseUrl || !cookieSecret) return null;

  return createAuthServer({
    baseUrl,
    cookieSecret,
    sameSite: "lax",
    context: () => {
      const request = getRequest();
      return {
        getCookies: () => extractNeonAuthCookies(request.headers),
        setCookie,
        getHeader: (name) => request.headers.get(name),
        getOrigin: () => new URL(request.url).origin,
        getFramework: () => "tanstack-start",
      };
    },
  });
}
