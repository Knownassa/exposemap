import { useEffect, useRef, useState } from "react";
import type { Map as MapInstance, Marker } from "maplibre-gl";
import type { Place } from "@/domain/types";
import { Button } from "@/components/ui/button";
import { MapPin, RotateCcw } from "lucide-react";
interface Props {
  places: Place[];
  selectedId: string | null;
  onSelect: (place: Place) => void;
  onPin?: (lng: number, lat: number) => void;
  requestPin?: [number, number] | null;
  global?: boolean;
}
export default function PlaceMap({
  places,
  selectedId,
  onSelect,
  onPin,
  requestPin,
  global = false,
}: Props) {
  const container = useRef<HTMLDivElement>(null);
  const map = useRef<MapInstance | null>(null);
  const markers = useRef<Marker[]>([]);
  const callbacks = useRef({ onSelect, onPin });
  callbacks.current = { onSelect, onPin };
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [attempt, setAttempt] = useState(0);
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
          center: [-0.124, 51.516],
          zoom: 13.3,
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
        instance.on("click", (e) => callbacks.current.onPin?.(e.lngLat.lng, e.lngLat.lat));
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
      markers.current.forEach((m) => m.remove());
      map.current?.remove();
      map.current = null;
    };
  }, [attempt]);
  useEffect(() => {
    if (status !== "ready" || !map.current) return;
    const instance = map.current;
    let disposed = false;
    void import("maplibre-gl").then((lib) => {
      if (disposed) return;
      markers.current.forEach((m) => m.remove());
      markers.current = places.map((place) => {
        const element = document.createElement("button");
        element.className = `place-marker ${place.id === selectedId ? "is-selected" : ""}`;
        element.setAttribute("aria-label", `Select ${place.name}, fictional demo place`);
        element.setAttribute("aria-pressed", String(place.id === selectedId));
        element.textContent = "•";
        element.addEventListener("click", (e) => {
          e.stopPropagation();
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
  }, [places, selectedId, status, requestPin]);
  useEffect(() => {
    const selected = places.find((p) => p.id === selectedId);
    if (status === "ready" && selected)
      map.current?.easeTo({
        center: [selected.longitude, selected.latitude],
        zoom: 14,
        duration: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 500,
      });
  }, [selectedId, status, places]);
  useEffect(() => {
    if (status === "ready")
      map.current?.easeTo({ center: [-0.124, 51.516], zoom: global ? 2 : 13.3, duration: 0 });
  }, [global, status]);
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
              : "You can still browse and select places from the list."}
          </p>
          {status === "error" && (
            <Button variant="outline" onClick={() => setAttempt((n) => n + 1)}>
              <RotateCcw />
              Retry map
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
