import { createFileRoute } from "@tanstack/react-router";

import { Explore } from "@/components/expose/explore";
import { buildPageHead } from "@/domain/metadata";
import { publicBaseUrl } from "@/lib/base-url";
import { loadExploreFn } from "@/api/places";

export const Route = createFileRoute("/explore")({
  loader: () => loadExploreFn(),
  head: ({ loaderData }) =>
    buildPageHead({
      title: "Explore Places & Real Reviews | ExposeMap",
      description: loaderData
        ? `Explore ${loaderData.coverage.placeCount} places in central Bloomsbury, London, with ${loaderData.coverage.publishedReviewCount} independent community reviews and OpenStreetMap source attribution.`
        : "Explore places and independent community reviews on ExposeMap.",
      path: "/explore",
      baseUrl: publicBaseUrl(),
      robots: "index, follow",
    }),
  component: ExploreRoute,
});

function ExploreRoute() {
  const data = Route.useLoaderData();
  return (
    <Explore
      initialPlaces={data.places}
      categories={data.categories}
      coverage={data.coverage}
      hasOsmExport={data.hasOsmExport}
    />
  );
}
