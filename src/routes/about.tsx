import { Link, createFileRoute } from "@tanstack/react-router";

import { buildPageHead } from "@/domain/metadata";
import { publicBaseUrl } from "@/lib/base-url";
import { Header } from "@/components/expose/header";

export const Route = createFileRoute("/about")({
  head: () =>
    buildPageHead({
      title: "About ExposeMap",
      description:
        "ExposeMap maps real places and organizations to independent, community-contributed reviews.",
      path: "/about",
      baseUrl: publicBaseUrl(),
    }),
  component: AboutPage,
});

function AboutPage() {
  return (
    <>
      <Header />
      <main className="document-page">
        <nav aria-label="Breadcrumb" className="text-xs text-muted-foreground">
          <Link to="/explore" className="hover:text-foreground">
            Explore
          </Link>
          <span className="mx-2">/</span>
          <span className="text-foreground">About</span>
        </nav>
        <h1 className="mt-4 text-3xl font-semibold tracking-tight text-foreground">
          About ExposeMap
        </h1>
        <p className="mt-4 text-base leading-7 text-muted-foreground">
          ExposeMap is a cartographic index of real places and organizations, paired with
          independent reviews written by people who have actually used them. Every place entry is
          sourced from OpenStreetMap and attributed to its original contributors.
        </p>
        <section className="mt-10 space-y-3">
          <h2 className="text-xl font-semibold text-foreground">What it is</h2>
          <ul className="space-y-2 text-sm leading-6 text-muted-foreground">
            <li>A map-first way to discover places and read firsthand experiences.</li>
            <li>A reputation summary built only from published, moderated reviews.</li>
            <li>A public record of corrections and reports handled by moderators.</li>
          </ul>
        </section>
        <section className="mt-8 space-y-3">
          <h2 className="text-xl font-semibold text-foreground">What it is not</h2>
          <ul className="space-y-2 text-sm leading-6 text-muted-foreground">
            <li>Not a directory of invented or sponsored listings.</li>
            <li>Not a rating product that rewards volume over honesty.</li>
            <li>Not a replacement for official inspection or regulatory records.</li>
          </ul>
        </section>
        <section className="mt-8 space-y-3">
          <h2 className="text-xl font-semibold text-foreground">Data and attribution</h2>
          <p className="text-sm leading-6 text-muted-foreground">
            Place data is licensed under the Open Database License (ODbL). Review content is
            contributed by its authors under ExposeMap&apos;s terms. Source links are shown on each
            place page.
          </p>
        </section>
        <nav className="mt-10 flex flex-wrap gap-3 text-sm">
          <Link to="/ranking" className="text-primary hover:underline">
            Ranking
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
