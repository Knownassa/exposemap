#!/usr/bin/env bun
/** Local PostgreSQL/PostGIS container control using Podman. */
import { execFileSync } from "node:child_process";

const CONTAINER = process.env.EXPOSEMAP_DB_CONTAINER ?? "exposemap-db";
const VOLUME = process.env.EXPOSEMAP_DB_VOLUME ?? "exposemap-pgdata";
const PORT = process.env.EXPOSEMAP_DB_PORT ?? "55432";
const IMAGE = process.env.EXPOSEMAP_DB_IMAGE ?? "docker.io/postgis/postgis:17-3.5-alpine";
const USER = process.env.EXPOSEMAP_DB_USER ?? "exposemap";
const PASSWORD = process.env.EXPOSEMAP_DB_PASSWORD ?? "exposemap";
const DATABASE = process.env.EXPOSEMAP_DB_NAME ?? "exposemap";
const TEST_DATABASE = process.env.EXPOSEMAP_TEST_DB_NAME ?? "exposemap_test";

function run(command: string, args: string[], options: { quiet?: boolean } = {}) {
  return execFileSync(command, args, {
    encoding: "utf8",
    stdio: options.quiet ? "pipe" : "inherit",
  });
}

function exists(): boolean {
  try {
    run("podman", ["container", "exists", CONTAINER], { quiet: true });
    return true;
  } catch {
    return false;
  }
}

function running(): boolean {
  try {
    return (
      run("podman", ["inspect", "-f", "{{.State.Running}}", CONTAINER], { quiet: true }).trim() ===
      "true"
    );
  } catch {
    return false;
  }
}

function waitForDatabase() {
  for (let attempt = 0; attempt < 60; attempt += 1) {
    try {
      run("podman", ["exec", CONTAINER, "pg_isready", "-U", USER, "-d", DATABASE], {
        quiet: true,
      });
      // The image runs a temporary init server before restarting; a real query
      // avoids connecting to that short-lived instance.
      const check = run(
        "podman",
        ["exec", CONTAINER, "psql", "-U", USER, "-d", DATABASE, "-tAc", "select 1"],
        { quiet: true },
      );
      if (check.trim() === "1") return;
    } catch {
      // Retry.
    }
    execFileSync("sleep", ["1"]);
  }
  throw new Error("PostgreSQL did not become ready within 60 seconds.");
}

function ensureTestDatabase() {
  const query = `select 1 from pg_database where datname = '${TEST_DATABASE}'`;
  const output = run(
    "podman",
    ["exec", CONTAINER, "psql", "-U", USER, "-d", "postgres", "-tAc", query],
    { quiet: true },
  );
  if (!output.trim()) {
    run("podman", ["exec", CONTAINER, "createdb", "-U", USER, TEST_DATABASE]);
    console.log(`Created test database ${TEST_DATABASE}.`);
  }
}

function up() {
  if (!exists()) {
    run("podman", [
      "run",
      "-d",
      "--name",
      CONTAINER,
      "-e",
      `POSTGRES_USER=${USER}`,
      "-e",
      `POSTGRES_PASSWORD=${PASSWORD}`,
      "-e",
      `POSTGRES_DB=${DATABASE}`,
      "-p",
      `127.0.0.1:${PORT}:5432`,
      "-v",
      `${VOLUME}:/var/lib/postgresql/data`,
      IMAGE,
    ]);
  } else if (!running()) {
    run("podman", ["start", CONTAINER]);
  }
  waitForDatabase();
  waitForHostPort();
  ensureTestDatabase();
  console.log(`PostgreSQL/PostGIS ready at 127.0.0.1:${PORT} (${DATABASE}, ${TEST_DATABASE}).`);
}

/**
 * The PostGIS image briefly runs a temporary init server on the same port.
 * The container-side check can succeed against it, so also require a real
 * host connection to the final server before reporting readiness.
 */
function waitForHostPort() {
  const connection = `postgres://${USER}:${PASSWORD}@127.0.0.1:${PORT}/${DATABASE}`;
  for (let attempt = 0; attempt < 60; attempt += 1) {
    try {
      const output = execFileSync("psql", [connection, "-tAc", "select 1"], {
        encoding: "utf8",
        stdio: "pipe",
      });
      if (output.trim() === "1") return;
    } catch {
      // Retry while the temporary init server restarts.
    }
    execFileSync("sleep", ["1"]);
  }
  throw new Error("PostgreSQL did not accept a host connection within 60 seconds.");
}

function down() {
  if (exists() && running()) run("podman", ["stop", CONTAINER]);
  console.log("Database container stopped (data volume preserved).");
}

function reset() {
  if (exists()) run("podman", ["rm", "-f", CONTAINER]);
  try {
    run("podman", ["volume", "rm", "-f", VOLUME], { quiet: true });
  } catch {
    // Volume may not exist yet.
  }
  up();
}

function status() {
  if (!exists()) {
    console.log("Database container does not exist. Run: bun run db:up");
    return;
  }
  const state = run("podman", ["inspect", "-f", "{{.State.Status}}", CONTAINER], {
    quiet: true,
  }).trim();
  let ready = "not ready";
  if (state === "running") {
    try {
      run("podman", ["exec", CONTAINER, "pg_isready", "-U", USER, "-d", DATABASE], {
        quiet: true,
      });
      ready = "accepting connections";
    } catch {
      // Not ready yet.
    }
  }
  console.log(`Container ${CONTAINER}: ${state} (${ready}).`);
}

const command = process.argv[2] ?? "up";
switch (command) {
  case "up":
    up();
    break;
  case "down":
    down();
    break;
  case "reset":
    reset();
    break;
  case "status":
    status();
    break;
  default:
    console.error(`Unknown command: ${command}. Use up, down, reset or status.`);
    process.exitCode = 1;
}
