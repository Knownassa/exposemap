import { useEffect, useRef, useState } from "react";
import type { GeoJSONSource, Map as MapInstance, MapLayerMouseEvent, Marker } from "maplibre-gl";
import type { CategoryId, Place } from "@/domain/types";
import { Button } from "@/components/ui/button";
import { MapPin, RotateCcw } from "lucide-react";
import { classifyPlaceReputation, REPUTATION_TOKENS } from "@/domain/reputation";
import { useGeolocation } from "@/hooks/use-geolocation";
import type { MapBounds } from "@/domain/types";

interface Props {
  places: Place[];
  selectedId: string | null;
  onSelect: (place: Place) => void;
  onPin?: (lng: number, lat: number) => void;
  requestPin?: [number, number] | null;
  reputationMode?: boolean;
  onViewportChange?: (bounds: MapBounds, zoom: number) => void;
}

const SOURCE_ID = "exposemap-places";
const CLUSTER_LAYER = "exposemap-clusters";
const CLUSTER_COUNT_LAYER = "exposemap-cluster-count";
const POINT_LAYER = "exposemap-points";
const USER_SOURCE_ID = "exposemap-user";
const USER_LAYER = "exposemap-user-position";
const SELECTED_LAYER = "exposemap-selected";
const DEFAULT_CENTER: [number, number] = [0, 20];
const MAP_STYLE = "https://tiles.openfreemap.org/styles/positron";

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

/** Adds the clustered place source/layers exactly once for a map instance. */
function ensureUserLayer(instance: MapInstance): void {
  if (instance.getSource(USER_SOURCE_ID)) return;
  instance.addSource(USER_SOURCE_ID, {
    type: "geojson",
    data: { type: "FeatureCollection", features: [] },
  });
  instance.addLayer({
    id: USER_LAYER,
    type: "circle",
    source: USER_SOURCE_ID,
    paint: {
      "circle-color": "#176b52",
      "circle-radius": 8,
      "circle-stroke-width": 2,
      "circle-stroke-color": "#ffffff",
      "circle-opacity": 0.95,
    },
  });
}

function ensurePlaceLayers(instance: MapInstance, collections: Place[]): void {
  if (instance.getSource(SOURCE_ID)) return;
  instance.addSource(SOURCE_ID, {
    type: "geojson",
    data: featureCollection(collections),
    cluster: true,
    clusterMaxZoom: 16,
    clusterRadius: 46,
  });
  instance.addLayer({
    id: CLUSTER_LAYER,
    type: "circle",
    source: SOURCE_ID,
    filter: ["has", "point_count"],
    paint: {
      "circle-color": "#ffffff",
      "circle-radius": ["step", ["get", "point_count"], 17, 10, 21, 30, 26],
      "circle-stroke-width": 1.5,
      "circle-stroke-color": "#176b52",
      "circle-opacity": 0.96,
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
      "text-allow-overlap": true,
      "text-ignore-placement": true,
    },
    paint: { "text-color": "#202722" },
  });
  instance.addLayer({
    id: POINT_LAYER,
    type: "circle",
    source: SOURCE_ID,
    filter: ["!", ["has", "point_count"]],
    paint: {
      "circle-color": [
        "case",
        ["boolean", ["feature-state", "selected"], false],
        "#176b52",
        "#176b52",
      ],
      "circle-radius": ["case", ["boolean", ["feature-state", "selected"], false], 10, 7],
      "circle-stroke-width": 1.5,
      "circle-stroke-color": "#ffffff",
    },
  });
}

