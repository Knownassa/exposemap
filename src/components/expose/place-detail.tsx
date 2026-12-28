import { useEffect, useMemo, useState } from "react";
import { Link, useRouter } from "@tanstack/react-router";
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  ArrowUpRight,
  ExternalLink,
  Flag,
  MapPin,
  PencilLine,
  Share2,
  ShieldCheck,
  Star,
  Trash2,
  UserRound,
} from "lucide-react";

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
import { MarkerIcon } from "./marker-icon";
import { ReportDialog } from "./report-dialog";
import { CorrectionDialog } from "./correction-dialog";
import { useAuth } from "./auth-context";
import { useLiveReviews } from "./use-live-reviews";
import type { Place, Review, ReviewStatus, Viewer } from "@/domain/types";
import type { ReviewSort } from "@/domain/reviews";
import { sortReviews } from "@/domain/reviews";
import { calculateReputationStats, classifyReputationStats } from "@/domain/reputation";
import { googleMapsPlaceUrl } from "@/lib/external-search";
import { deleteReviewFn, voteFn } from "@/api/reviews";
import { calculateReputationTimeline } from "@/domain/reputation";
import { Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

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

function sentimentOf(rating: number): { key: "positive" | "mixed" | "negative"; label: string } {
  if (rating >= 4) return { key: "positive", label: "Positive experience" };
  if (rating === 3) return { key: "mixed", label: "Mixed experience" };
  return { key: "negative", label: "Negative experience" };
}

function Stars({ value }: { value: number }) {
  return (
    <div className="review-stars" aria-label={`${value} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((star) => (
        <Star key={star} className={star <= value ? "fill-primary" : ""} aria-hidden="true" />
      ))}
    </div>
  );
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
  const [shareStatus, setShareStatus] = useState("");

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

  async function sharePlace() {
    const url = typeof window !== "undefined" ? window.location.href : "";
    try {
      if (typeof navigator !== "undefined" && navigator.share) {
        await navigator.share({ title: place.name, url });
        return;
      }
      await navigator.clipboard.writeText(url);
      setShareStatus("Link copied to the clipboard.");
    } catch {
      setShareStatus("Could not copy the link. You can copy it from the address bar.");
    }
  }

  const stats = useMemo(() => calculateReputationStats(reviews), [reviews]);
  const { classification, tokens } = useMemo(() => classifyReputationStats(stats), [stats]);
  const timeline = useMemo(() => calculateReputationTimeline(reviews), [reviews]);
  const ratingCount = stats.totalReviews;
  const average = stats.averageRating;

  const reputationLabel =
    classification === "very-poor"
      ? "Very poor"
      : classification.charAt(0).toUpperCase() + classification.slice(1);

  const reputationStyle = {
    "--rep-accent": tokens.accent,
    "--rep-surface": tokens.tintedSurface,
    "--rep-border": `${tokens.accent}55`,
  } as React.CSSProperties;

  return (
    <div className="place-page">
      <Header onWrite={() => setWriting(true)} />
      <main className="place-main" style={reputationStyle}>
        <Link to="/explore" className="back-link">
          <ArrowLeft size={15} aria-hidden="true" />
          Back to explore
        </Link>

        <header className="place-hero">
          <div className="hero-grid">
            <div>
              <p className="place-eyebrow">
                <MarkerIcon category={place.category} size={14} />
                {place.categoryLabel}
                {place.source.provider === "openstreetmap" ? " · OpenStreetMap" : ""}
              </p>
              <h1>{place.name}</h1>
              <p className="place-sub">
                <span>
                  <MapPin aria-hidden="true" />
                  {place.address ?? place.locality ?? "Address unavailable"}
                  {place.postcode ? `, ${place.postcode}` : ""}
                </span>
                {place.website && (
                  <span>
                    <ArrowUpRight aria-hidden="true" />
                    <a href={place.website} target="_blank" rel="noopener noreferrer">
                      Official website
                    </a>
                  </span>
                )}
                {place.organizationName && <span>{place.organizationName}</span>}
              </p>

              <div className="rating-block">
                {average !== null ? (
                  <>
                    <span className="rating-figure">{average.toFixed(1)}</span>
                    <div className="rating-caption">
                      <Stars value={Math.round(average)} />
                      <strong style={{ marginTop: 4 }}>{reputationLabel} reputation</strong>
                      <span>
                        {ratingCount} published {ratingCount === 1 ? "review" : "reviews"}
                      </span>
                    </div>
                  </>
                ) : (
                  <div className="rating-caption">
                    <strong>No published reviews yet</strong>
                    <span>Be the first to share a firsthand experience.</span>
                  </div>
                )}
              </div>

              <div className="hero-actions">
                <button type="button" className="btn btn-accent" onClick={() => setWriting(true)}>
                  <PencilLine aria-hidden="true" />
                  Write a review
                </button>
                <button type="button" className="btn" onClick={() => void sharePlace()}>
                  <Share2 aria-hidden="true" />
                  Share
                </button>
                <a href="#location" className="btn btn-ghost">
                  <MapPin aria-hidden="true" />
                  View on map
                </a>
                <a
                  href={
                    place.googleMapsUrl ??
                    googleMapsPlaceUrl(place.name, place.address ?? place.locality)
                  }
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn btn-ghost"
                >
                  <ExternalLink aria-hidden="true" />
                  Google Maps
                </a>
                {isModerator && (
                  <Link to="/moderation" className="btn btn-ghost">
                    <ShieldCheck aria-hidden="true" />
                    Moderation
                  </Link>
                )}
              </div>
            </div>

            <section className="rep-summary" aria-label="Reputation summary">
              <div className="rep-summary-top">
                <span className="rep-pill">
                  <Star aria-hidden="true" />
                  {classification === "insufficient" ? "Limited feedback" : reputationLabel}
                </span>
                <span className="subtle-label">
                  {ratingCount > 0 ? `${ratingCount} reviews` : "No reviews"}
                </span>
              </div>

              {ratingCount > 0 ? (
                <>
                  <div className="dist" aria-label="Rating distribution">
                    {[5, 4, 3, 2, 1].map((star) => {
                      const count = stats.ratingDistribution[star] ?? 0;
                      const percent = ratingCount ? (count / ratingCount) * 100 : 0;
                      return (
                        <div className="dist-row" key={star}>
                          <span>{star}</span>
                          <span
                            className="dist-track"
                            role="img"
                            aria-label={`${count} of ${ratingCount} reviews rated ${star} stars`}
                          >
                            <span className="dist-fill" style={{ width: `${percent}%` }} />
                          </span>
                          <span style={{ textAlign: "right" }}>{count}</span>
                        </div>
                      );
                    })}
                  </div>

                  {timeline.length > 1 && (
                    <div className="rep-timeline" aria-label="Reputation over time">
                      <p className="subtle-label" style={{ marginBottom: 6 }}>
                        Reputation over time
                      </p>
                      <div style={{ width: "100%", height: 120 }}>
                        <ResponsiveContainer>
                          <LineChart
                            data={timeline}
                            margin={{ top: 4, right: 4, bottom: 4, left: 4 }}
                          >
                            <XAxis dataKey="date" hide />
                            <YAxis domain={[1, 5]} hide />
                            <Tooltip
                              formatter={(value: number) => value.toFixed(2)}
                              labelFormatter={(label: string) => label}
                            />
                            <Line
                              type="monotone"
                              dataKey="average"
                              stroke="var(--rep-accent)"
                              strokeWidth={2}
                              dot={{ r: 2 }}
                            />
                          </LineChart>
                        </ResponsiveContainer>
                      </div>
                    </div>
                  )}

                  <div className="rep-share">
                    <div className="rep-share-bar" aria-hidden="true">
                      <span
                        style={{
                          width: `${stats.positivePercentage}%`,
                          background: "var(--positive)",
                        }}
                      />
                      <span
                        style={{ width: `${stats.mixedPercentage}%`, background: "var(--mixed)" }}
                      />
                      <span
                        style={{
                          width: `${stats.negativePercentage}%`,
                          background: "var(--negative)",
                        }}
                      />
                    </div>
                    <div className="rep-legend">
                      <span>
                        <i style={{ background: "var(--positive)" }} />
                        {Math.round(stats.positivePercentage)}% positive
                      </span>
                      <span>
                        <i style={{ background: "var(--mixed)" }} />
                        {Math.round(stats.mixedPercentage)}% mixed
                      </span>
                      <span>
                        <i style={{ background: "var(--negative)" }} />
                        {Math.round(stats.negativePercentage)}% negative
                      </span>
                    </div>
                  </div>
                </>
              ) : (
                <p className="form-help">
                  Ratings appear once genuine published reviews exist. We never display a fabricated
                  score or an artificial number of reviews.
                </p>
              )}

              {classification === "insufficient" && ratingCount > 0 && (
                <p className="form-help">
                  Fewer than five published reviews. The score is shown without a strong place-wide
                  reputation colour.
                </p>
              )}
            </section>
          </div>
        </header>

        <nav className="section-nav" aria-label="Place sections">
          <a href="#overview">Overview</a>
          <a href="#reviews">Reviews {ratingCount > 0 ? `(${ratingCount})` : ""}</a>
          <a href="#about">About</a>
          <a href="#location">Location</a>
        </nav>

        <div className="place-grid">
          <div>
            <section id="overview" className="place-section" aria-labelledby="overview-heading">
              <div className="section-head">
                <h2 id="overview-heading">Community overview</h2>
                <p>Anonymous, firsthand accounts</p>
              </div>

              {data.pendingReview && (
                <div className="notice notice-warn">
                  <strong>Your review is held for moderation.</strong>
                  <p style={{ marginTop: 4 }}>{data.pendingReview.title}</p>
                  <button
                    type="button"
                    className="btn btn-sm"
                    style={{ marginTop: 8 }}
                    onClick={() => {
                      setEditingReview(data.pendingReview);
                      setWriting(true);
                    }}
                  >
                    Edit pending review
                  </button>
                </div>
              )}

              {data.featuredReview && (
                <article className="featured-review" aria-labelledby="featured-heading">
                  <div className="eyebrow">Featured community review</div>
                  <h2 id="featured-heading">{data.featuredReview.title}</h2>
                  <Stars value={data.featuredReview.rating} />
                  <p className="experience" style={{ marginTop: 10 }}>
                    {data.featuredReview.body}
                  </p>
                  <p className="form-help" style={{ marginTop: 10 }}>
                    Anonymous reviewer opinion · {data.featuredReview.upvotes} eligible upvotes ·
                    Moderator-approved headline. Not an established fact.
                  </p>
                </article>
              )}

              {ratingCount === 0 && !data.featuredReview && (
                <p className="form-help" style={{ marginTop: 6 }}>
                  No published reviews yet. Reviews are published anonymously and describe personal
                  experience only.
                </p>
              )}
            </section>

            <section
              id="reviews"
              className="place-section"
              aria-labelledby="reviews-heading"
              style={{ marginTop: 26 }}
            >
              <div className="review-toolbar">
                <h2 id="reviews-heading">Reviews</h2>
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
              <p className="form-help">
                Helpful ranking uses the Wilson lower bound with vote count and ratio. Place ratings
                are independent of review votes.
              </p>
              {voteError && (
                <p role="alert" className="notice notice-error" style={{ marginTop: 10 }}>
                  {voteError}
                </p>
              )}

              {visibleReviews.length ? (
                visibleReviews.map((review) => {
                  const sentiment = sentimentOf(review.rating);
                  return (
                    <article key={review.id} className="review-card" data-sentiment={sentiment.key}>
                      <div className="review-byline">
                        <div className="anonymous-avatar">
                          <UserRound aria-hidden="true" />
                          <span>
                            <strong>
                              {review.isOwn ? "Your review · Anonymous" : "Anonymous"}
                            </strong>
                            <br />
                            Authenticated account · identity never published
                          </span>
                        </div>
                        <time dateTime={review.publishedAt}>{formatDate(review.publishedAt)}</time>
                      </div>
                      <Stars value={review.rating} />
                      <p className="sentiment-tag">{sentiment.label}</p>
                      <h3>{review.title}</h3>
                      <p className="experience">{review.body}</p>
                      <p className="experience-meta">
                        Experience: {formatDate(review.experienceDate)} · {review.relationship}
                        {review.featuredApproved ? " · Headline approved" : ""}
                      </p>
                      <div className="vote-row">
                        <button
                          type="button"
                          className={`btn btn-sm ${review.viewerVote === 1 ? "vote-active" : ""}`}
                          aria-label={`Upvote ${review.title}`}
                          aria-pressed={review.viewerVote === 1}
                          disabled={!viewer || review.isOwn || votingId === review.id}
                          onClick={() => void vote(review, 1)}
                        >
                          <ArrowUp aria-hidden="true" />
                          {review.upvotes}
                        </button>
                        <button
                          type="button"
                          className={`btn btn-sm ${review.viewerVote === -1 ? "vote-active" : ""}`}
                          aria-label={`Downvote ${review.title}`}
                          aria-pressed={review.viewerVote === -1}
                          disabled={!viewer || review.isOwn || votingId === review.id}
                          onClick={() => void vote(review, -1)}
                        >
                          <ArrowDown aria-hidden="true" />
                          {review.downvotes}
                        </button>
                        {review.isOwn ? (
                          <>
                            <button
                              type="button"
                              className="btn btn-sm btn-ghost"
                              onClick={() => {
                                setEditingReview(review);
                                setWriting(true);
                              }}
                            >
                              <PencilLine aria-hidden="true" /> Edit
                            </button>
                            <button
                              type="button"
                              className="btn btn-sm btn-ghost report"
                              onClick={() => setDeleteTarget(review)}
                            >
                              <Trash2 aria-hidden="true" /> Delete
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            className="btn btn-sm btn-ghost report"
                            onClick={() => {
                              if (!viewer) {
                                openAuth("sign-in");
                                return;
                              }
                              setReportReview(review);
                            }}
                          >
                            <Flag aria-hidden="true" /> Report
                          </button>
                        )}
                      </div>
                    </article>
                  );
                })
              ) : (
                <div className="empty-state">
                  <h2>{reviews.length ? "No reviews with this rating" : "No reviews yet"}</h2>
                  <p>
                    {reviews.length
                      ? "Try another rating filter."
                      : "Be the first to describe a firsthand experience at this place."}
                  </p>
                  {reviews.length > 0 ? (
                    <button type="button" className="btn btn-sm" onClick={() => setFilter("all")}>
                      Show all ratings
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="btn btn-sm btn-accent"
                      onClick={() => setWriting(true)}
                    >
                      Write the first review
                    </button>
                  )}
                </div>
              )}
            </section>

            <section
              id="about"
              className="place-section"
              aria-labelledby="about-heading"
              style={{ marginTop: 26 }}
            >
              <div className="section-head">
                <h2 id="about-heading">About this place</h2>
              </div>
              <div className="aside-card">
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
                  {place.organizationName && (
                    <div>
                      <dt>Organization</dt>
                      <dd>{place.organizationName}</dd>
                    </div>
                  )}
                  <div>
                    <dt>Verification</dt>
                    <dd>{place.verification}</dd>
                  </div>
                  <div>
                    <dt>Source</dt>
                    <dd>
                      {place.source.provider === "openstreetmap"
                        ? "OpenStreetMap import"
                        : "Community submission"}
                    </dd>
                  </div>
                  {place.source.license && (
                    <div>
                      <dt>License</dt>
                      <dd>{place.source.license}</dd>
                    </div>
                  )}
                </dl>
                <p className="aside-note">
                  {place.source.provider === "openstreetmap"
                    ? "Imported from OpenStreetMap. Location and tags are community-mapped, not independently verified by ExposeMap."
                    : "Added by the ExposeMap community. Not independently verified by ExposeMap."}
                </p>
                <button type="button" className="btn btn-sm" onClick={() => setCorrecting(true)}>
                  <PencilLine aria-hidden="true" />
                  Suggest a correction
                </button>
                {place.source.provider === "openstreetmap" && place.source.externalId && (
                  <a
                    href={`https://www.openstreetmap.org/${place.source.externalId}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn btn-sm btn-ghost"
                  >
                    <ExternalLink aria-hidden="true" />
                    View on OpenStreetMap
                  </a>
                )}
              </div>
            </section>
          </div>

          <aside className="detail-aside" aria-label="Place information">
            <div className="aside-card" id="location">
              <h2>Location</h2>
              <div className="detail-map">
                <MapView places={[place]} selectedId={place.id} onSelect={() => {}} />
              </div>
              <dl className="place-facts" style={{ marginTop: 12 }}>
                <div>
                  <dt>Coordinates</dt>
                  <dd>
                    {place.latitude.toFixed(5)}, {place.longitude.toFixed(5)}
                  </dd>
                </div>
                <div>
                  <dt>Website</dt>
                  <dd>
                    {place.website ? (
                      <a href={place.website} target="_blank" rel="noopener noreferrer">
                        {place.website}
                      </a>
                    ) : (
                      "No website recorded"
                    )}
                  </dd>
                </div>
              </dl>
            </div>

            <div className="aside-card">
              <h2>Community trust</h2>
              <p className="aside-note" style={{ marginTop: 0 }}>
                Reviews are anonymous opinions from authenticated accounts. They are not statements
                of fact by ExposeMap.
              </p>
              {place.source.attribution && (
                <p className="aside-note" style={{ marginTop: 8 }}>
                  {place.source.attribution}
                </p>
              )}
            </div>
          </aside>
        </div>
        <p className="visually-hidden" role="status" aria-live="polite">
          {shareStatus}
        </p>
      </main>

      <div className="place-actionbar">
        <button type="button" className="btn" onClick={() => void sharePlace()}>
          <Share2 aria-hidden="true" />
          Share
        </button>
        <button type="button" className="btn btn-accent" onClick={() => setWriting(true)}>
          <PencilLine aria-hidden="true" />
          Write review
        </button>
      </div>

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
    </div>
  );
}

export type { ReviewStatus };
