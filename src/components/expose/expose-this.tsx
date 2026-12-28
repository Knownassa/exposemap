import { useMemo, useState } from "react";
import { ArrowRight, ExternalLink, Link2, Loader2, MapPin, Search, X } from "lucide-react";
import { useRouter } from "@tanstack/react-router";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { MapView } from "./map-view";
import { useAuth } from "./auth-context";
import { classifyPlaceReputation, REPUTATION_TOKENS } from "@/domain/reputation";
import type { CategoryId, Place } from "@/domain/types";
import { resolvePlaceFn, searchPlacesFn } from "@/api/places";
import { validateGoogleMapsShareUrl } from "@/lib/google-maps-share";
import { googleMapsSearchUrl } from "@/lib/external-search";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  places: Place[];
  onResolved?: (slug: string) => void;
}

type Step = "input" | "matching" | "confirm" | "done";

export function ExposeThis({ open, onOpenChange, places, onResolved }: Props) {
  const router = useRouter();
  const { viewer, openAuth } = useAuth();
  const [step, setStep] = useState<Step>("input");
  const [linkInput, setLinkInput] = useState("");
  const [nameInput, setNameInput] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [resultMessage, setResultMessage] = useState("");
  const [resolvedSlug, setResolvedSlug] = useState<string | null>(null);
  const [existingMatches, setExistingMatches] = useState<Place[]>([]);
  const [parsedLink, setParsedLink] = useState<ReturnType<
    typeof validateGoogleMapsShareUrl
  > | null>(null);

  function reset() {
    setStep("input");
    setLinkInput("");
    setNameInput("");
    setPending(false);
    setError("");
    setResultMessage("");
    setResolvedSlug(null);
    setExistingMatches([]);
    setParsedLink(null);
  }

  function close() {
    reset();
    onOpenChange(false);
  }

  const parsed = useMemo(() => {
    if (!linkInput.trim()) return null;
    return validateGoogleMapsShareUrl(linkInput);
  }, [linkInput]);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError("");

    const link = linkInput.trim();
    const name = nameInput.trim();

    if (!link && !name) {
      setError("Paste a Google Maps link or enter an organization name.");
      return;
    }

    // Validate link if provided.
    if (link) {
      const validation = validateGoogleMapsShareUrl(link);
      if (!validation.valid) {
        setError(validation.error ?? "Invalid Google Maps link.");
        return;
      }
      setParsedLink(validation);
    }

    setPending(true);
    setStep("matching");

    try {
      // Determine search query: from link query or name input.
      const searchQuery = name || parsed?.query || "";
      let matches: Place[] = [];

      if (searchQuery) {
        try {
          matches = await searchPlacesFn({ data: { query: searchQuery, limit: 10 } });
        } catch {
          matches = [];
        }
      }

      // Also search by coordinates if available from link.
      if (parsed?.latitude && parsed?.longitude && matches.length === 0) {
        try {
          const coordQuery = `${parsed.latitude},${parsed.longitude}`;
          matches = await searchPlacesFn({ data: { query: coordQuery, limit: 10 } });
        } catch {
          matches = [];
        }
      }

      setExistingMatches(matches);

      // If exact match found, navigate to it.
      if (matches.length > 0) {
        const exactMatch = matches.find(
          (m) => m.name.toLowerCase() === (name || parsed?.query || "").toLowerCase(),
        );
        if (exactMatch) {
          setResolvedSlug(exactMatch.slug);
          setResultMessage(`Found existing ExposeMap profile: ${exactMatch.name}`);
          setStep("done");
          return;
        }
      }

      // No exact match — offer to create if we have enough info.
      if (parsed?.valid && parsed.latitude && parsed.longitude) {
        setStep("confirm");
      } else if (name) {
        setStep("confirm");
      } else {
        setError(
          "Could not extract enough information to create a profile. Try entering the organization name.",
        );
        setStep("input");
      }
    } catch {
      setError("Could not search for matching places. Try again.");
      setStep("input");
    } finally {
      setPending(false);
    }
  }

  async function handleCreate() {
    if (!viewer) {
      openAuth("sign-in");
      return;
    }

    const name = nameInput.trim() || parsed?.query || "";
    if (!name) {
      setError("An organization name is required.");
      return;
    }

    setPending(true);
    try {
      const result = await resolvePlaceFn({
        data: {
          name,
          latitude: parsed?.latitude ?? 0,
          longitude: parsed?.longitude ?? 0,
          category: "other",
          sourceProvider: "google-maps-reference",
          sourceExternalId: parsed?.url ?? name,
          sourceUrl: parsed?.url ?? null,
          address: null,
          website: null,
          aliases: [],
          countryCode: null,
        },
      });

      if (result.status === "existing" || result.status === "created") {
        setResolvedSlug(result.slug);
        setResultMessage(
          result.status === "created"
            ? `Created new ExposeMap profile: ${name}`
            : `Found existing ExposeMap profile: ${name}`,
        );
        setStep("done");
        onResolved?.(result.slug);
      } else if (result.status === "duplicate") {
        setExistingMatches(
          result.duplicateCandidates.map((c) => ({
            id: c.id,
            slug: c.slug,
            name: c.name,
            category: "other" as CategoryId,
            categoryLabel: "Other Places",
            longitude: 0,
            latitude: 0,
            locality: null,
            address: null,
            postcode: null,
            website: null,
            phone: null,
            organizationId: null,
            organizationName: null,
            parentPlaceId: null,
            kind: "place",
            source: {
              provider: "google-maps-reference",
              externalId: c.id,
              url: null,
              license: null,
              attribution: null,
            },
            verification: "community" as const,
            reviewCount: 0,
            averageRating: null,
            negativeReviewCount: 0,
          })),
        );
        setResultMessage("Possible duplicate found. Review the candidates below.");
        setStep("confirm");
      } else {
        setResolvedSlug(result.slug);
        setResultMessage(`Resolved place: ${name}`);
        setStep("done");
      }
    } catch {
      setError("Could not resolve the place. Try again.");
    } finally {
      setPending(false);
    }
  }

  function handleNavigateToPlace() {
    if (resolvedSlug) {
      router.navigate({ to: "/places/$slug", params: { slug: resolvedSlug } });
      close();
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto bg-card sm:max-w-xl w-[calc(100%-32px)] rounded-lg">
        <DialogTitle>
          {step === "input"
            ? "Expose This!"
            : step === "matching"
              ? "Searching for matches…"
              : step === "confirm"
                ? "Confirm place identity"
                : "Done"}
        </DialogTitle>
        <DialogDescription>
          {step === "input"
            ? "Paste a Google Maps link or enter an organization name to create an independent ExposeMap profile."
            : step === "matching"
              ? "Checking for existing ExposeMap profiles and independent geographic data."
              : step === "confirm"
                ? "Review possible matches and confirm the organization identity."
                : "The place has been resolved. You can now view its profile and write a review."}
        </DialogDescription>

        {step === "input" && (
          <form className="flow-form" onSubmit={handleSubmit}>
            <label className="form-field">
              <span>
                <Link2 aria-hidden="true" className="inline-icon" /> Google Maps link (optional)
              </span>
              <input
                value={linkInput}
                onChange={(event) => setLinkInput(event.target.value)}
                placeholder="https://www.google.com/maps/place/..."
                autoComplete="off"
              />
            </label>
            {parsed && linkInput.trim() && (
              <div className={`notice ${parsed.valid ? "" : "notice-warn"}`}>
                {parsed.valid ? (
                  <>
                    <strong>Valid Google Maps link</strong>
                    {parsed.query && <span> · {parsed.query}</span>}
                    {parsed.latitude && parsed.longitude && (
                      <span>
                        {" "}
                        · {parsed.latitude.toFixed(4)}, {parsed.longitude.toFixed(4)}
                      </span>
                    )}
                  </>
                ) : (
                  <span>{parsed.error}</span>
                )}
              </div>
            )}
            <label className="form-field">
              <span>
                <Search aria-hidden="true" className="inline-icon" /> Organization name
              </span>
              <input
                value={nameInput}
                onChange={(event) => setNameInput(event.target.value)}
                placeholder="Or enter the organization name"
                autoComplete="off"
              />
            </label>
            <p className="form-help">
              Google Maps helps you find the organization. ExposeMap builds its profile from
              independently sourced information. No Google business data is copied.
            </p>
            {error && (
              <p role="alert" className="notice notice-error">
                {error}
              </p>
            )}
            <div className="flow-actions">
              <Button variant="outline" type="button" onClick={close}>
                Cancel
              </Button>
              <Button type="submit" disabled={pending || (!linkInput.trim() && !nameInput.trim())}>
                {pending ? "Searching…" : "Search ExposeMap"}
              </Button>
            </div>
          </form>
        )}

        {step === "matching" && (
          <div className="flow-form" style={{ textAlign: "center", padding: "24px 0" }}>
            <Loader2 className="animate-spin" size={32} style={{ margin: "0 auto 12px" }} />
            <p>Checking for existing ExposeMap profiles…</p>
          </div>
        )}

        {step === "confirm" && (
          <div className="flow-form">
            {existingMatches.length > 0 && (
              <div className="notice">
                <strong>Possible existing matches</strong>
                <div className="place-picker" role="list" aria-label="Matching places">
                  {existingMatches.map((candidate) => (
                    <button
                      type="button"
                      key={candidate.id}
                      role="listitem"
                      className="place-picker-item"
                      onClick={() => {
                        setResolvedSlug(candidate.slug);
                        setResultMessage(`Selected existing profile: ${candidate.name}`);
                        setStep("done");
                      }}
                    >
                      <strong>{candidate.name}</strong>
                      <span>
                        {candidate.categoryLabel}
                        {candidate.address ? ` · ${candidate.address}` : ""}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}
            {existingMatches.length === 0 && (
              <p className="form-help">
                No existing ExposeMap profile found. You can create a new one from independently
                sourced information.
              </p>
            )}
            {error && (
              <p role="alert" className="notice notice-error">
                {error}
              </p>
            )}
            <div className="flow-actions">
              <Button variant="outline" type="button" onClick={() => setStep("input")}>
                Back
              </Button>
              <Button type="button" disabled={pending} onClick={() => void handleCreate()}>
                {pending ? "Creating…" : "Create ExposeMap profile"}
              </Button>
            </div>
          </div>
        )}

        {step === "done" && (
          <div className="flow-form">
            <p role="status" className="notice">
              {resultMessage}
            </p>
            {resolvedSlug && (
              <div className="flow-actions">
                <Button type="button" onClick={handleNavigateToPlace}>
                  View profile <ArrowRight />
                </Button>
                <Button variant="outline" type="button" onClick={close}>
                  Close
                </Button>
              </div>
            )}
            {!resolvedSlug && (
              <Button type="button" onClick={close}>
                Close
              </Button>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
