import { useState } from "react";
import { LockKeyhole, MapPin, ArrowRight, Star } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { MapView } from "./map-view";
import { categories, places } from "@/data/demo";
import type { Place } from "@/domain/types";
interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  place: Place | null;
}
export function WriteReview({ open, onOpenChange, place }: Props) {
  const [step, setStep] = useState<"place" | "signin" | "preview">("place");
  const [selected, setSelected] = useState<Place | null>(place);
  const [missing, setMissing] = useState(false);
  const [pin, setPin] = useState<[number, number] | null>(null);
  const [name, setName] = useState("");
  const [rating, setRating] = useState(0);
  const [notice, setNotice] = useState("");
  const confirmed = selected ?? place;
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto bg-card sm:max-w-xl w-[calc(100%-32px)] rounded-lg">
        <DialogTitle>
          {step === "place"
            ? "Start with a place"
            : step === "signin"
              ? "Your review. Your privacy."
              : "Anonymous review preview"}
        </DialogTitle>
        <DialogDescription>
          {step === "place"
            ? "Confirm a geographic place before writing a review."
            : "Backend not connected. Nothing here is submitted or saved."}
        </DialogDescription>
        <div className="flow-steps">
          <span className={step === "place" ? "current" : ""}>1. Place</span>
          <span className={step === "signin" ? "current" : ""}>2. Private sign-in</span>
          <span className={step === "preview" ? "current" : ""}>3. Review</span>
        </div>
        {step === "place" && (
          <form
            className="flow-form"
            onSubmit={(e) => {
              e.preventDefault();
              setStep("signin");
            }}
          >
            {!missing ? (
              <>
                <label className="form-field">
                  Select a place
                  <select
                    value={confirmed?.id ?? ""}
                    onChange={(e) =>
                      setSelected(places.find((p) => p.id === e.target.value) ?? null)
                    }
                    required
                  >
                    <option value="">Choose a place</option>
                    {places.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} · Fictional demo
                      </option>
                    ))}
                  </select>
                </label>
                <div className="flow-map">
                  <MapView
                    places={places}
                    selectedId={confirmed?.id ?? null}
                    onSelect={setSelected}
                  />
                </div>
                {confirmed && (
                  <div className="flow-place">
                    <MapPin className="text-primary" />
                    <div>
                      <strong>{confirmed.name}</strong>
                      <p>
                        {confirmed.latitude.toFixed(5)}, {confirmed.longitude.toFixed(5)} ·
                        Fictional, unverified
                      </p>
                    </div>
                  </div>
                )}
                <Button type="button" variant="link" onClick={() => setMissing(true)}>
                  Place missing? Request a place
                </Button>
              </>
            ) : (
              <>
                <div className="notice">
                  Place requests are previews only. Position a pin on the map; no request will be
                  sent.
                </div>
                <div className="flow-map">
                  <MapView
                    places={[]}
                    selectedId={null}
                    onSelect={setSelected}
                    onPin={(lng, lat) => setPin([lng, lat])}
                    requestPin={pin}
                  />
                </div>
                <div className="form-help" role="status">
                  {pin ? `Pin: ${pin[1].toFixed(5)}, ${pin[0].toFixed(5)}` : "No pin selected"}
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
                      onChange={(e) => setPin([pin?.[0] ?? 0, Number(e.target.value)])}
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
                      onChange={(e) => setPin([Number(e.target.value), pin?.[1] ?? 0])}
                    />
                  </label>
                </div>
                <label className="form-field">
                  Place name
                  <input
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    maxLength={160}
                  />
                </label>
                <label className="form-field">
                  Category
                  <select required>
                    {categories.map((c) => (
                      <option key={c}>{c}</option>
                    ))}
                  </select>
                </label>
                <label className="form-field">
                  Independently known website (optional)
                  <input type="url" placeholder="https://" />
                </label>
                <Button variant="link" type="button" onClick={() => setMissing(false)}>
                  Back to existing places
                </Button>
              </>
            )}
            <div className="flow-actions">
              <Button variant="outline" type="button" onClick={() => onOpenChange(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={missing ? !pin || !name.trim() : !confirmed}>
                Confirm {missing ? "request preview" : "place"}
                <ArrowRight />
              </Button>
            </div>
          </form>
        )}
        {step === "signin" && (
          <div className="flow-form">
            <LockKeyhole size={32} className="text-primary" />
            <h3 className="text-lg font-semibold">Private sign-in is required to publish</h3>
            <p className="text-muted-foreground leading-relaxed">
              Your public review will be anonymous. Private authentication is not connected in this
              prototype.
            </p>
            <div className="flow-place">
              <MapPin className="text-primary" />
              <div>
                <strong>{missing ? name : confirmed?.name}</strong>
                <p>
                  {missing ? "Unverified place request preview" : "Fictional demonstration place"}
                </p>
              </div>
            </div>
            <Button disabled>Sign-in not connected</Button>
            <Button variant="outline" onClick={() => setStep("preview")}>
              Preview the anonymous review form
              <ArrowRight />
            </Button>
            <Button variant="link" onClick={() => setStep("place")}>
              Change place
            </Button>
          </div>
        )}
        {step === "preview" && (
          <form
            className="flow-form"
            onSubmit={(e) => {
              e.preventDefault();
              setNotice("Preview checked. Your review has not been submitted or saved.");
            }}
          >
            <div className="notice">
              Form preview only · Non-persistent · Private sign-in required for future publication
            </div>
            <fieldset>
              <legend className="font-semibold text-sm mb-2">Your place rating</legend>
              <div className="flex gap-2">
                {[1, 2, 3, 4, 5].map((n) => (
                  <Button
                    key={n}
                    type="button"
                    variant={rating === n ? "secondary" : "outline"}
                    size="icon"
                    aria-label={`${n} star${n > 1 ? "s" : ""}`}
                    aria-pressed={rating === n}
                    onClick={() => setRating(n)}
                  >
                    <Star className={n <= rating ? "fill-primary text-primary" : ""} />
                  </Button>
                ))}
              </div>
            </fieldset>
            <label className="form-field">
              Review title
              <input
                required
                maxLength={160}
                placeholder="What stands out about your experience?"
              />
            </label>
            <label className="form-field">
              Your firsthand experience
              <textarea
                required
                minLength={20}
                maxLength={5000}
                placeholder="Describe what you personally experienced."
              />
            </label>
            <div className="form-grid">
              <label className="form-field">
                Date of experience
                <input type="date" required />
              </label>
              <label className="form-field">
                Your relationship
                <select required>
                  <option value="">Select relationship</option>
                  <option>Visitor</option>
                  <option>Customer</option>
                  <option>Employee</option>
                  <option>Student</option>
                  <option>Patient</option>
                  <option>Volunteer</option>
                  <option>Other</option>
                </select>
              </label>
            </div>
            <p className="form-help">
              Public author: Anonymous · No personal identity is displayed.
            </p>
            {notice && (
              <p role="status" className="notice">
                {notice}
              </p>
            )}
            <div className="flow-actions">
              <Button variant="outline" type="button" onClick={() => setStep("signin")}>
                Back
              </Button>
              <Button type="submit" disabled={!rating}>
                Check preview
              </Button>
            </div>
            <Button disabled>Publishing unavailable — backend not connected</Button>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
