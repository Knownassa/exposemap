import { useState } from "react";
import { Link, useRouter } from "@tanstack/react-router";
import { ArrowLeft, Flag, MapPin, ShieldCheck, Star } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Header } from "./header";
import {
  moderateCorrectionFn,
  moderateMissingPlaceFn,
  moderateReviewFn,
  resolveReportFn,
} from "@/api/reviews";
import type { ModerationQueue } from "@/backend/repositories/reviews";

function ActionForm({
  label,
  onSubmit,
  variant = "outline",
}: {
  label: string;
  onSubmit: (reason: string) => Promise<boolean>;
  variant?: "outline" | "destructive" | "default" | "ghost";
}) {
  const [reason, setReason] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  return (
    <form
      className="moderation-action"
      onSubmit={async (event) => {
        event.preventDefault();
        setPending(true);
        setError("");
        const ok = await onSubmit(reason);
        if (!ok) setError("Action failed. Add a reason and try again.");
        else setReason("");
        setPending(false);
      }}
    >
      <label className="form-field">
        <span className="visually-hidden">{label} reason</span>
        <input
          required
          minLength={3}
          maxLength={500}
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          placeholder="Reason (required, recorded in the audit log)"
          aria-label={`${label} reason`}
        />
      </label>
      {error && (
        <p role="alert" className="notice notice-error">
          {error}
        </p>
      )}
      <Button type="submit" variant={variant} disabled={pending || reason.trim().length < 3}>
        {label}
      </Button>
    </form>
  );
}

