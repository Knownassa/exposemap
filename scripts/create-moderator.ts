#!/usr/bin/env bun
/** Promote a managed member or create a first-party moderator. */
import { Pool } from "pg";
import { hashPassword } from "../src/backend/password";

const databaseUrl =
  process.env.DATABASE_URL ?? "postgres://exposemap:exposemap@127.0.0.1:55432/exposemap";
const email = process.env.MODERATOR_EMAIL?.trim().toLowerCase();
const password = process.env.MODERATOR_PASSWORD;

if (!email) {
  console.error("Set MODERATOR_EMAIL to the ExposeMap account's email.");
  process.exit(1);
}

const pool = new Pool({ connectionString: databaseUrl, max: 1 });
const client = await pool.connect();
try {
  const managed = await client.query<{ role: string }>(
    `update users set role = case when role = 'member' then 'moderator' else role end
      where lower(email) = $1 and (neon_auth_user_id is not null or clerk_user_id is not null)
      returning role`,
    [email],
  );
  if (managed.rows[0]) {
    console.log(`Moderator ready: ${email} (${managed.rows[0].role}).`);
  } else if (!password) {
    console.error("For a first-party account, set MODERATOR_PASSWORD (10+ characters).");
    process.exitCode = 1;
  } else {
    const hash = await hashPassword(password);
    const result = await client.query<{ id: string; role: string }>(
      `insert into users (email, password_hash, role, display_name)
     values ($1, $2, 'moderator', 'Local moderator')
     on conflict (lower(email)) do update
        set password_hash = case when users.neon_auth_user_id is null and users.clerk_user_id is null
                                 then excluded.password_hash else users.password_hash end,
            role = case when users.role = 'admin' then 'admin' else 'moderator' end
     returning id, role`,
      [email, hash],
    );
    console.log(`Moderator ready: ${email} (${result.rows[0]!.role}).`);
  }
} finally {
  client.release();
  await pool.end();
}
