import { useEffect, useRef, useState } from "react";
import type { GeoJSONSource, Map as MapInstance, MapLayerMouseEvent, Marker } from "maplibre-gl";
import type { Place } from "@/domain/types";
import { Button } from "@/components/ui/button";
import { MapPin, RotateCcw } from "lucide-react";

interface Props {
  places: Place[];
  selectedId: string | null;
  onSelect: (place: Place) => void;
  onPin?: (lng: number, lat: number) => void;
  requestPin?: [number, number] | null;
}

const SOURCE_ID = "exposemap-places";
const CLUSTER_LAYER = "exposemap-clusters";
const CLUSTER_COUNT_LAYER = "exposemap-cluster-count";
const POINT_LAYER = "exposemap-points";
const DEFAULT_CENTER: [number, number] = [-0.1279, 51.5185];

function featureCollection(places: Place[]) {
  return {
    type: "FeatureCollection" as const,
    features: places.map((place) => ({
      type: "Feature" as const,
      id: place.id,
      geometry: { type: "Point" as const, coordinates: [place.longitude, place.latitude] },
      properties: {
        placeId: place.id,
        name: place.name,
        category: place.categoryLabel,
      },
    })),
  };
}

export default function PlaceMap({ places, selectedId, onSelect, onPin, requestPin }: Props) {
  const container = useRef<HTMLDivElement>(null);
  const map = useRef<MapInstance | null>(null);
  const markers = useRef<Marker[]>([]);
  const placesRef = useRef(places);
  const callbacks = useRef({ onSelect, onPin });
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [attempt, setAttempt] = useState(0);
  const useClusters = places.length > 30;
  placesRef.current = places;
  callbacks.current = { onSelect, onPin };

  useEffect(() => {
    let disposed = false;
    setStatus("loading");
    let timer: ReturnType<typeof setTimeout>;
    void (async () => {
      try {
        const [lib, worker] = await Promise.all([
          import("maplibre-gl"),
          import("maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url"),
        ]);
        if (disposed || !container.current) return;
        lib.setWorkerUrl(worker.default);
        const instance = new lib.Map({
          container: container.current,
          style: "https://tiles.openfreemap.org/styles/positron",
          center: DEFAULT_CENTER,
          zoom: 14.6,
          attributionControl: { compact: true },
        });
        map.current = instance;
        instance.addControl(new lib.NavigationControl({ showCompass: false }), "bottom-right");
        instance.addControl(new lib.ScaleControl(), "bottom-left");
        instance.on("load", () => {
          if (!disposed) {
            clearTimeout(timer);
            setStatus("ready");
          }
        });
        instance.on("error", () => {
          if (!disposed && !instance.isStyleLoaded()) setStatus("error");
        });
        instance.on("click", (event) =>
          callbacks.current.onPin?.(event.lngLat.lng, event.lngLat.lat),
        );
        timer = setTimeout(() => {
          if (!disposed && !instance.isStyleLoaded()) setStatus("error");
        }, 20000);
      } catch {
        if (!disposed) setStatus("error");
      }
    })();
    return () => {
      disposed = true;
      clearTimeout(timer);
      markers.current.forEach((marker) => marker.remove());
      map.current?.remove();
      map.current = null;
    };
  }, [attempt]);

  useEffect(() => {
    if (status !== "ready" || !map.current) return;
    const instance = map.current;
    if (!instance.getSource(SOURCE_ID)) {
      instance.addSource(SOURCE_ID, {
        type: "geojson",
        data: featureCollection(places),
        cluster: true,
        clusterMaxZoom: 16,
        clusterRadius: 44,
      });
      instance.addLayer({
        id: CLUSTER_LAYER,
        type: "circle",
        source: SOURCE_ID,
        filter: ["has", "point_count"],
        paint: {
          "circle-color": "#176B52",
          "circle-radius": ["step", ["get", "point_count"], 16, 10, 20, 30, 25],
          "circle-stroke-width": 2,
          "circle-stroke-color": "#FFFFFF",
          "circle-opacity": 0.92,
        },
      });
      instance.addLayer({
        id: CLUSTER_COUNT_LAYER,
        type: "symbol",
        source: SOURCE_ID,
        filter: ["has", "point_count"],
        layout: {
          "text-field": ["get", "point_count_abbreviated"],
          "text-font": ["Noto Sans Regular"],
          "text-size": 12,
        },
        paint: { "text-color": "#FFFFFF" },
      });
      instance.addLayer({
        id: POINT_LAYER,
        type: "circle",
        source: SOURCE_ID,
        filter: ["!", ["has", "point_count"]],
        paint: {
          "circle-color": "#176B52",
          "circle-radius": 7,
          "circle-stroke-width": 2,
          "circle-stroke-color": "#FFFFFF",
        },
      });
    }
    for (const layer of [CLUSTER_LAYER, CLUSTER_COUNT_LAYER, POINT_LAYER]) {
      instance.setLayoutProperty(layer, "visibility", useClusters ? "visible" : "none");
    }

    const clusterClick = (event: MapLayerMouseEvent) => {
      const feature = instance.queryRenderedFeatures(event.point, {
        layers: [CLUSTER_LAYER],
      })[0];
      if (!feature) return;
      const clusterId = feature.properties?.["cluster_id"] as number | undefined;
      const source = instance.getSource(SOURCE_ID) as GeoJSONSource | undefined;
      if (clusterId === undefined || !source) return;
      void source.getClusterExpansionZoom(clusterId).then((zoom) => {
        const coordinates = (feature.geometry as { type: "Point"; coordinates: [number, number] })
          .coordinates;
        instance.easeTo({ center: coordinates, zoom, duration: 350 });
      });
    };
    const pointClick = (event: MapLayerMouseEvent) => {
      const feature = event.features?.[0];
      const placeId = feature?.properties?.["placeId"] as string | undefined;
      const selectedPlace = placesRef.current.find((candidate) => candidate.id === placeId);
      if (selectedPlace) callbacks.current.onSelect(selectedPlace);
    };
    const pointer = () => {
      instance.getCanvas().style.cursor = "pointer";
    };
    const resetPointer = () => {
      instance.getCanvas().style.cursor = "";
    };
    instance.on("click", CLUSTER_LAYER, clusterClick);
    instance.on("click", POINT_LAYER, pointClick);
    instance.on("mouseenter", CLUSTER_LAYER, pointer);
    instance.on("mouseleave", CLUSTER_LAYER, resetPointer);
    instance.on("mouseenter", POINT_LAYER, pointer);
    instance.on("mouseleave", POINT_LAYER, resetPointer);
    return () => {
      instance.off("click", CLUSTER_LAYER, clusterClick);
      instance.off("click", POINT_LAYER, pointClick);
      instance.off("mouseenter", CLUSTER_LAYER, pointer);
      instance.off("mouseleave", CLUSTER_LAYER, resetPointer);
      instance.off("mouseenter", POINT_LAYER, pointer);
      instance.off("mouseleave", POINT_LAYER, resetPointer);
    };
  }, [status, useClusters, places]);

  useEffect(() => {
    if (status !== "ready" || !map.current) return;
    const source = map.current.getSource(SOURCE_ID) as GeoJSONSource | undefined;
    source?.setData(featureCollection(places));
  }, [status, places]);

  useEffect(() => {
    if (status !== "ready" || !map.current) return;
    const instance = map.current;
    let disposed = false;
    const visiblePlaces = useClusters ? places.filter((place) => place.id === selectedId) : places;
    void import("maplibre-gl").then((lib) => {
      if (disposed) return;
      markers.current.forEach((marker) => marker.remove());
      markers.current = visiblePlaces.map((place) => {
        const element = document.createElement("button");
        element.type = "button";
        element.className = `place-marker ${place.id === selectedId ? "is-selected" : ""}`;
        element.setAttribute("aria-label", `Select ${place.name}`);
        element.setAttribute("aria-pressed", String(place.id === selectedId));
        element.textContent = "•";
        element.addEventListener("click", (event) => {
          event.stopPropagation();
          callbacks.current.onSelect(place);
        });
        return new lib.Marker({ element, anchor: "bottom" })
          .setLngLat([place.longitude, place.latitude])
          .addTo(instance);
      });
      if (requestPin) {
        const element = document.createElement("div");
        element.className = "request-marker";
        element.textContent = "+";
        markers.current.push(new lib.Marker({ element }).setLngLat(requestPin).addTo(instance));
      }
    });
    return () => {
      disposed = true;
    };
  }, [places, selectedId, status, requestPin, useClusters]);

  useEffect(() => {
    const selected = places.find((place) => place.id === selectedId);
    if (status === "ready" && selected)
      map.current?.easeTo({
        center: [selected.longitude, selected.latitude],
        zoom: 15.5,
        duration: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 500,
      });
  }, [selectedId, status, places]);

  return (
    <div className="map-surface">
      <div ref={container} className="map-canvas" aria-label="Interactive place map" />
      {status !== "ready" && (
        <div className="map-state" role="status">
          <MapPin size={28} />
          <h3>{status === "loading" ? "Loading the map…" : "The map is unavailable"}</h3>
          <p>
            {status === "loading"
              ? "Connecting to OpenFreeMap."
              : "You can still search, browse and select places from the list."}
          </p>
          {status === "error" && (
            <Button variant="outline" onClick={() => setAttempt((count) => count + 1)}>
              <RotateCcw />
              Retry map
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
