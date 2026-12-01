import { useMemo, useState } from "react";
import { ArrowRight, LockKeyhole, MapPin, Search, Star } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { MapView } from "./map-view";
import { useAuth } from "./auth-context";
import { CATEGORY_OPTIONS, categoryLabel } from "@/domain/categories";
import type { CategoryId, Place, Review } from "@/domain/types";
import { createReviewFn, submitMissingPlaceFn, updateReviewFn } from "@/api/reviews";

type Step = "place" | "missing" | "review" | "done";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  place: Place | null;
  places: Place[];
  editingReview?: Review | null;
  onSubmitted?: () => void | Promise<void>;
}

const RELATIONSHIPS = [
  "Visitor",
  "Customer",
  "Employee",
  "Student",
  "Patient",
  "Volunteer",
  "Resident",
  "Other",
] as const;

const ratingLabels = ["Very poor", "Poor", "Mixed", "Good", "Excellent"] as const;

type Relationship = (typeof RELATIONSHIPS)[number];

export function WriteReview({
  open,
  onOpenChange,
  place,
  places,
  editingReview,
  onSubmitted,
}: Props) {
  const { viewer, openAuth } = useAuth();
  const [step, setStep] = useState<Step>(editingReview ? "review" : "place");
  const [selected, setSelected] = useState<Place | null>(place);
  const [placeQuery, setPlaceQuery] = useState("");
  const [missing, setMissing] = useState(false);
  const [pin, setPin] = useState<[number, number] | null>(null);
  const [missingName, setMissingName] = useState("");
  const [missingCategory, setMissingCategory] = useState<CategoryId>("other");
  const [missingAddress, setMissingAddress] = useState("");
  const [missingWebsite, setMissingWebsite] = useState("");
  const [missingNote, setMissingNote] = useState("");
  const [rating, setRating] = useState(editingReview?.rating ?? 0);
  const [title, setTitle] = useState(editingReview?.title ?? "");
  const [body, setBody] = useState(editingReview?.body ?? "");
  const [experienceDate, setExperienceDate] = useState(
    editingReview?.experienceDate ?? new Date().toISOString().slice(0, 10),
  );
  const [relationship, setRelationship] = useState<Relationship | "">(
    (editingReview?.relationship as Relationship | undefined) ?? "",
  );
  const [firsthand, setFirsthand] = useState(false);
  const [policy, setPolicy] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [resultMessage, setResultMessage] = useState("");
  const [duplicateNames, setDuplicateNames] = useState<Array<{ name: string; slug: string }>>([]);

  const confirmed = selected ?? place;
  const filteredPlaces = useMemo(() => {
    const query = placeQuery.trim().toLowerCase();
    if (!query) return places.slice(0, 40);
    return places
      .filter((candidate) =>
        `${candidate.name} ${candidate.categoryLabel} ${candidate.address ?? ""} ${candidate.locality ?? ""}`
          .toLowerCase()
          .includes(query),
      )
      .slice(0, 40);
  }, [places, placeQuery]);

  function close() {
    onOpenChange(false);
  }

  async function submitMissing(event: React.FormEvent) {
    event.preventDefault();
    setError("");
    if (!viewer) {
      openAuth("sign-in");
      return;
    }
    if (!pin) {
      setError("Place a pin on the map or enter coordinates.");
      return;
    }
    setPending(true);
    try {
      const result = await submitMissingPlaceFn({
        data: {
          name: missingName,
          categoryId: missingCategory,
          longitude: pin[0],
          latitude: pin[1],
          ...(missingAddress.trim() ? { address: missingAddress.trim() } : {}),
          ...(missingWebsite.trim() ? { website: missingWebsite.trim() } : {}),
          ...(missingNote.trim() ? { note: missingNote.trim() } : {}),
        },
      });
      if (!result.ok) {
        setError(result.message);
        return;
      }
      setDuplicateNames(result.data.duplicates.map(({ name, slug }) => ({ name, slug })));
      setResultMessage("Place request submitted for independent review. It is not published yet.");
      setStep("done");
    } catch {
      setError("Could not submit the place request. Try again.");
    } finally {
      setPending(false);
    }
  }

  async function submitReview(event: React.FormEvent) {
    event.preventDefault();
    setError("");
    if (!viewer) {
      openAuth("sign-in");
      return;
    }
    if (!confirmed) {
      setError("Select a confirmed place first.");
      return;
    }
    if (!rating) {
      setError("Choose a star rating.");
      return;
    }
    if (!relationship) {
      setError("Choose your relationship to the place.");
      return;
    }
    if (!firsthand || !policy) {
      setError("Confirm firsthand experience and the community policy.");
      return;
    }
    setPending(true);
    try {
      const payload = {
        rating,
        title,
        body,
        experienceDate,
        relationship,
        confirmedFirsthand: true as const,
        acceptedPolicy: true as const,
      };
      const result = editingReview
        ? await updateReviewFn({ data: { reviewId: editingReview.id, ...payload } })
        : await createReviewFn({ data: { placeId: confirmed.id, ...payload } });
      if (!result.ok) {
        setError(result.message);
        return;
      }
      const status = result.data.status;
      setResultMessage(
        status === "published"
          ? "Your review is published anonymously under post-moderation. It can be reported and reviewed by moderators."
          : "Your review is held for moderation because it may contain contact details, links or a high-risk allegation. It is not public yet.",
      );
      setStep("done");
      await onSubmitted?.();
    } catch {
      setError("Could not publish the review. Try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto bg-card sm:max-w-xl w-[calc(100%-32px)] rounded-lg max-h-full">
        <DialogTitle>
          {step === "place"
            ? "Start with a confirmed place"
            : step === "missing"
              ? "Request a missing place"
              : step === "review"
                ? editingReview
                  ? "Edit your review"
                  : "Write an anonymous review"
                : "Submitted"}
        </DialogTitle>
        <DialogDescription>
          {step === "done"
            ? "Thank you. Your submission is recorded privately and handled according to the community policy."
            : "Reviews must describe firsthand experience at a confirmed geographic place. Public authors stay anonymous."}
        </DialogDescription>

        <div className="flow-steps" aria-label="Review steps">
          <span className={step === "place" ? "current" : ""}>1. Place</span>
          <span className={step === "review" ? "current" : ""}>2. Review</span>
          <span className={step === "done" ? "current" : ""}>3. Recorded</span>
        </div>

        {step === "place" && (
          <div className="flow-form">
            {!missing ? (
              <>
                <label className="form-field">
                  <span>
                    <Search aria-hidden="true" className="inline-icon" /> Find the place
                  </span>
                  <input
                    value={placeQuery}
                    onChange={(event) => setPlaceQuery(event.target.value)}
                    placeholder="Search the imported directory"
                  />
                </label>
                <div className="place-picker" role="list" aria-label="Matching places">
                  {filteredPlaces.length ? (
                    filteredPlaces.map((candidate) => (
                      <button
                        type="button"
                        key={candidate.id}
                        role="listitem"
                        className={`place-picker-item ${confirmed?.id === candidate.id ? "selected" : ""}`}
                        aria-pressed={confirmed?.id === candidate.id}
                        onClick={() => setSelected(candidate)}
                      >
                        <strong>{candidate.name}</strong>
                        <span>
                          {candidate.categoryLabel}
                          {candidate.address ? ` · ${candidate.address}` : ""}
                        </span>
                      </button>
                    ))
                  ) : (
                    <p className="form-help">No imported place matches that search.</p>
                  )}
                </div>
                {confirmed && (
                  <>
                    <div className="flow-map">
                      <MapView
                        places={[confirmed]}
                        selectedId={confirmed.id}
                        onSelect={setSelected}
                      />
                    </div>
                    <div className="flow-place">
                      <MapPin className="text-primary" />
                      <div>
                        <strong>{confirmed.name}</strong>
                        <p>
                          {confirmed.categoryLabel}
                          {confirmed.address ? ` · ${confirmed.address}` : ""}
                        </p>
                      </div>
                    </div>
                  </>
                )}
                <Button type="button" variant="link" onClick={() => setMissing(true)}>
                  Place missing? Request it with a map pin
                </Button>
                {error && (
                  <p role="alert" className="notice notice-error">
                    {error}
                  </p>
                )}
                <div className="flow-actions">
                  <Button variant="outline" type="button" onClick={close}>
                    Cancel
                  </Button>
                  <Button
                    type="button"
                    disabled={!confirmed}
                    onClick={() => {
                      setStep("review");
                      setError("");
                    }}
                  >
                    Continue <ArrowRight />
                  </Button>
                </div>
              </>
            ) : (
              <form className="flow-form" onSubmit={submitMissing}>
                <p className="notice">
                  Place requests are reviewed before publication. Unknown or duplicate places are
                  rejected or merged.
                </p>
                <div className="flow-map">
                  <MapView
                    places={[]}
                    selectedId={null}
                    onSelect={() => {}}
                    onPin={(lng, lat) => setPin([lng, lat])}
                    requestPin={pin}
                  />
                </div>
                <div className="form-help" role="status">
                  {pin
                    ? `Pinned at ${pin[1].toFixed(5)}, ${pin[0].toFixed(5)}`
                    : "Click the map to place a pin."}
                </div>
                <div className="form-grid">
                  <label className="form-field">
                    Latitude
                    <input
                      type="number"
                      min="-90"
                      max="90"
                      step="any"
                      required
                      value={pin?.[1] ?? ""}
                      onChange={(event) => setPin([pin?.[0] ?? 0, Number(event.target.value)])}
                    />
                  </label>
                  <label className="form-field">
                    Longitude
                    <input
                      type="number"
                      min="-180"
                      max="180"
                      step="any"
                      required
                      value={pin?.[0] ?? ""}
                      onChange={(event) => setPin([Number(event.target.value), pin?.[1] ?? 0])}
                    />
                  </label>
                </div>
                <label className="form-field">
                  Place name
                  <input
                    required
                    value={missingName}
                    onChange={(event) => setMissingName(event.target.value)}
                    maxLength={200}
                  />
                </label>
                <label className="form-field">
                  Category
                  <select
                    value={missingCategory}
                    onChange={(event) => setMissingCategory(event.target.value as CategoryId)}
                  >
                    {CATEGORY_OPTIONS.map((category) => (
                      <option key={category.id} value={category.id}>
                        {category.label}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="form-field">
                  Address (optional)
                  <input
                    value={missingAddress}
                    onChange={(event) => setMissingAddress(event.target.value)}
                    maxLength={300}
                  />
                </label>
                <label className="form-field">
                  Independently known website (optional)
                  <input
                    type="url"
                    placeholder="https://"
                    value={missingWebsite}
                    onChange={(event) => setMissingWebsite(event.target.value)}
                    maxLength={500}
                  />
                </label>
                <label className="form-field">
                  Note for reviewers (optional)
                  <textarea
                    value={missingNote}
                    onChange={(event) => setMissingNote(event.target.value)}
                    maxLength={2000}
                  />
                </label>
                {!viewer && (
                  <p className="notice">
                    <LockKeyhole size={15} /> Sign in is required to submit a place request.
                  </p>
                )}
                {error && (
                  <p role="alert" className="notice notice-error">
                    {error}
                  </p>
                )}
                <div className="flow-actions">
                  <Button variant="link" type="button" onClick={() => setMissing(false)}>
                    Back to existing places
                  </Button>
                  <Button type="submit" disabled={pending || !pin || !missingName.trim()}>
                    {pending ? "Submitting…" : "Submit request"}
                  </Button>
                </div>
              </form>
            )}
          </div>
        )}

        {step === "review" && (
          <form className="flow-form" onSubmit={submitReview} style={{ padding: 0 }}>
            {confirmed ? (
              <div className="flow-place">
                <MapPin className="text-primary" />
                <div>
                  <strong>{confirmed.name}</strong>
                  <p>
                    {confirmed.categoryLabel}
                    {confirmed.address ? ` · ${confirmed.address}` : ""}
                  </p>
                </div>
              </div>
            ) : (
              <p className="notice notice-error">No place selected. Go back and confirm a place.</p>
            )}
            {!viewer && (
              <div className="notice">
                <LockKeyhole size={15} /> Your draft stays on this screen. Sign in to publish; your
                public author name will still be Anonymous.
                <div className="mt-3">
                  <Button type="button" size="sm" onClick={() => openAuth("sign-in")}>
                    Sign in or create account
                  </Button>
                </div>
              </div>
            )}
            <fieldset>
              <legend className="font-semibold text-sm mb-2">Your place rating</legend>
              <div className="rating-selector" role="group" aria-label="Star rating">
                {[1, 2, 3, 4, 5].map((value) => (
                  <button
                    key={value}
                    type="button"
                    className={`rating-star-btn ${rating === value ? "is-selected" : ""} ${value <= rating ? "is-filled" : ""}`}
                    aria-label={`${value} star${value > 1 ? "s" : ""}: ${ratingLabels[value - 1]}`}
                    aria-pressed={rating === value}
                    onClick={() => setRating(value)}
                  >
                    <Star aria-hidden="true" />
                    <span className="rating-star-label">{ratingLabels[value - 1]}</span>
                  </button>
                ))}
              </div>
              {rating > 0 && (
                <p className="form-help" style={{ marginTop: 6 }}>
                  {ratingLabels[rating - 1]}
                </p>
              )}
            </fieldset>
            <label className="form-field">
              Review title
              <input
                required
                minLength={3}
                maxLength={160}
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                placeholder="What stands out about your experience?"
              />
            </label>
            <label className="form-field">
              Your firsthand experience
              <textarea
                required
                minLength={20}
                maxLength={5000}
                value={body}
                onChange={(event) => setBody(event.target.value)}
                placeholder="Describe what you personally experienced. Do not include personal contact details or allegations about named individuals."
              />
            </label>
            <div className="form-grid">
              <label className="form-field">
                Date of experience
                <input
                  type="date"
                  required
                  max={new Date().toISOString().slice(0, 10)}
                  value={experienceDate}
                  onChange={(event) => setExperienceDate(event.target.value)}
                />
              </label>
              <label className="form-field">
                Your relationship
                <select
                  required
                  value={relationship}
                  onChange={(event) => setRelationship(event.target.value as Relationship | "")}
                >
                  <option value="">Select relationship</option>
                  {RELATIONSHIPS.map((item) => (
                    <option key={item}>{item}</option>
                  ))}
                </select>
              </label>
            </div>
            <label className="checkbox-field">
              <input
                type="checkbox"
                checked={firsthand}
                onChange={(event) => setFirsthand(event.target.checked)}
                required
              />
              I confirm this review describes my own firsthand experience.
            </label>
            <label className="checkbox-field">
              <input
                type="checkbox"
                checked={policy}
                onChange={(event) => setPolicy(event.target.checked)}
                required
              />
              I accept the community policy: no harassment, personal information, impersonation or
              fabricated experiences.
            </label>
            <p className="form-help">
              Public author: Anonymous. Moderators and administrators never reveal reviewer identity
              to the reviewed organization.
            </p>
            {error && (
              <p role="alert" className="notice notice-error">
                {error}
              </p>
            )}
            <div className="flow-actions">
              <Button
                variant="outline"
                type="button"
                onClick={() => {
                  if (editingReview) close();
                  else setStep("place");
                }}
              >
                {editingReview ? "Cancel" : "Back"}
              </Button>
              <Button type="submit" disabled={pending || !rating}>
                {pending
                  ? "Saving…"
                  : editingReview
                    ? "Save changes"
                    : viewer
                      ? "Publish anonymously"
                      : "Sign in to publish"}
              </Button>
            </div>
          </form>
        )}

        {step === "done" && (
          <div className="flow-form">
            <p role="status" className="notice">
              {resultMessage}
            </p>
            {duplicateNames.length > 0 && (
              <div className="notice notice-warn">
                <strong>Possible existing places</strong>
                <ul>
                  {duplicateNames.map((duplicate) => (
                    <li key={duplicate.slug}>
                      <a href={`/places/${duplicate.slug}`}>{duplicate.name}</a>
                    </li>
                  ))}
                </ul>
                <p>Moderators will merge duplicates before publishing the new place.</p>
              </div>
            )}
            <Button type="button" onClick={close}>
              Close
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

export function reviewPlaceLabel(place: Pick<Place, "category" | "name">): string {
  return `${place.name} · ${categoryLabel(place.category)}`;
}
