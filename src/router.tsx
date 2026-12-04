import { QueryClient } from "@tanstack/react-query";
import { createRouter, Link, useRouter } from "@tanstack/react-router";
import { Compass } from "lucide-react";
import { routeTree } from "./routeTree.gen";
import { Button } from "@/components/ui/button";

function DefaultRouteError() {
  const router = useRouter();

  return (
    <main className="route-error" role="alert">
      <Compass aria-hidden="true" />
      <p className="eyebrow">ExposeMap</p>
      <h1>This page couldn’t load</h1>
      <p>Something went wrong while loading this view. Try again or read about ExposeMap.</p>
      <div className="route-error-actions">
        <Button onClick={() => void router.invalidate()}>Try again</Button>
        <Button asChild variant="outline">
          <Link to="/about">About ExposeMap</Link>
        </Button>
      </div>
    </main>
  );
}

export const getRouter = () => {
  // One client per request: a module-level QueryClient leaks cached data between SSR requests.
  const queryClient = new QueryClient();

  const router = createRouter({
    routeTree,
    context: { queryClient },
    scrollRestoration: true,
    defaultErrorComponent: DefaultRouteError,
    // Lets Query own freshness; set caching defaults on the QueryClient, not the router.
    defaultPreloadStaleTime: 0,
  });

  return router;
};
