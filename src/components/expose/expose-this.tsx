import { useCallback, useEffect, useRef, useState } from "react";
import { Link2, MapPin } from "lucide-react";
import { useRouter } from "@tanstack/react-router";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { MapView } from "./map-view";
import { useAuth } from "./auth-context";
import { CATEGORY_OPTIONS } from "@/domain/categories";
import type { CategoryId } from "@/domain/types";
import { importGoogleMapsPlaceFn, previewGoogleMapsFn } from "@/api/google-maps";
import { validateGoogleMapsShareUrl } from "@/lib/google-maps-share";
import type { PlaceMatch } from "@/backend/repositories/google-places";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** A link handed over by the address bar (the browser extension does this). */
  initialLink?: string | undefined;
}

/** Add a place from a Google Maps link, or jump to it if it is already here. */
export function ExposeThis({ open, onOpenChange, initialLink }: Props) {
  const router = useRouter();
  const { viewer, openAuth } = useAuth();
  const [url, setUrl] = useState("");
  const [read, setRead] = useState(false);
  const [name, setName] = useState("");
  const [category, setCategory] = useState<CategoryId>("other");
  const [pin, setPin] = useState<[number, number] | null>(null);
  const [matches, setMatches] = useState<PlaceMatch[]>([]);
  const [askAgain, setAskAgain] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const started = useRef("");

  const reset = useCallback(() => {
    setRead(false);
    setName("");
    setCategory("other");
    setPin(null);
    setMatches([]);
    setAskAgain(false);
    setError("");
  }, []);

  function close() {
    reset();
    setUrl("");
    onOpenChange(false);
  }

  const goTo = useCallback(
    async (slug: string) => {
      onOpenChange(false);
      await router.navigate({ to: "/places/$slug", params: { slug } });
    },
    [onOpenChange, router],
  );

  const readLink = useCallback(
    async (link: string) => {
      reset();
      const check = validateGoogleMapsShareUrl(link);
      if (!check.valid) {
        setError(check.error ?? "Invalid Google Maps link.");
        return;
      }
      setPending(true);
      try {
        const result = await previewGoogleMapsFn({ data: { url: link } });
        if (!result.ok) {
          setError(result.message);
          return;
        }
        const { data } = result;
        if (data.existingSlug) {
          await goTo(data.existingSlug);
          return;
        }
        setName(data.name ?? "");
        setPin(
          data.latitude !== null && data.longitude !== null
            ? [data.longitude, data.latitude]
            : null,
        );
        setMatches(data.matches);
        setRead(true);
      } catch {
        setError("Could not read the link. Try again.");
      } finally {
        setPending(false);
      }
    },
    [goTo, reset],
  );

  useEffect(() => {
    if (!initialLink || started.current === initialLink) return;
    started.current = initialLink;
    setUrl(initialLink);
    void readLink(initialLink);
  }, [initialLink, readLink]);

  async function save(choice: { attachTo?: string; addAnyway?: boolean }) {
    if (!viewer) {
      openAuth("sign-in");
      return;
    }
    if (!choice.attachTo && (!pin || name.trim().length < 2)) {
      setError("Add the place name and click the map where it is.");
      return;
    }
    setPending(true);
    setError("");
    try {
      const result = await importGoogleMapsPlaceFn({
        data: {
          url,
          name: name.trim().length >= 2 ? name.trim() : "Place",
          categoryId: category,
          longitude: pin?.[0] ?? 0,
          latitude: pin?.[1] ?? 0,
          ...choice,
        },
      });
      if (!result.ok) {
        setError(result.message);
      } else if (result.data.status === "check") {
        setMatches(result.data.matches);
        setAskAgain(true);
      } else {
        await goTo(result.data.slug);
      }
    } catch {
      setError("Could not add the place. Try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(next) => (next ? onOpenChange(true) : close())}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto bg-card sm:max-w-xl w-[calc(100%-32px)] rounded-lg">
        <DialogTitle>Expose This!</DialogTitle>
        <DialogDescription>
          Paste a Google Maps link. ExposeMap reads only the place name and pin written in the link,
          and keeps the link. No Google address, rating, review or photo is copied.
        </DialogDescription>
        <form
          className="flow-form"
          onSubmit={(event) => {
            event.preventDefault();
            void readLink(url.trim());
          }}
        >
          <label className="form-field">
            <span>
              <Link2 aria-hidden="true" className="inline-icon" /> Google Maps link
            </span>
            <input
              value={url}
              onChange={(event) => {
                setUrl(event.target.value);
                reset();
              }}
              placeholder="https://maps.app.goo.gl/…"
              autoComplete="off"
            />
          </label>
          {!read && (
            <Button type="submit" disabled={pending || !url.trim()}>
              {pending ? "Reading…" : "Read link"}
            </Button>
          )}
        </form>

        {read && matches.length > 0 && (
          <div className="notice">
            <strong>Is it one of these?</strong>
            <div className="place-picker" role="list" aria-label="Matching places">
              {matches.map((match) => (
                <button
                  type="button"
                  role="listitem"
                  key={match.id}
                  className="place-picker-item"
                  disabled={pending}
                  onClick={() => void save({ attachTo: match.id })}
                >
                  <strong>{match.name}</strong>
                  <span>
                    {match.distanceMeters === null
                      ? "Same or similar name"
                      : `${match.distanceMeters} m from the pin`}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}

        {read && (
          <form
            className="flow-form"
            onSubmit={(event) => {
              event.preventDefault();
              void save(askAgain ? { addAnyway: true } : {});
            }}
          >
            <label className="form-field">
              Place name
              <input
                required
                minLength={2}
                maxLength={200}
                value={name}
                onChange={(event) => setName(event.target.value)}
              />
            </label>
            <label className="form-field">
              Category
              <select
                value={category}
                onChange={(event) => setCategory(event.target.value as CategoryId)}
              >
                {CATEGORY_OPTIONS.map((option) => (
                  <option key={option.id} value={option.id}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
            <div className="flow-map">
              <MapView
                places={[]}
                selectedId={null}
                onSelect={() => {}}
                onPin={(lng, lat) => setPin([lng, lat])}
                requestPin={pin}
              />
            </div>
            <p className="form-help" role="status">
              <MapPin aria-hidden="true" className="inline-icon" />{" "}
              {pin
                ? `Pin at ${pin[1].toFixed(5)}, ${pin[0].toFixed(5)}. Click the map to move it.`
                : "This link has no pin. Click the map where the place is."}
            </p>
            <Button type="submit" disabled={pending || !pin || name.trim().length < 2}>
              {pending
                ? "Adding…"
                : !viewer
                  ? "Sign in to add"
                  : askAgain
                    ? "None of these, add it"
                    : "Add this place"}
            </Button>
          </form>
        )}

        {error && (
          <p role="alert" className="notice notice-error">
            {error}
          </p>
        )}
      </DialogContent>
    </Dialog>
  );
}
