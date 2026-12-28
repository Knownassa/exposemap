import { Link, createFileRoute } from "@tanstack/react-router";

import { buildPageHead } from "@/domain/metadata";
import { publicBaseUrl } from "@/lib/base-url";
import { Header } from "@/components/expose/header";

export const Route = createFileRoute("/ranking")({
  head: () =>
    buildPageHead({
      title: "Ranking and reputation | ExposeMap",
      description:
        "How ExposeMap summarizes place reputation from published reviews, including insufficient-data and escalation rules.",
      path: "/ranking",
      baseUrl: publicBaseUrl(),
    }),
  component: RankingPage,
});

function RankingPage() {
  return (
    <>
      <Header />
      <main className="document-page">
        <nav aria-label="Breadcrumb" className="text-xs text-muted-foreground">
          <Link to="/explore" className="hover:text-foreground">
            Explore
          </Link>
          <span className="mx-2">/</span>
          <span className="text-foreground">Ranking</span>
        </nav>
        <h1 className="mt-4 text-3xl font-semibold tracking-tight text-foreground">
          Ranking and reputation
        </h1>
        <p className="mt-4 text-base leading-7 text-muted-foreground">
          Reputation is derived only from published reviews. It is never influenced by payments,
          sponsorships, or account standing.
        </p>
        <section className="mt-10 space-y-3">
          <h2 className="text-xl font-semibold text-foreground">Reputation bands</h2>
          <ul className="space-y-2 text-sm leading-6 text-muted-foreground">
            <li>Fewer than 5 published reviews: insufficient data (neutral grey).</li>
            <li>5 or more reviews: banded by the share of negative ratings.</li>
            <li>More than 50% negative reviews escalates to the highest concern band (red).</li>
          </ul>
        </section>
        <section className="mt-8 space-y-3">
          <h2 className="text-xl font-semibold text-foreground">Dynamic reputation colours</h2>
          <ul className="space-y-2 text-sm leading-6 text-muted-foreground">
            <li>Chartreuse: excellent reputation.</li>
            <li>Green: good reputation.</li>
            <li>Yellow: mixed reputation.</li>
            <li>Orange: poor reputation.</li>
            <li>Red: very poor or predominantly negative reputation.</li>
            <li>Neutral grey: insufficient feedback.</li>
          </ul>
          <p className="text-sm leading-6 text-muted-foreground">
            Colour is never the only signal; every band carries a text label. Negative places
            communicate through controlled red rating elements, tinted surfaces, relevant borders
            and map markers without recolouring the whole application.
          </p>
        </section>
        <section className="mt-8 space-y-3">
          <h2 className="text-xl font-semibold text-foreground">Review ranking</h2>
          <ul className="space-y-2 text-sm leading-6 text-muted-foreground">
            <li>Helpfulness ordering uses the Wilson lower bound at z = 1.96.</li>
            <li>
              Place ratings average published star ratings only; votes never change the rating.
            </li>
            <li>One vote per user per review; switching and clearing are supported.</li>
            <li>No self-voting, enforced in repository and database.</li>
          </ul>
        </section>
        <section className="mt-8 space-y-3">
          <h2 className="text-xl font-semibold text-foreground">Featured headlines</h2>
          <p className="text-sm leading-6 text-muted-foreground">
            A featured review title requires moderator approval, at least 101 upvotes and an 80%
            upvote ratio. Editing a review revokes featured approval. Featured headlines take
            priority over count-based titles when eligible.
          </p>
        </section>
        <section className="mt-8 space-y-3">
          <h2 className="text-xl font-semibold text-foreground">SEO title boundaries</h2>
          <ul className="space-y-2 text-sm leading-6 text-muted-foreground">
            <li>0 published reviews: place information title, noindex.</li>
            <li>1–49 published reviews: check-out title, indexed.</li>
            <li>50 or more: actual count in title, indexed.</li>
            <li>Approved featured: review headline title.</li>
          </ul>
        </section>
        <nav className="mt-10 flex flex-wrap gap-3 text-sm">
          <Link to="/about" className="text-primary hover:underline">
            About
          </Link>
          <Link to="/guidelines" className="text-primary hover:underline">
            Guidelines
          </Link>
          <Link to="/privacy" className="text-primary hover:underline">
            Privacy
          </Link>
        </nav>
      </main>
    </>
  );
}
