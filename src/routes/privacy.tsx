import { Link, createFileRoute } from "@tanstack/react-router";

import { buildPageHead } from "@/domain/metadata";
import { publicBaseUrl } from "@/lib/base-url";
import { Header } from "@/components/expose/header";
import { useAuth } from "@/components/expose/auth-context";

export const Route = createFileRoute("/privacy")({
  head: () =>
    buildPageHead({
      title: "Privacy | ExposeMap",
      description: "How ExposeMap handles account, review and location data.",
      path: "/privacy",
      baseUrl: publicBaseUrl(),
    }),
  component: PrivacyPage,
});

function PrivacyPage() {
  const { clerk } = useAuth();
  return (
    <>
      <Header />
      <main className="document-page">
        <nav aria-label="Breadcrumb" className="text-xs text-muted-foreground">
          <Link to="/explore" className="hover:text-foreground">
            Explore
          </Link>
          <span className="mx-2">/</span>
          <span className="text-foreground">Privacy</span>
        </nav>
        <h1 className="mt-4 text-3xl font-semibold tracking-tight text-foreground">Privacy</h1>
        <p className="mt-4 text-base leading-7 text-muted-foreground">
          ExposeMap collects only the data needed to operate the service.
        </p>
        <section className="mt-10 space-y-3">
          <h2 className="text-xl font-semibold text-foreground">Account data</h2>
          <p className="text-sm leading-6 text-muted-foreground">
            {clerk
            ? "Sign-in is run by Clerk, which holds your email address and sign-in details under its own privacy policy. ExposeMap keeps your email and Clerk account id so your reviews and votes stay yours."
            : "Account identifiers and session tokens are stored securely. Passwords are hashed with scrypt and never stored in plaintext. Sessions can be revoked."}
        </p>
        </section>
        <section className="mt-8 space-y-3">
          <h2 className="text-xl font-semibold text-foreground">Reviews</h2>
          <p className="text-sm leading-6 text-muted-foreground">
            Published reviews are public. Draft reviews stay in your browser until submitted.
            Reviewer identity is never public; only a per-viewer own-review flag is derived.
          </p>
        </section>
        <section className="mt-8 space-y-3">
          <h2 className="text-xl font-semibold text-foreground">Location</h2>
          <p className="text-sm leading-6 text-muted-foreground">
            Map searches and viewport queries are processed server-side. Precise device location is
            only requested with your permission and is not persisted.
          </p>
        </section>
        <section className="mt-8 space-y-3">
          <h2 className="text-xl font-semibold text-foreground">Rate limits and abuse controls</h2>
          <p className="text-sm leading-6 text-muted-foreground">
            Authentication, review creation, voting, reporting and submissions are rate limited.
            Hashed-subject counters are used; no plaintext credentials are logged.
          </p>
        </section>
        <section className="mt-8 space-y-3">
          <h2 className="text-xl font-semibold text-foreground">Contact</h2>
          <p className="text-sm leading-6 text-muted-foreground">
            Questions about privacy can be directed through the project&apos;s issue tracker.
          </p>
        </section>
        <nav className="mt-10 flex flex-wrap gap-3 text-sm">
          <Link to="/about" className="text-primary hover:underline">
            About
          </Link>
          <Link to="/ranking" className="text-primary hover:underline">
            Ranking
          </Link>
          <Link to="/guidelines" className="text-primary hover:underline">
            Guidelines
          </Link>
        </nav>
      </main>
    </>
  );
}
