import { useCallback, useEffect, useRef, useState } from "react";

export interface GeoPosition {
  lng: number;
  lat: number;
  accuracy: number;
  timestamp: number;
}

export type GeoStatus =
  "idle" | "checking" | "requesting" | "granted" | "denied" | "unavailable" | "timeout" | "error";

export interface UseGeolocationResult {
  position: GeoPosition | null;
  status: GeoStatus;
  error: string | null;
  request: () => void;
}

const QUICK_OPTIONS: PositionOptions = {
  enableHighAccuracy: false,
  maximumAge: 60_000,
  timeout: 5_000,
};

export function useGeolocation(): UseGeolocationResult {
  const [position, setPosition] = useState<GeoPosition | null>(null);
  const [status, setStatus] = useState<GeoStatus>("idle");
  const [error, setError] = useState<string | null>(null);
  const mounted = useRef(true);
  const generation = useRef(0);

  const request = useCallback(() => {
    const current = ++generation.current;
    if (typeof navigator === "undefined" || !("geolocation" in navigator)) {
      setStatus("unavailable");
      return;
    }
    setStatus("requesting");
    setError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        if (!mounted.current || current !== generation.current) return;
        setPosition({
          lng: pos.coords.longitude,
          lat: pos.coords.latitude,
          accuracy: pos.coords.accuracy,
          timestamp: pos.timestamp,
        });
        setStatus("granted");
      },
      (err) => {
        if (!mounted.current || current !== generation.current) return;
        setError(err.message);
        if (err.code === err.PERMISSION_DENIED) setStatus("denied");
        else if (err.code === err.TIMEOUT) setStatus("timeout");
        else setStatus("error");
      },
      QUICK_OPTIONS,
    );
  }, []);

  useEffect(() => {
    mounted.current = true;
    if (typeof navigator === "undefined" || !("geolocation" in navigator)) {
      setStatus("unavailable");
      return () => {
        mounted.current = false;
      };
    }
    setStatus("checking");
    let permissionResult: PermissionStatus | null = null;
    let disposed = false;
    const onChange = () => {
      if (!permissionResult) return;
      if (permissionResult.state === "granted") request();
      else if (permissionResult.state === "denied") {
        generation.current += 1;
        setPosition(null);
        setStatus("denied");
      }
    };

    if (navigator.permissions && typeof navigator.permissions.query === "function") {
      navigator.permissions
        .query({ name: "geolocation" as PermissionName })
        .then((result) => {
          if (disposed || !mounted.current) return;
          permissionResult = result;
          result.onchange = onChange;
          if (result.state === "granted") request();
          else if (result.state === "prompt") request();
          else setStatus("denied");
        })
        .catch(() => {
          if (!disposed && mounted.current) request();
        });
    } else {
      request();
    }

    return () => {
      disposed = true;
      generation.current += 1;
      if (permissionResult) permissionResult.onchange = null;
      mounted.current = false;
    };
  }, [request]);

  return { position, status, error, request };
}