export default function PlaceMap({
  places,
  selectedId,
  onSelect,
  onPin,
  requestPin,
  reputationMode = false,
  onViewportChange,
}: Props) {
  const container = useRef<HTMLDivElement>(null);
  const map = useRef<MapInstance | null>(null);
  const placesRef = useRef(places);
  const callbacks = useRef({ onSelect, onPin });
  const fitted = useRef(false);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [attempt, setAttempt] = useState(0);
  // Bumped on every style load so data/overlay effects re-run even when the
  // shared status state was already "ready" from a previous map instance.
  const [styleEpoch, setStyleEpoch] = useState(0);
  const useClusters = places.length > 30;
  const geo = useGeolocation();
  const viewportCallback = useRef(onViewportChange);
  viewportCallback.current = onViewportChange;
  placesRef.current = places;
  callbacks.current = { onSelect, onPin };

  useEffect(() => {
    let disposed = false;
    setStatus("loading");
    fitted.current = false;
    let timer: ReturnType<typeof setTimeout>;
    void (async () => {
      try {
        const [lib, worker] = await Promise.all([
          import("maplibre-gl"),
          import("maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url"),
        ]);
        if (disposed || !container.current) return;
        lib.setWorkerUrl(worker.default);
        if (disposed || !container.current) return;
        const instance = new lib.Map({
          container: container.current,
          style: MAP_STYLE,
          center: DEFAULT_CENTER,
          zoom: 13.6,
          attributionControl: {
            compact: true,
            customAttribution: "© OpenStreetMap contributors · OpenFreeMap",
          },
        });
        map.current = instance;
        instance.addControl(new lib.NavigationControl({ showCompass: false }), "bottom-right");
        instance.addControl(new lib.ScaleControl(), "bottom-left");
        const installLayers = (attemptNo = 0) => {
          if (disposed || map.current !== instance) return;
          try {
            ensurePlaceLayers(instance, placesRef.current);
            ensureUserLayer(instance);
          } catch (error) {
            if (attemptNo < 12) {
              setTimeout(() => installLayers(attemptNo + 1), 250);
            } else {
              console.error("Could not add the place layer", error);
            }
          }
        };
        instance.on("load", () => {
          if (!disposed) {
            clearTimeout(timer);
            installLayers();
            setStatus("ready");
            setStyleEpoch((epoch) => epoch + 1);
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
      map.current?.remove();
      map.current = null;
    };
  }, [attempt]);

  useEffect(() => {
    if (status !== "ready" || !map.current) return;
    const instance = map.current;
    if (!instance.isStyleLoaded()) {
      const retry = setTimeout(() => setStyleEpoch((epoch) => epoch + 1), 350);
      return () => clearTimeout(retry);
    }
    if (!instance.getSource(SOURCE_ID)) {
      try {
        ensurePlaceLayers(instance, places);
        ensureUserLayer(instance);
      } catch {
        const retry = setTimeout(() => setStyleEpoch((epoch) => epoch + 1), 350);
        return () => clearTimeout(retry);
      }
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
  }, [status, useClusters, places, styleEpoch]);

  useEffect(() => {
    if (status !== "ready" || !map.current) return;
    const source = map.current.getSource(SOURCE_ID) as GeoJSONSource | undefined;
    source?.setData(featureCollection(places));
  }, [status, places, styleEpoch]);

  // Fit the viewport to the actual results on first load instead of a hardcoded city.
  useEffect(() => {
    if (status !== "ready" || !map.current || fitted.current) return;
    if (geo.position) {
      fitted.current = true;
      map.current.easeTo({ center: [geo.position.lng, geo.position.lat], zoom: 13.5, duration: 0 });
      return;
    }
    if (places.length === 0) return;
    fitted.current = true;
    let west = Infinity;
    let south = Infinity;
    let east = -Infinity;
    let north = -Infinity;
    for (const place of places) {
      west = Math.min(west, place.longitude);
      east = Math.max(east, place.longitude);
      south = Math.min(south, place.latitude);
      north = Math.max(north, place.latitude);
    }
    if (!Number.isFinite(west)) return;
    const wide = typeof window !== "undefined" && window.innerWidth > 820;
    const padding = wide
      ? { top: 120, bottom: 90, left: 440, right: 110 }
      : { top: 90, bottom: 240, left: 50, right: 50 };
    try {
      map.current.fitBounds(
        [
          [west, south],
          [east, north],
        ],
        { padding, maxZoom: 15.5, duration: 0 },
      );
    } catch {
      /* single point or degenerate bounds: keep default centre */
    }
  }, [status, places, styleEpoch, geo.position]);

  useEffect(() => {
    if (status !== "ready" || !map.current) return;
    const instance = map.current;
    const disposed = false;
    // Set feature-state on the point layer to highlight selected place (GPU-accelerated).
    if (selectedId) {
      const selectedPlace = places.find((place) => place.id === selectedId);
      if (selectedPlace) {
        instance.setFeatureState(
          {
            source: SOURCE_ID,
            id: selectedPlace.id,
          },
          {
            selected: true,
          },
        );
      }
    } else {
      // Clear all feature states when no place is selected.
    }
    return () => {};
  }, [selectedId, status, places, styleEpoch]);

  useEffect(() => {
    const selected = places.find((place) => place.id === selectedId);
    if (status === "ready" && selected)
      map.current?.easeTo({
        center: [selected.longitude, selected.latitude],
        zoom: 15.5,
        duration: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 500,
      });
  }, [selectedId, status, places, styleEpoch]);

  // The pin a person is placing for a new place.
  const pinMarker = useRef<Marker | null>(null);
  useEffect(() => {
    pinMarker.current?.remove();
    pinMarker.current = null;
    const instance = map.current;
    if (status !== "ready" || !instance || !requestPin) return;
    void import("maplibre-gl").then((lib) => {
      if (map.current !== instance) return;
      pinMarker.current?.remove();
      pinMarker.current = new lib.Marker().setLngLat(requestPin).addTo(instance);
      instance.easeTo({
        center: requestPin,
        zoom: Math.max(instance.getZoom(), 15),
        duration: 0,
      });
    });
  }, [requestPin?.[0], requestPin?.[1], status, styleEpoch]);

  // User position indicator + accuracy radius (GPU-accelerated circle layer).
  useEffect(() => {
    if (status !== "ready" || !map.current) return;
    const instance = map.current;
    let disposed = false;
    if (geo.position) {
      const userPoint = {
        type: "Feature",
        geometry: { type: "Point", coordinates: [geo.position.lng, geo.position.lat] },
        properties: { placeId: "user" },
      };
      const userSource = instance.getSource(USER_SOURCE_ID) as GeoJSONSource | undefined;
      userSource?.setData(userPoint);
      instance.setPaintProperty(USER_LAYER, "circle-opacity", 0.95);
    } else {
      const userSource = instance.getSource(USER_SOURCE_ID) as GeoJSONSource | undefined;
      userSource?.setData({ type: "FeatureCollection", features: [] });
    }
    return () => {
      disposed = true;
      const userSource = instance.getSource(USER_SOURCE_ID) as GeoJSONSource | undefined;
      userSource?.setData({ type: "FeatureCollection", features: [] });
    };
  }, [status, geo.position, styleEpoch]);

  // Viewport change callback (debounced).
  useEffect(() => {
    if (status !== "ready" || !map.current) return;
    const instance = map.current;
    let timer: ReturnType<typeof setTimeout>;
    const emit = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        const b = instance.getBounds();
        const rawWest = b.getWest();
        const rawEast = b.getEast();
        const wrap = (lng: number) => ((((lng + 180) % 360) + 360) % 360) - 180;
        const fullWorld = rawEast - rawWest >= 360;
        viewportCallback.current?.(
          {
            west: fullWorld ? -180 : wrap(rawWest),
            south: Math.max(-90, b.getSouth()),
            east: fullWorld ? 180 : wrap(rawEast),
            north: Math.min(90, b.getNorth()),
          },
          instance.getZoom(),
        );
      }, 450);
    };
    instance.on("moveend", emit);
    // initial emit after load
    timer = setTimeout(emit, 600);
    return () => {
      instance.off("moveend", emit);
      clearTimeout(timer);
    };
  }, [status, styleEpoch]);

  return (
    <div className="map-surface">
      <div ref={container} className="map-canvas" aria-label="Interactive place map" />
      {geo.position && (
        <button
          type="button"
          className="map-recenter"
          aria-label="Recenter map on your location"
          onClick={() => {
            if (geo.position && map.current)
              map.current.easeTo({
                center: [geo.position.lng, geo.position.lat],
                zoom: 14,
                duration: 400,
              });
          }}
        >
          <span aria-hidden="true">◎</span>
        </button>
      )}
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
