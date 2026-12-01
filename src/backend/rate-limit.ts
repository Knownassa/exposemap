import { createHash } from "node:crypto";
import { getRequestIP } from "@tanstack/react-start/server";

import { query } from "./db";
import { serverEnv } from "./env";

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

function subjectHash(subject: string): string {
  return createHash("sha256").update(`${serverEnv.privacySalt}:${subject}`).digest("hex");
}

export async function consumeRateLimit(input: {
  scope: string;
  subject: string;
  limit: number;
  windowSeconds: number;
}): Promise<RateLimitResult> {
  const nowSeconds = Math.floor(Date.now() / 1000);
  const windowStart = new Date(
    Math.floor(nowSeconds / input.windowSeconds) * input.windowSeconds * 1000,
  );
  const result = await query<{ count: number }>(
    `insert into rate_limits (scope, subject_hash, window_start, count)
     values ($1, $2, $3, 1)
     on conflict (scope, subject_hash, window_start)
     do update set count = rate_limits.count + 1
     returning count`,
    [input.scope, subjectHash(input.subject), windowStart],
  );
  const count = result.rows[0]!.count;
  const retryAfterSeconds =
    input.windowSeconds - (nowSeconds - Math.floor(windowStart.getTime() / 1000));
  return {
    allowed: count <= input.limit,
    remaining: Math.max(0, input.limit - count),
    retryAfterSeconds: Math.max(1, retryAfterSeconds),
  };
}

export function requestSubject(): string {
  try {
    return getRequestIP() ?? "unknown-client";
  } catch {
    return "unknown-client";
  }
}

export function combineSubjects(...subjects: Array<string | null | undefined>): string {
  return subjects.filter(Boolean).join("|");
}
