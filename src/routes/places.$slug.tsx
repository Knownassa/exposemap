import { createFileRoute, notFound, redirect } from "@tanstack/react-router";

import { PlaceDetail } from "@/components/expose/place-detail";
import { buildPageHead, buildPlaceHead } from "@/domain/metadata";
import { publicBaseUrl } from "@/lib/base-url";
import { getPlacePageFn } from "@/api/places";
import { slugSchema } from "@/domain/validation";

export const Route = createFileRoute("/places/$slug")({
  loader: async ({ params }) => {
    const slug = slugSchema.safeParse(params);
    if (!slug.success) throw notFound();
    const data = await getPlacePageFn({ data: slug.data });
    if (!data) throw notFound();
    if ("redirect" in data) {
      throw redirect({
        to: "/places/$slug",
        params: { slug: data.redirect.slug },
        statusCode: data.redirect.status_code,
      });
    }
    return data;
  },
  head: ({ loaderData, params }) => {
    if (!loaderData) {
      return buildPageHead({
        title: "Place unavailable | ExposeMap",
        description: "This place record could not be found.",
        path: `/places/${params.slug}`,
        baseUrl: publicBaseUrl(),
        robots: "noindex, follow",
      });
    }
    return buildPlaceHead({
      place: loaderData.place,
      reviews: loaderData.reviews,
      featured: loaderData.featuredReview,
      baseUrl: publicBaseUrl(),
    });
  },
  component: PlaceRoute,
});

function PlaceRoute() {
  const data = Route.useLoaderData();
  return <PlaceDetail data={data} />;
}
