/** Server-only configuration. Never import this module from browser code. */
function env(name: string): string | undefined {
  return process.env[name];
}

export const serverEnv = {
  databaseUrl: env("DATABASE_URL") ?? "postgres://exposemap:exposemap@127.0.0.1:55432/exposemap",
  publicBaseUrl: env("PUBLIC_BASE_URL") ?? "http://localhost:8080",
  privacySalt: env("PRIVACY_SALT") ?? "exposemap-local-development-salt",
  cookieSecure: env("SESSION_COOKIE_SECURE") === "true",
  sessionDays: 30,
  featured: {
    minUpvotes: Number(env("FEATURED_MIN_UPVOTES") ?? 101),
    minRatio: Number(env("FEATURED_MIN_RATIO") ?? 0.8),
    requireModerationApproval: true,
  },
} as const;
