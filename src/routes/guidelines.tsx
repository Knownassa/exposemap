import { Link, createFileRoute } from "@tanstack/react-router";

import { buildPageHead } from "@/domain/metadata";
import { publicBaseUrl } from "@/lib/base-url";
import { Header } from "@/components/expose/header";

export const Route = createFileRoute("/guidelines")({
  head: () =>
    buildPageHead({
      title: "Community guidelines | ExposeMap",
      description: "Guidelines for writing honest, useful reviews and participating in ExposeMap.",
      path: "/guidelines",
      baseUrl: publicBaseUrl(),
    }),
  component: GuidelinesPage,
});

function GuidelinesPage() {
  return (
    <>
      <Header />
      <main className="document-page">
        <nav aria-label="Breadcrumb" className="text-xs text-muted-foreground">
          <Link to="/explore" className="hover:text-foreground">
            Explore
          </Link>
          <span className="mx-2">/</span>
          <span className="text-foreground">Guidelines</span>
        </nav>
        <h1 className="mt-4 text-3xl font-semibold tracking-tight text-foreground">
          Community guidelines
        </h1>
        <p className="mt-4 text-base leading-7 text-muted-foreground">
          Reviews should help others make informed decisions based on real experiences.
        </p>
        <section className="mt-10 space-y-3">
          <h2 className="text-xl font-semibold text-foreground">Write honest reviews</h2>
          <ul className="space-y-2 text-sm leading-6 text-muted-foreground">
            <li>Only write about places you have personally experienced.</li>
            <li>Describe specific facts and observations, not hearsay.</li>
            <li>Avoid discriminatory language or personal attacks.</li>
            <li>Disclose relevant relationships, such as employment, when they exist.</li>
          </ul>
        </section>
        <section className="mt-8 space-y-3">
          <h2 className="text-xl font-semibold text-foreground">Voting and reports</h2>
          <ul className="space-y-2 text-sm leading-6 text-muted-foreground">
            <li>Upvote or downvote based on usefulness, not agreement with the reviewer.</li>
            <li>Report reviews that violate these guidelines or contain false claims.</li>
            <li>Moderators review reports and may remove content that violates policies.</li>
          </ul>
        </section>
        <section className="mt-8 space-y-3">
          <h2 className="text-xl font-semibold text-foreground">Privacy and safety</h2>
          <p className="text-sm leading-6 text-muted-foreground">
            Do not include personal information about others in your reviews. ExposeMap does not
            collect precise user location data beyond what is necessary for map functionality.
            Reviews are published anonymously; account identity is never public.
          </p>
        </section>
        <section className="mt-8 space-y-3">
          <h2 className="text-xl font-semibold text-foreground">Moderation</h2>
          <p className="text-sm leading-6 text-muted-foreground">
            Reviews containing emails, URLs, phone-like contact details, high-risk allegations or
            spam repetition are held for moderator review before publication.
          </p>
        </section>
        <nav className="mt-10 flex flex-wrap gap-3 text-sm">
          <Link to="/about" className="text-primary hover:underline">
            About
          </Link>
          <Link to="/ranking" className="text-primary hover:underline">
            Ranking
          </Link>
          <Link to="/privacy" className="text-primary hover:underline">
            Privacy
          </Link>
        </nav>
      </main>
    </>
  );
}
