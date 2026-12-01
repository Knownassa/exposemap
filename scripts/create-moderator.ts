#!/usr/bin/env bun
/** Create or promote a local moderator. Reads credentials from the environment. */
import { Pool } from "pg";
import { hashPassword } from "../src/backend/password";

const databaseUrl =
  process.env.DATABASE_URL ?? "postgres://exposemap:exposemap@127.0.0.1:55432/exposemap";
const email = process.env.MODERATOR_EMAIL?.trim().toLowerCase();
const password = process.env.MODERATOR_PASSWORD;

if (!email || !password) {
  console.error(
    "Set MODERATOR_EMAIL and MODERATOR_PASSWORD (10+ characters). Example:\n" +
      "  MODERATOR_EMAIL=mod@example.test MODERATOR_PASSWORD='local-only-password' bun run moderator:create",
  );
  process.exit(1);
}

const pool = new Pool({ connectionString: databaseUrl, max: 1 });
const client = await pool.connect();
try {
  const hash = await hashPassword(password);
  const result = await client.query<{ id: string; role: string }>(
    `insert into users (email, password_hash, role, display_name)
     values ($1, $2, 'moderator', 'Local moderator')
     on conflict (lower(email)) do update
       set password_hash = excluded.password_hash, role = 'moderator'
     returning id, role`,
    [email, hash],
  );
  console.log(`Moderator ready: ${email} (${result.rows[0]!.role}).`);
} finally {
  client.release();
  await pool.end();
}
