import { deleteCookie, getCookie, getRequest, setCookie } from "@tanstack/react-start/server";

import { serverEnv } from "./env";
import { clerkEnabled } from "@/lib/clerk-enabled";
import {
  createSessionRecord,
  findManagedViewer,
  resolveSessionToken,
  revokeSessionToken,
  type CreatedSession,
} from "./repositories/users";
import type { Viewer } from "@/domain/types";

/**
 * The session cookie name lives in a function rather than a module-level
 * constant. TanStack Start can evaluate this module from parallel server
 * function imports during a cold start; keeping every binding lazy avoids a
 * temporal-dead-zone read on the shared module instance.
 */
function sessionCookieName(): string {
  return "exposemap_session";
}

function cookieOptions() {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: serverEnv.cookieSecure,
    path: "/",
  };
}

export class AuthRequiredError extends Error {
  constructor(message = "Sign in to continue.") {
    super(message);
    this.name = "AuthRequiredError";
  }
}

export class ForbiddenError extends Error {
  constructor(message = "You do not have permission to do that.") {
    super(message);
    this.name = "ForbiddenError";
  }
}

export async function startUserSession(userId: string): Promise<CreatedSession> {
  const session = await createSessionRecord(userId, serverEnv.sessionDays);
  setCookie(sessionCookieName(), session.token, {
    ...cookieOptions(),
    maxAge: serverEnv.sessionDays * 24 * 60 * 60,
    expires: session.expiresAt,
  });
  return session;
}

export async function endCurrentSession(): Promise<void> {
  const name = sessionCookieName();
  const token = getCookie(name);
  if (token) await revokeSessionToken(token);
  deleteCookie(name, cookieOptions());
}

/** Managed (Neon) auth is optional and loaded lazily to keep cold starts cheap. */
export async function getManagedSessionAuth() {
  const { extractNeonAuthCookies } = await import("@neon/auth/server");
  if (!extractNeonAuthCookies(getRequest().headers)) return null;
  const { getManagedAuth } = await import("./neon-auth");
  return getManagedAuth();
}

export async function getCurrentViewer(): Promise<Viewer | null> {
  // With Clerk on, older ExposeMap and Neon sessions no longer count.
  if (clerkEnabled()) {
    const { getClerkViewer } = await import("./clerk");
    return getClerkViewer();
  }
  const token = getCookie(sessionCookieName());
  if (token) return resolveSessionToken(token);
  const session = await (await getManagedSessionAuth())?.getSession();
  return session?.data?.user ? findManagedViewer(session.data.user.id) : null;
}

export async function requireViewer(): Promise<Viewer> {
  const viewer = await getCurrentViewer();
  if (!viewer) throw new AuthRequiredError();
  return viewer;
}

export async function requireModerator(): Promise<Viewer> {
  const viewer = await requireViewer();
  if (viewer.role !== "moderator" && viewer.role !== "admin") {
    throw new ForbiddenError("Moderator access is required.");
  }
  return viewer;
}
