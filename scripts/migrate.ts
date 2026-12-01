#!/usr/bin/env bun
import { runMigrations } from "./lib/migrate";

const databaseUrl = process.argv.includes("--test")
  ? (process.env.TEST_DATABASE_URL ??
    "postgres://exposemap:exposemap@127.0.0.1:55432/exposemap_test")
  : (process.env.DATABASE_URL ?? "postgres://exposemap:exposemap@127.0.0.1:55432/exposemap");

await runMigrations(databaseUrl);
