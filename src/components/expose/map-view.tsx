import { lazy, Suspense } from "react";
import { ClientOnly } from "@tanstack/react-router";
const PlaceMap = lazy(() => import("./map"));
export function MapView(props: React.ComponentProps<typeof PlaceMap>) {
  return (
    <ClientOnly
      fallback={
        <div className="map-placeholder" role="status">
          Loading the map…
        </div>
      }
    >
      <Suspense
        fallback={
          <div className="map-placeholder" role="status">
            Loading the map…
          </div>
        }
      >
        <PlaceMap {...props} />
      </Suspense>
    </ClientOnly>
  );
}
