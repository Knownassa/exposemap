import { createFileRoute } from "@tanstack/react-router";

import { ModerationPage } from "@/components/expose/moderation";
import { buildPageHead } from "@/domain/metadata";
import { publicBaseUrl } from "@/lib/base-url";
import { loadModerationQueueFn } from "@/api/reviews";

export const Route = createFileRoute("/moderation")({
  loader: () => loadModerationQueueFn(),
  head: () =>
    buildPageHead({
      title: "Moderation | ExposeMap",
      description: "Private moderation queue.",
      path: "/moderation",
      baseUrl: publicBaseUrl(),
      robots: "noindex, nofollow",
    }),
  component: ModerationRoute,
});

function ModerationRoute() {
  const data = Route.useLoaderData();
  return data.allowed ? (
    <ModerationPage allowed queue={data.queue} />
  ) : (
    <ModerationPage allowed={false} message={data.message} />
  );
}
