import { useEffect, useMemo, useState } from "react";
import { Link, useRouter } from "@tanstack/react-router";
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Flag,
  MapPin,
  PencilLine,
  ShieldCheck,
  Star,
  Trash2,
  UserRound,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Header } from "./header";
import { WriteReview } from "./write-review";
import { MapView } from "./map-view";
import { ReportDialog } from "./report-dialog";
import { CorrectionDialog } from "./correction-dialog";
import { useAuth } from "./auth-context";
import { useLiveReviews } from "./use-live-reviews";
import type { Place, Review, ReviewStatus, Viewer } from "@/domain/types";
import type { ReviewSort } from "@/domain/reviews";
import { sortReviews } from "@/domain/reviews";
import { calculateReputationStats, classifyReputation, REPUTATION_TOKENS } from "@/domain/reputation";
import { deleteReviewFn, voteFn } from "@/api/reviews";

export interface PlacePageData {
  place: Place;
  reviews: Review[];
  pendingReview: Review | null;
  featuredReview: Review | null;
  viewer: Viewer | null;
  canModerate: boolean;
}

function formatDate(value: string): string {
  const date = new Date(`${value.slice(0, 10)}T00:00:00Z`);
  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleDateString("en-GB", { year: "numeric", month: "short", day: "numeric" });
}

