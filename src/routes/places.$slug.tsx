import { createFileRoute } from "@tanstack/react-router";
import { PlaceDetail } from "@/components/expose/place-detail";
import { prototypeHead } from "@/domain/metadata";
import { places } from "@/data/demo";
export const Route = createFileRoute("/places/$slug")({
  head: ({ params }) => {
    const place = places.find((p) => p.slug === params.slug);
    return prototypeHead(
      `${place?.name ?? "Place unavailable"} — Prototype | ExposeMap`,
      "Place information and independent fictional reviews. Unverified, development-only ExposeMap prototype.",
    );
  },
  component: PlacePage,
});
function PlacePage() {
  const { slug } = Route.useParams();
  return <PlaceDetail slug={slug} />;
}
