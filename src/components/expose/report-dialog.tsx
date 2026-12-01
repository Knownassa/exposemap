import { useState } from "react";
import { Flag, LockKeyhole } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { useAuth } from "./auth-context";
import { reportReviewFn } from "@/api/reviews";
import type { Review } from "@/domain/types";

const REASONS = [
  ["not-firsthand", "Not a firsthand experience"],
  ["personal-information", "Contains personal information"],
  ["harassment", "Harassment or abuse"],
  ["spam", "Spam or advertising"],
  ["impersonation", "Impersonation"],
  ["coordinated-voting", "Coordinated voting"],
  ["other", "Something else"],
] as const;

export function ReportDialog({
  review,
  open,
  onOpenChange,
}: {
  review: Review | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { viewer, openAuth } = useAuth();
  const [reason, setReason] = useState("");
  const [details, setDetails] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [pending, setPending] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!review) return;
    if (!viewer) {
      openAuth("sign-in");
      return;
    }
    setPending(true);
    setError("");
    try {
      const result = await reportReviewFn({
        data: {
          reviewId: review.id,
          reason: reason as (typeof REASONS)[number][0],
          ...(details.trim() ? { details: details.trim() } : {}),
        },
      });
      if (!result.ok) {
        setError(result.message);
        return;
      }
      setNotice(
        "Report received. A moderator will review it. Your identity is not shown to the reviewer.",
      );
      setReason("");
      setDetails("");
    } catch {
      setError("Could not send the report. Try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="bg-card w-[calc(100%-32px)] rounded-lg sm:max-w-md">
        <DialogTitle>Report a review</DialogTitle>
        <DialogDescription>
          Reports are private. The reviewer never sees who reported them.
        </DialogDescription>
        {!viewer ? (
          <div className="flow-form">
            <p className="notice">
              <LockKeyhole size={15} /> Sign in to report a review. This prevents duplicate and
              coordinated reports.
            </p>
            <Button onClick={() => openAuth("sign-in")}>Sign in to report</Button>
          </div>
        ) : (
          <form className="flow-form" onSubmit={submit}>
            <label className="form-field">
              Reason
              <select required value={reason} onChange={(event) => setReason(event.target.value)}>
                <option value="">Choose a reason</option>
                {REASONS.map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <label className="form-field">
              Additional context (optional)
              <textarea
                value={details}
                onChange={(event) => setDetails(event.target.value)}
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
            <Button type="submit" disabled={pending || !reason}>
              <Flag /> {pending ? "Sending…" : "Send report"}
            </Button>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