export function PlaceDetail({ data }: { data: PlacePageData }) {
  const router = useRouter();
  const { viewer, openAuth, isModerator } = useAuth();
  const place = data.place;
  useLiveReviews(place.id);
  const [reviews, setReviews] = useState(data.reviews);
  const [writing, setWriting] = useState(false);
  const [editingReview, setEditingReview] = useState<Review | null>(null);
  const [sort, setSort] = useState<ReviewSort>("helpful");
  const [filter, setFilter] = useState("all");
  const [reportReview, setReportReview] = useState<Review | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Review | null>(null);
  const [correcting, setCorrecting] = useState(false);
  const [voteError, setVoteError] = useState("");
  const [deleteError, setDeleteError] = useState("");
  const [votingId, setVotingId] = useState<string | null>(null);

  useEffect(() => {
    setReviews(data.reviews);
  }, [data.reviews]);

  const visibleReviews = useMemo(
    () =>
      sortReviews(
        reviews.filter((review) => filter === "all" || review.rating === Number(filter)),
        sort,
      ),
    [reviews, filter, sort],
  );

  async function vote(review: Review, direction: -1 | 1) {
    if (!viewer) {
      openAuth("sign-in");
      return;
    }
    if (review.isOwn) {
      setVoteError("You cannot vote on your own review.");
      return;
    }
    setVoteError("");
    setVotingId(review.id);
    const nextDirection = review.viewerVote === direction ? 0 : direction;
    try {
      const result = await voteFn({ data: { reviewId: review.id, direction: nextDirection } });
      if (!result.ok) {
        setVoteError(result.message);
        return;
      }
      setReviews((current) =>
        current.map((item) =>
          item.id === review.id
            ? {
                ...item,
                upvotes: result.data.upvotes,
                downvotes: result.data.downvotes,
                viewerVote: result.data.viewerVote,
              }
            : item,
        ),
      );
    } catch {
      setVoteError("Could not save the vote. Try again.");
    } finally {
      setVotingId(null);
    }
  }

  async function removeReview() {
    if (!deleteTarget) return;
    setDeleteError("");
    const result = await deleteReviewFn({ data: { reviewId: deleteTarget.id } });
    if (!result.ok) {
      setDeleteError(result.message);
      return;
    }
    setDeleteTarget(null);
    await router.invalidate();
  }

  const reputationStats = useMemo(() => calculateReputationStats(reviews), [reviews]);
  const { classification: reputationClassification } = useMemo(
    () => classifyReputation(place, { minReviewsForPlaceTheme: 5, excellentThreshold: 4.5, goodThreshold: 3.5, mixedThreshold: 2.5, poorThreshold: 2.0, veryPoorThreshold: 1.0 }),
    [place],
  );
  const reputationTokens = REPUTATION_TOKENS[reputationClassification];
  const ratingCount = reviews.length;
  const average =
    ratingCount > 0 ? reviews.reduce((sum, review) => sum + review.rating, 0) / ratingCount : null;

  return (
    <>
      <Header onWrite={() => setWriting(true)} />
      <main className="detail-main">
        <Link to="/explore" className="back-link">
          <ArrowLeft size={16} />
          Back to explore
        </Link>
        <div className="detail-layout">
          <section>
            <div className="place-heading" style={{ borderColor: reputationTokens.accent }}>
              <div className="eyebrow" style={{ color: reputationTokens.accent }}>
                {place.categoryLabel}
                {place.source.provider === "openstreetmap" ? " · OpenStreetMap import" : ""}
              </div>
              <h1>{place.name}</h1>
              <p className="text-muted-foreground">
                {place.address ? `${place.address} · ` : ""}
                {place.locality ?? "Address unavailable"}
              </p>
              <div className="rating-line">
                {average !== null ? (
                  <>
                    <Star style={{ color: reputationTokens.accent, fill: reputationTokens.accent }} />
                    <strong className="text-xl" style={{ color: reputationTokens.accent }}>
                      {average.toFixed(1)}
                    </strong>
                    <span className="rating-count">
                      out of 5 · {ratingCount} published {ratingCount === 1 ? "review" : "reviews"}
                    </span>
                  </>
                ) : (
                  <span>No published ratings yet</span>
                )}
              </div>
              <div className="heading-actions">
                <Button onClick={() => setWriting(true)}>
                  <PencilLine />
                  Write a review
                </Button>
                {isModerator && (
                  <Button variant="outline" asChild>
                    <Link to="/moderation">
                      <ShieldCheck />
                      Moderation
                    </Link>
                  </Button>
                )}
              </div>
            </div>

            <div className="reputation-summary mt-4" style={{ backgroundColor: reputationTokens.tintedSurface, borderColor: reputationTokens.accent, borderWidth: "1px", borderStyle: "solid", borderRadius: "16px", padding: "16px" }}>
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium" style={{ color: reputationTokens.accent }}>
                    {reputationClassification === "insufficient"
                      ? "Limited feedback"
                      : reputationClassification.charAt(0).toUpperCase() + reputationClassification.slice(1)}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {reputationStats.totalReviews > 0
                      ? `${reputationStats.positivePercentage.toFixed(0)}% positive · ${reputationStats.mixedPercentage.toFixed(0)}% mixed · ${reputationStats.negativePercentage.toFixed(0)}% negative`
                      : "No published reviews yet"}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-2xl font-bold" style={{ color: reputationTokens.accent }}>
                    {average !== null ? average.toFixed(1) : "—"}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {ratingCount} review{ratingCount !== 1 ? "s" : ""}
                  </p>
                </div>
              </div>
              {reputationStats.totalReviews > 0 && (
                <div className="mt-3 space-y-1">
                  {[5, 4, 3, 2, 1].map((star) => {
                    const count = reputationStats.ratingDistribution[star] ?? 0;
                    const pct = reputationStats.totalReviews > 0 ? (count / reputationStats.totalReviews) * 100 : 0;
                    return (
                      <div key={star} className="flex items-center gap-2 text-xs">
                        <span className="w-3">{star}</span>
                        <div className="flex-1 h-1.5 rounded-full bg-secondary overflow-hidden">
                          <div
                            className="h-full rounded-full"
                            style={{ width: `${pct}%`, backgroundColor: reputationTokens.accent }}
                          />
                        </div>
                        <span className="w-8 text-right text-muted-foreground">{count}</span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {data.pendingReview && (
              <div className="notice notice-warn mt-6">
                <strong>Your review is held for moderation.</strong>
                <p>{data.pendingReview.title}</p>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setEditingReview(data.pendingReview);
                    setWriting(true);
                  }}
                >
                  Edit pending review
                </Button>
              </div>
            )}

            {data.featuredReview && (
              <article className="featured-review" aria-labelledby="featured-heading">
                <div className="eyebrow">Featured community review</div>
                <h2 id="featured-heading">{data.featuredReview.title}</h2>
                <div
                  className="review-stars"
                  aria-label={`${data.featuredReview.rating} out of 5 stars`}
                >
                  {[1, 2, 3, 4, 5].map((value) => (
                    <Star
                      key={value}
                      className={
                        value <= data.featuredReview!.rating
                          ? "fill-primary"
                          : "text-muted-foreground"
                      }
                    />
                  ))}
                </div>
                <p className="experience">{data.featuredReview.body}</p>
                <p className="form-help">
                  Anonymous reviewer opinion · {data.featuredReview.upvotes} eligible upvotes ·
                  Moderator-approved headline. Not an established fact.
                </p>
              </article>
            )}

            <div className="review-toolbar">
              <h2>Independent reviews</h2>
              <select
                aria-label="Sort reviews"
                value={sort}
                onChange={(event) => setSort(event.target.value as ReviewSort)}
              >
                <option value="helpful">Most helpful</option>
                <option value="newest">Newest first</option>
                <option value="highest">Highest rating</option>
                <option value="lowest">Lowest rating</option>
              </select>
              <select
                aria-label="Filter review rating"
                value={filter}
                onChange={(event) => setFilter(event.target.value)}
              >
                <option value="all">All ratings</option>
                {[5, 4, 3, 2, 1].map((value) => (
                  <option key={value} value={value}>
                    {value} stars
                  </option>
                ))}
              </select>
            </div>
            <p className="form-help mt-4">
              Helpful ranking uses the Wilson lower bound with vote count and ratio. Place ratings
              are separate from review votes.
            </p>
            {voteError && (
              <p role="alert" className="notice notice-error mt-4">
                {voteError}
              </p>
            )}

            {visibleReviews.length ? (
              visibleReviews.map((review) => (
                <article key={review.id} className="review-card">
                  <div className="review-byline">
                    <div className="anonymous-avatar">
                      <UserRound />
                      <span>
                        <strong className="text-foreground">
                          {review.isOwn ? "Your review · Anonymous" : "Anonymous"}
                        </strong>
                        <br />
                        Verified account · Private identity
                      </span>
                    </div>
                    <time dateTime={review.publishedAt}>{formatDate(review.publishedAt)}</time>
                  </div>
                  <div className="review-stars" aria-label={`${review.rating} out of 5 stars`}>
                    {[1, 2, 3, 4, 5].map((value) => (
                      <Star
                        key={value}
                        className={
                          value <= review.rating ? "fill-primary" : "text-muted-foreground"
                        }
                      />
                    ))}
                  </div>
                  <h3>{review.title}</h3>
                  <p className="experience">{review.body}</p>
                  <p className="experience-meta">
                    Experience: {formatDate(review.experienceDate)} · {review.relationship}
                    {review.featuredApproved ? " · Headline approved" : ""}
                  </p>
                  <div className="vote-row">
                    <Button
                      variant="outline"
                      className={review.viewerVote === 1 ? "vote-active" : ""}
                      aria-label={`Upvote ${review.title}`}
                      aria-pressed={review.viewerVote === 1}
                      disabled={!viewer || review.isOwn || votingId === review.id}
                      onClick={() => void vote(review, 1)}
                    >
                      <ArrowUp />
                      {review.upvotes}
                    </Button>
                    <Button
                      variant="outline"
                      className={review.viewerVote === -1 ? "vote-active" : ""}
                      aria-label={`Downvote ${review.title}`}
                      aria-pressed={review.viewerVote === -1}
                      disabled={!viewer || review.isOwn || votingId === review.id}
                      onClick={() => void vote(review, -1)}
                    >
                      <ArrowDown />
                      {review.downvotes}
                    </Button>
                    {review.isOwn ? (
                      <>
                        <Button
                          variant="ghost"
                          onClick={() => {
                            setEditingReview(review);
                            setWriting(true);
                          }}
                        >
                          <PencilLine /> Edit
                        </Button>
                        <Button
                          variant="ghost"
                          className="report"
                          onClick={() => setDeleteTarget(review)}
                        >
                          <Trash2 /> Delete
                        </Button>
                      </>
                    ) : (
                      <Button
                        variant="ghost"
                        className="report"
                        onClick={() => {
                          if (!viewer) {
                            openAuth("sign-in");
                            return;
                          }
                          setReportReview(review);
                        }}
                      >
                        <Flag /> Report
                      </Button>
                    )}
                  </div>
                </article>
              ))
            ) : (
              <div className="empty-state">
                <h2>{reviews.length ? "No reviews with this rating" : "No reviews yet"}</h2>
                <p>
                  {reviews.length
                    ? "Try another rating filter."
                    : "Be the first to describe a firsthand experience at this place."}
                </p>
                {reviews.length > 0 ? (
                  <Button variant="outline" onClick={() => setFilter("all")}>
                    Show all ratings
                  </Button>
                ) : (
                  <Button onClick={() => setWriting(true)}>Write the first review</Button>
                )}
              </div>
            )}
          </section>

          <aside className="detail-aside" aria-label="Place information">
            <div className="detail-map">
              <MapView places={[place]} selectedId={place.id} onSelect={() => {}} />
            </div>
            <h2>Place information</h2>
            <dl className="place-facts">
              <div>
                <dt>Category</dt>
                <dd>{place.categoryLabel}</dd>
              </div>
              <div>
                <dt>Locality</dt>
                <dd>{place.locality ?? "Not recorded"}</dd>
              </div>
              <div>
                <dt>Address</dt>
                <dd>{place.address ?? "No address recorded"}</dd>
              </div>
              <div>
                <dt>Coordinates</dt>
                <dd>
                  {place.latitude.toFixed(6)}, {place.longitude.toFixed(6)}
                </dd>
              </div>
              <div>
                <dt>Website</dt>
                <dd>
                  {place.website ? (
                    <a
                      href={place.website}
                      rel="noopener noreferrer"
                      target="_blank"
                      className="text-primary"
                    >
                      {place.website}
                    </a>
                  ) : (
                    "No website recorded"
                  )}
                </dd>
              </div>
              {place.organizationName && (
                <div>
                  <dt>Organization</dt>
                  <dd>{place.organizationName}</dd>
                </div>
              )}
            </dl>
            <Button variant="outline" className="mt-4" onClick={() => setCorrecting(true)}>
              <PencilLine /> Suggest a correction
            </Button>
            <h2>Source & verification</h2>
            <p className="text-sm leading-relaxed text-muted-foreground">
              {place.source.provider === "openstreetmap"
                ? "Imported from OpenStreetMap. Location and tags are community-mapped, not independently verified by ExposeMap."
                : "Submitted through the ExposeMap community process and accepted by a moderator."}
            </p>
            <dl className="place-facts">
              <div>
                <dt>Verification</dt>
                <dd>{place.verification}</dd>
              </div>
              {place.source.provider === "openstreetmap" && (
                <>
                  <div>
                    <dt>License</dt>
                    <dd>{place.source.license ?? "ODbL-1.0"}</dd>
                  </div>
                  <div>
                    <dt>Attribution</dt>
                    <dd>{place.source.attribution ?? "© OpenStreetMap contributors"}</dd>
                  </div>
                  {place.source.url && (
                    <div>
                      <dt>Source record</dt>
                      <dd>
                        <a
                          href={place.source.url}
                          target="_blank"
                          rel="noreferrer"
                          className="text-primary"
                        >
                          View on OpenStreetMap
                        </a>
                      </dd>
                    </div>
                  )}
                </>
              )}
            </dl>
            <div className="notice mt-6">
              Reviews are anonymous opinions from verified accounts. They are not statements of fact
              by ExposeMap.
            </div>
          </aside>
        </div>
      </main>

      <WriteReview
        key={`${writing}-${editingReview?.id ?? "new"}`}
        open={writing}
        onOpenChange={(open) => {
          setWriting(open);
          if (!open) setEditingReview(null);
        }}
        place={place}
        places={[place]}
        editingReview={editingReview}
        onSubmitted={async () => {
          await router.invalidate();
        }}
      />
      <ReportDialog
        review={reportReview}
        open={reportReview !== null}
        onOpenChange={(open) => {
          if (!open) setReportReview(null);
        }}
      />
      <CorrectionDialog place={place} open={correcting} onOpenChange={setCorrecting} />
      <AlertDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => {
          if (!open) {
            setDeleteTarget(null);
            setDeleteError("");
          }
        }}
      >
        <AlertDialogContent className="bg-card">
          <AlertDialogHeader>
            <AlertDialogTitle>Delete your review?</AlertDialogTitle>
            <AlertDialogDescription>
              The review will be removed from the public page. Moderation records may retain the
              action without your identity.
            </AlertDialogDescription>
          </AlertDialogHeader>
          {deleteError && (
            <p role="alert" className="notice notice-error">
              {deleteError}
            </p>
          )}
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => void removeReview()}>Delete review</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

export type { ReviewStatus };
