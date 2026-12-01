import { deleteCookie, getCookie, getRequest, setCookie } from "@tanstack/react-start/server";
import { extractNeonAuthCookies } from "@neon/auth/server";

import { serverEnv } from "./env";
import { getManagedAuth } from "./neon-auth";
import {
  createSessionRecord,
  findManagedViewer,
  resolveSessionToken,
  revokeSessionToken,
  type CreatedSession,
} from "./repositories/users";
import type { Viewer } from "@/domain/types";

export const SESSION_COOKIE = "exposemap_session";

const COOKIE_OPTIONS = {
  httpOnly: true,
  sameSite: "lax" as const,
  secure: serverEnv.cookieSecure,
  path: "/",
};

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
  setCookie(SESSION_COOKIE, session.token, {
    ...COOKIE_OPTIONS,
    maxAge: serverEnv.sessionDays * 24 * 60 * 60,
    expires: session.expiresAt,
  });
  return session;
}

export async function endCurrentSession(): Promise<void> {
  const token = getCookie(SESSION_COOKIE);
  if (token) await revokeSessionToken(token);
  deleteCookie(SESSION_COOKIE, COOKIE_OPTIONS);
}

export function getManagedSessionAuth() {
  if (!extractNeonAuthCookies(getRequest().headers)) return null;
  return getManagedAuth();
}

export async function getCurrentViewer(): Promise<Viewer | null> {
  const token = getCookie(SESSION_COOKIE);
  if (token) return resolveSessionToken(token);
  const session = await getManagedSessionAuth()?.getSession();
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
