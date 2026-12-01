import { useEffect, useRef, useState } from "react";
import type {
  GeoJSONSource,
  Map as MapInstance,
  MapLayerMouseEvent,
  Marker,
  StyleSpecification,
} from "maplibre-gl";
import type { CategoryId, Place } from "@/domain/types";
import { Button } from "@/components/ui/button";
import { MapPin, RotateCcw } from "lucide-react";
import { markerMarkup } from "./marker-icon";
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
const DEFAULT_CENTER: [number, number] = [0, 20];
const MAP_STYLE = "https://tiles.openfreemap.org/styles/dark";

interface StyleLayerDoc {
  id?: string;
  type?: string;
  paint?: Record<string, unknown>;
  layout?: Record<string, unknown>;
}
interface StyleDoc {
  layers?: StyleLayerDoc[];
  [key: string]: unknown;
}

/**
 * Build the Night Atlas basemap from OpenFreeMap's dark style. The upstream
 * style is almost black; ExposeMap needs readable street hierarchy, muted
 * water/parks and legible labels so the map remains useful under the overlay
 * chrome. Colours are adjusted selectively instead of overlaying filters.
 */
let nightAtlasStylePromise: Promise<string | StyleSpecification> | null = null;
async function loadNightAtlasStyle(): Promise<string | StyleSpecification> {
  if (nightAtlasStylePromise) return nightAtlasStylePromise;
  nightAtlasStylePromise = (async () => {
    try {
      const response = await fetch(MAP_STYLE);
      if (!response.ok) return MAP_STYLE;
      const doc = (await response.json()) as StyleDoc;
      for (const layer of doc.layers ?? []) {
        const id = String(layer.id ?? "").toLowerCase();
        const type = String(layer.type ?? "");
        if (type === "background") {
          layer.paint = { ...layer.paint, "background-color": "#14161a" };
          continue;
        }
        if (type === "water") {
          layer.paint = { ...layer.paint, "fill-color": "#182430" };
          continue;
        }
        if (type === "fill") {
          if (/water|ocean|sea|lake|river/.test(id)) {
            layer.paint = { ...layer.paint, "fill-color": "#182430" };
          } else if (/park|grass|wood|forest|garden|landcover|pitch|cemetery|nature/.test(id)) {
            layer.paint = { ...layer.paint, "fill-color": "#1a2119" };
          } else if (/building/.test(id)) {
            layer.paint = {
              ...layer.paint,
              "fill-color": "#1e2228",
              "fill-outline-color": "#272c33",
            };
          } else if (/landuse|residential|commercial|industrial|sand|ice/.test(id)) {
            layer.paint = { ...layer.paint, "fill-color": "#171a1e" };
          }
          continue;
        }
        if (type === "line") {
          let colour = "#2b3138";
          if (/boundary/.test(id)) colour = "#2f353d";
          else if (/motorway|trunk/.test(id)) colour = "#4d555f";
          else if (/primary/.test(id)) colour = "#414952";
          else if (/secondary/.test(id)) colour = "#373e46";
          else if (/tertiary/.test(id)) colour = "#31373e";
          else if (/rail|transit/.test(id)) colour = "#333a43";
          layer.paint = { ...layer.paint, "line-color": colour };
          continue;
        }
        if (type === "symbol") {
          layer.paint = {
            ...layer.paint,
            "text-color": "#a7aeb8",
            "text-halo-color": "#0e1012",
            "text-halo-width": 1.3,
          };
        }
      }
      return doc as unknown as StyleSpecification;
    } catch {
      return MAP_STYLE;
    }
  })();
  return nightAtlasStylePromise;
}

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
      "circle-color": "#24272d",
      "circle-radius": ["step", ["get", "point_count"], 17, 10, 21, 30, 26],
      "circle-stroke-width": 1.5,
      "circle-stroke-color": "#c9f36a",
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
    paint: { "text-color": "#f4f5f2" },
  });
  instance.addLayer({
    id: POINT_LAYER,
    type: "circle",
    source: SOURCE_ID,
    filter: ["!", ["has", "point_count"]],
    paint: {
      "circle-color": "#24272d",
      "circle-radius": 7,
      "circle-stroke-width": 1.5,
      "circle-stroke-color": "#c9f36a",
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
  const markers = useRef<Marker[]>([]);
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
  const userMarker = useRef<Marker | null>(null);
  placesRef.current = places;
  callbacks.current = { onSelect, onPin };

  useEffect(() => {
    let disposed = false;
    setStatus("loading");
    fitted.current = false;
    let timer: ReturnType<typeof setTimeout>;
    void (async () => {
      try {
        const [lib, worker, style] = await Promise.all([
          import("maplibre-gl"),
          import("maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url"),
          loadNightAtlasStyle(),
        ]);
        if (disposed || !container.current) return;
        lib.setWorkerUrl(worker.default);
        if (disposed || !container.current) return;
        const instance = new lib.Map({
          container: container.current,
          style,
          center: DEFAULT_CENTER,
          zoom: 13.6,
          attributionControl: { compact: true },
        });
        map.current = instance;
        instance.addControl(new lib.NavigationControl({ showCompass: false }), "bottom-right");
        instance.addControl(new lib.ScaleControl(), "bottom-left");
        const installLayers = (attemptNo = 0) => {
          if (disposed || map.current !== instance) return;
          try {
            ensurePlaceLayers(instance, placesRef.current);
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
      markers.current.forEach((marker) => marker.remove());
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
        const accent = reputationMode
          ? REPUTATION_TOKENS[classifyPlaceReputation(place)].accent
          : null;
        element.innerHTML = markerMarkup(place.category as CategoryId, {
          selected: place.id === selectedId,
          accent,
        });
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
  }, [places, selectedId, status, requestPin, useClusters, reputationMode, styleEpoch]);

  useEffect(() => {
    const selected = places.find((place) => place.id === selectedId);
    if (status === "ready" && selected)
      map.current?.easeTo({
        center: [selected.longitude, selected.latitude],
        zoom: 15.5,
        duration: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 500,
      });
  }, [selectedId, status, places, styleEpoch]);

  // User position indicator + accuracy radius.
  useEffect(() => {
    if (status !== "ready" || !map.current) return;
    const instance = map.current;
    let disposed = false;
    void import("maplibre-gl")
      .then((lib) => {
        if (disposed || !geo.position) {
          userMarker.current?.remove();
          userMarker.current = null;
          return;
        }
        userMarker.current?.remove();
        const element = document.createElement("div");
        element.className = "user-position";
        element.setAttribute("aria-label", "Approximate location");
        element.innerHTML = `<span class="user-position-dot"></span>`;
        userMarker.current = new lib.Marker({ element, anchor: "center" })
          .setLngLat([geo.position.lng, geo.position.lat])
          .addTo(instance);
      })
      .catch(() => {
        // The map remains usable if the optional location marker fails.
      });
    return () => {
      disposed = true;
      userMarker.current?.remove();
      userMarker.current = null;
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
