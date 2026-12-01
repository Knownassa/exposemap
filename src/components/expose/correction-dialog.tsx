import { useState } from "react";
import { LockKeyhole, PencilLine } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { useAuth } from "./auth-context";
import { submitCorrectionFn } from "@/api/reviews";
import type { Place } from "@/domain/types";

const FIELDS = [
  ["name", "Place name"],
  ["address", "Address"],
  ["website", "Website"],
  ["category", "Category"],
  ["location", "Map location"],
  ["closed", "Place has closed"],
] as const;

export function CorrectionDialog({
  place,
  open,
  onOpenChange,
}: {
  place: Place;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { viewer, openAuth } = useAuth();
  const [field, setField] = useState<(typeof FIELDS)[number][0]>("address");
  const [suggestedValue, setSuggestedValue] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [pending, setPending] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!viewer) {
      openAuth("sign-in");
      return;
    }
    setPending(true);
    setError("");
    try {
      const result = await submitCorrectionFn({
        data: {
          placeId: place.id,
          field,
          ...(suggestedValue.trim() ? { suggestedValue: suggestedValue.trim() } : {}),
          ...(note.trim() ? { note: note.trim() } : {}),
        },
      });
      if (!result.ok) {
        setError(result.message);
        return;
      }
      setNotice("Correction submitted for moderation. The place page is unchanged until accepted.");
      setSuggestedValue("");
      setNote("");
    } catch {
      setError("Could not submit the correction. Try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="bg-card w-[calc(100%-32px)] rounded-lg sm:max-w-md">
        <DialogTitle>Suggest a correction</DialogTitle>
        <DialogDescription>
          Corrections are reviewed by a moderator before they change the place record.
        </DialogDescription>
        {!viewer ? (
          <div className="flow-form">
            <p className="notice">
              <LockKeyhole size={15} /> Sign in to submit a correction.
            </p>
            <Button onClick={() => openAuth("sign-in")}>Sign in</Button>
          </div>
        ) : (
          <form className="flow-form" onSubmit={submit}>
            <label className="form-field">
              What needs changing?
              <select
                value={field}
                onChange={(event) => setField(event.target.value as typeof field)}
              >
                {FIELDS.map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            {field !== "closed" && (
              <label className="form-field">
                Suggested value
                <input
                  value={suggestedValue}
                  onChange={(event) => setSuggestedValue(event.target.value)}
                  maxLength={500}
                  required
                />
              </label>
            )}
            <label className="form-field">
              Evidence or note (optional)
              <textarea
                value={note}
                onChange={(event) => setNote(event.target.value)}
                maxLength={2000}
              />
            </label>
            {error && (
              <p role="alert" className="notice notice-error">
                {error}
              </p>
            )}
            {notice && (
              <p role="status" className="notice">
                {notice}
              </p>
            )}
            <Button type="submit" disabled={pending}>
              <PencilLine /> {pending ? "Submitting…" : "Submit correction"}
            </Button>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
