import { attachDatabasePool } from "@vercel/functions";
import { Pool, type PoolClient, type QueryResult, type QueryResultRow } from "pg";

import { serverEnv } from "./env";

const globalForDatabase = globalThis as typeof globalThis & {
  __exposemapPool?: Pool;
};

export function getPool(): Pool {
  if (!globalForDatabase.__exposemapPool) {
    const onVercel = process.env["VERCEL"] === "1";
    const pool = new Pool({
      connectionString: serverEnv.databaseUrl,
      max: 10,
      idleTimeoutMillis: onVercel ? 5_000 : 30_000,
      connectionTimeoutMillis: 5_000,
    });
    if (onVercel) attachDatabasePool(pool);
    // Idle clients can be terminated by a restart or network change. Log the
    // event so the process keeps serving instead of crashing on an EventEmitter.
    pool.on("error", (error) => {
      console.error("PostgreSQL pool error:", error.message);
    });
    globalForDatabase.__exposemapPool = pool;
  }
  return globalForDatabase.__exposemapPool;
}

export function query<T extends QueryResultRow = QueryResultRow>(
  text: string,
  values: unknown[] = [],
): Promise<QueryResult<T>> {
  return getPool().query<T>(text, values);
}

export async function withTransaction<T>(callback: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await getPool().connect();
  try {
    await client.query("begin");
    const result = await callback(client);
    await client.query("commit");
    return result;
  } catch (error) {
    await client.query("rollback");
    throw error;
  } finally {
    client.release();
  }
}

export async function databaseReady(): Promise<boolean> {
  try {
    await query("select 1");
    return true;
  } catch {
    return false;
  }
}