export function ModerationPage({
  allowed,
  message,
  queue,
}: {
  allowed: boolean;
  message?: string;
  queue?: ModerationQueue;
}) {
  const router = useRouter();
  const [error, setError] = useState("");

  async function run(operation: () => Promise<{ ok: boolean; message?: string }>) {
    setError("");
    const result = await operation();
    if (!result.ok) {
      setError(result.message ?? "The action could not be completed.");
      return false;
    }
    await router.invalidate();
    return true;
  }

  function reviewAction(
    reviewId: string,
    action: "approve-review" | "remove-review" | "approve-featured" | "revoke-featured",
  ) {
    return (reason: string) => run(() => moderateReviewFn({ data: { reviewId, action, reason } }));
  }

  return (
    <>
      <Header onWrite={() => router.navigate({ to: "/explore" })} />
      <main className="detail-main">
        <Link to="/explore" className="back-link">
          <ArrowLeft size={16} /> Back to explore
        </Link>
        <div className="results-heading">
          <div className="eyebrow">
            <span>
              <ShieldCheck aria-hidden="true" size={14} /> Staff only
            </span>
          </div>
          <h1>Moderation queue</h1>
          <p>Review held content, reports, corrections and featured-headline approvals.</p>
        </div>

        {!allowed ? (
          <div className="notice notice-warn">
            <strong>{message ?? "Moderator access required."}</strong>
            <p>Sign in with a moderator account to use this page.</p>
          </div>
        ) : queue ? (
          <div className="moderation-grid">
            {error && (
              <p role="alert" className="notice notice-error">
                {error}
              </p>
            )}

            <section aria-labelledby="pending-heading">
              <h2 id="pending-heading">Held reviews ({queue.pendingReviews.length})</h2>
              {queue.pendingReviews.length === 0 && <p>No reviews are waiting.</p>}
              {queue.pendingReviews.map((review) => (
                <article key={review.id} className="review-card">
                  <div className="review-byline">
                    <strong>{review.placeName}</strong>
                    <span>{review.rating} / 5</span>
                  </div>
                  <h3>{review.title}</h3>
                  <p className="experience">{review.body}</p>
                  {review.moderationNote && <p className="form-help">{review.moderationNote}</p>}
                  <div className="moderation-actions">
                    <ActionForm
                      label="Approve"
                      onSubmit={reviewAction(review.id, "approve-review")}
                    />
                    <ActionForm
                      label="Remove"
                      variant="destructive"
                      onSubmit={reviewAction(review.id, "remove-review")}
                    />
                  </div>
                </article>
              ))}
            </section>

            <section aria-labelledby="reports-heading">
              <h2 id="reports-heading">Open reports ({queue.openReports.length})</h2>
              {queue.openReports.length === 0 && <p>No open reports.</p>}
              {queue.openReports.map((report) => (
                <article key={report.id} className="review-card">
                  <div className="review-byline">
                    <strong>
                      <Flag size={15} aria-hidden="true" /> {report.reviewTitle}
                    </strong>
                    <span>{report.placeName}</span>
                  </div>
                  <p>
                    Reason: <strong>{report.reason}</strong>
                  </p>
                  {report.details && <p className="experience">{report.details}</p>}
                  <div className="moderation-actions">
                    <ActionForm
                      label="Resolve"
                      onSubmit={(note) =>
                        run(() =>
                          resolveReportFn({
                            data: { reportId: report.id, resolution: "resolved", note },
                          }),
                        )
                      }
                    />
                    <ActionForm
                      label="Dismiss"
                      variant="ghost"
                      onSubmit={(note) =>
                        run(() =>
                          resolveReportFn({
                            data: { reportId: report.id, resolution: "dismissed", note },
                          }),
                        )
                      }
                    />
                  </div>
                </article>
              ))}
            </section>

            <section aria-labelledby="places-heading">
              <h2 id="places-heading">Missing places ({queue.missingPlaces.length})</h2>
              {queue.missingPlaces.length === 0 && <p>No open place requests.</p>}
              {queue.missingPlaces.map((place) => (
                <article key={place.id} className="review-card">
                  <div className="review-byline">
                    <strong>{place.name}</strong>
                    <span>{place.categoryId}</span>
                  </div>
                  <p>
                    <MapPin size={15} aria-hidden="true" /> {place.latitude.toFixed(5)},{" "}
                    {place.longitude.toFixed(5)}
                  </p>
                  {place.address && <p>{place.address}</p>}
                  {place.website && (
                    <p>
                      <a href={place.website} target="_blank" rel="noreferrer">
                        {place.website}
                      </a>
                    </p>
                  )}
                  {place.note && <p className="experience">{place.note}</p>}
                  <div className="moderation-actions">
                    <ActionForm
                      label="Accept as new place"
                      onSubmit={(reason) =>
                        run(() =>
                          moderateMissingPlaceFn({
                            data: { requestId: place.id, action: "accept", reason },
                          }),
                        )
                      }
                    />
                    <ActionForm
                      label="Reject"
                      variant="destructive"
                      onSubmit={(reason) =>
                        run(() =>
                          moderateMissingPlaceFn({
                            data: { requestId: place.id, action: "reject", reason },
                          }),
                        )
                      }
                    />
                  </div>
                </article>
              ))}
            </section>

            <section aria-labelledby="corrections-heading">
              <h2 id="corrections-heading">Corrections ({queue.corrections.length})</h2>
              {queue.corrections.length === 0 && <p>No open corrections.</p>}
              {queue.corrections.map((correction) => (
                <article key={correction.id} className="review-card">
                  <div className="review-byline">
                    <strong>{correction.placeName}</strong>
                    <span>{correction.field}</span>
                  </div>
                  {correction.suggestedValue && <p>Suggested: {correction.suggestedValue}</p>}
                  {correction.note && <p className="experience">{correction.note}</p>}
                  <div className="moderation-actions">
                    <ActionForm
                      label="Accept"
                      onSubmit={(reason) =>
                        run(() =>
                          moderateCorrectionFn({
                            data: { correctionId: correction.id, action: "accept", reason },
                          }),
                        )
                      }
                    />
                    <ActionForm
                      label="Reject"
                      variant="destructive"
                      onSubmit={(reason) =>
                        run(() =>
                          moderateCorrectionFn({
                            data: { correctionId: correction.id, action: "reject", reason },
                          }),
                        )
                      }
                    />
                  </div>
                </article>
              ))}
            </section>

            <section aria-labelledby="featured-heading">
              <h2 id="featured-heading">
                <Star size={18} aria-hidden="true" /> Featured headline candidates (
                {queue.highVoteReviews.length})
              </h2>
              <p className="form-help">
                Only reviews with at least 101 eligible upvotes and an 80% upvote ratio are listed.
                Approval is a separate moderation decision.
              </p>
              {queue.highVoteReviews.length === 0 && <p>No candidates yet.</p>}
              {queue.highVoteReviews.map((review) => (
                <article key={review.id} className="review-card">
                  <div className="review-byline">
                    <strong>{review.title}</strong>
                    <span>{review.placeName}</span>
                  </div>
                  <p>
                    {review.upvotes} upvotes · {review.downvotes} downvotes
                  </p>
                  <div className="moderation-actions">
                    <ActionForm
                      label="Approve headline"
                      onSubmit={reviewAction(review.id, "approve-featured")}
                    />
                    <ActionForm
                      label="Revoke"
                      variant="ghost"
                      onSubmit={reviewAction(review.id, "revoke-featured")}
                    />
                  </div>
                </article>
              ))}
            </section>
          </div>
        ) : (
          <p role="status">Loading the moderation queue…</p>
        )}
      </main>
    </>
  );
}
