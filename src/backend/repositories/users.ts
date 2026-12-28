import { createHash, randomBytes } from "node:crypto";

import { hashPassword, verifyPassword } from "../password";
import { query, withTransaction } from "../db";
import type { Viewer } from "@/domain/types";

interface UserRow {
  id: string;
  email: string;
  role: Viewer["role"];
  display_name: string | null;
  password_hash?: string | null;
  neon_auth_user_id?: string | null;
}

function mapViewer(row: UserRow): Viewer {
  return {
    id: row.id,
    email: row.email,
    role: row.role,
    displayName: row.display_name,
  };
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function hashSessionToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export async function createUser(email: string, password: string): Promise<Viewer> {
  const normalized = normalizeEmail(email);
  const passwordHash = await hashPassword(password);
  const result = await query<UserRow>(
    `insert into users (email, password_hash)
     values ($1, $2)
     returning id, email, role, display_name`,
    [normalized, passwordHash],
  );
  return mapViewer(result.rows[0]!);
}

export async function findManagedViewer(subject: string): Promise<Viewer | null> {
  const result = await query<UserRow>(
    "select id, email, role, display_name from users where neon_auth_user_id = $1",
    [subject],
  );
  return result.rows[0] ? mapViewer(result.rows[0]) : null;
}

export async function syncManagedViewer(user: { id: string; email: string }): Promise<Viewer> {
  const result = await query<UserRow>(
    `insert into users (email, neon_auth_user_id)
     values ($1, $2)
     on conflict (neon_auth_user_id) do update set email = excluded.email
     returning id, email, role, display_name`,
    [normalizeEmail(user.email), user.id],
  );
  return mapViewer(result.rows[0]!);
}

export async function findClerkViewer(clerkUserId: string): Promise<Viewer | null> {
  const result = await query<UserRow>(
    "select id, email, role, display_name from users where clerk_user_id = $1",
    [clerkUserId],
  );
  return result.rows[0] ? mapViewer(result.rows[0]) : null;
}

/**
 * Link a Clerk user (email already verified by Clerk) to an account.
 *
 * Older sign-ups never proved they owned their email, so linking removes the
 * old password and ends the old sessions. Whoever owns the inbox owns the account.
 */
export async function syncClerkViewer(user: { id: string; email: string }): Promise<Viewer> {
  const email = normalizeEmail(user.email);
  return withTransaction(async (client) => {
    const existing = await client.query<{ id: string }>(
      "select id from users where lower(email) = $1 for update",
      [email],
    );
    const id = existing.rows[0]?.id;
    if (id) {
      await client.query(
        `update users set clerk_user_id = $2, password_hash = null, neon_auth_user_id = null
          where id = $1`,
        [id, user.id],
      );
      await client.query("delete from sessions where user_id = $1", [id]);
      await client.query(
        `insert into audit_log (actor_user_id, action, target_type, target_id)
         values ($1, 'auth.clerk-link', 'user', $2)`,
        [id, id],
      );
    } else {
      await client.query(
        "insert into users (email, clerk_user_id) values ($1, $2) on conflict do nothing",
        [email, user.id],
      );
    }
    const result = await client.query<UserRow>(
      "select id, email, role, display_name from users where clerk_user_id = $1",
      [user.id],
    );
    return mapViewer(result.rows[0]!);
  });
}

export async function getClerkUserId(userId: string): Promise<string | null> {
  const result = await query<{ clerk_user_id: string | null }>(
    "select clerk_user_id from users where id = $1",
    [userId],
  );
  return result.rows[0]?.clerk_user_id ?? null;
}

export async function authenticateUser(email: string, password: string): Promise<Viewer | null> {
  const result = await query<UserRow>(
    `select id, email, role, display_name, password_hash
       from users where lower(email) = $1 limit 1`,
    [normalizeEmail(email)],
  );
  const row = result.rows[0];
  if (!row?.password_hash) return null;
  if (!(await verifyPassword(password, row.password_hash))) return null;
  return mapViewer(row);
}

export async function getViewerById(id: string): Promise<Viewer | null> {
  const result = await query<UserRow>(
    "select id, email, role, display_name from users where id = $1",
    [id],
  );
  return result.rows[0] ? mapViewer(result.rows[0]) : null;
}

export interface CreatedSession {
  token: string;
  expiresAt: Date;
}

export async function createSessionRecord(userId: string, days = 30): Promise<CreatedSession> {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + days * 24 * 60 * 60 * 1000);
  await query(
    `insert into sessions (user_id, token_hash, expires_at)
     values ($1, $2, $3)`,
    [userId, hashSessionToken(token), expiresAt],
  );
  return { token, expiresAt };
}

export async function resolveSessionToken(token: string): Promise<Viewer | null> {
  const result = await query<UserRow & { session_id: string; last_seen_at: string }>(
    `select u.id, u.email, u.role, u.display_name,
            s.id as session_id, s.last_seen_at
       from sessions s
       join users u on u.id = s.user_id
      where s.token_hash = $1 and s.expires_at > now()
      limit 1`,
    [hashSessionToken(token)],
  );
  const row = result.rows[0];
  if (!row) return null;
  const lastSeen = new Date(row.last_seen_at).getTime();
  if (Date.now() - lastSeen > 60 * 60 * 1000) {
    await query("update sessions set last_seen_at = now() where id = $1", [row.session_id]);
  }
  return mapViewer(row);
}

export async function revokeSessionToken(token: string): Promise<void> {
  await query("delete from sessions where token_hash = $1", [hashSessionToken(token)]);
}

export async function revokeAllSessions(userId: string): Promise<void> {
  await query("delete from sessions where user_id = $1", [userId]);
}

/** Deleting the user cascades to sessions, reviews and votes. */
export async function deleteUser(userId: string): Promise<void> {
  await withTransaction(async (client) => {
    const result = await client.query("delete from users where id = $1", [userId]);
    if (result.rowCount) {
      await client.query(
        `insert into audit_log (action, target_type, target_id)
         values ('account.delete', 'user', $1)`,
        [userId],
      );
    }
  });
}

export async function countUsers(): Promise<number> {
  const result = await query<{ count: string }>("select count(*) as count from users");
  return Number(result.rows[0]!.count);
}

export async function recordAudit(input: {
  actorUserId: string | null;
  action: string;
  targetType?: string;
  targetId?: string;
  metadata?: Record<string, unknown>;
}): Promise<void> {
  await query(
    `insert into audit_log (actor_user_id, action, target_type, target_id, metadata)
     values ($1, $2, $3, $4, $5::jsonb)`,
    [
      input.actorUserId,
      input.action,
      input.targetType ?? null,
      input.targetId ?? null,
      JSON.stringify(input.metadata ?? {}),
    ],
  );
}

export async function deleteExpiredSessions(): Promise<number> {
  const result = await query("delete from sessions where expires_at <= now()");
  return result.rowCount ?? 0;
}

export { withTransaction };
