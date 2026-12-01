import { useState } from "react";
import { Link } from "@tanstack/react-router";
import {
  ArrowLeft,
  ArrowUp,
  ArrowDown,
  Flag,
  UserRound,
  Star,
  MapPin,
  PencilLine,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Header } from "./header";
import { WriteReview } from "./write-review";
import { MapView } from "./map-view";
import { places, reviews } from "@/data/demo";
import { placeRating, voteCounts, wilsonLowerBound } from "@/domain/reviews";
import type { Review } from "@/domain/types";
export function PlaceDetail({ slug }: { slug: string }) {
  const place = places.find((p) => p.slug === slug);
  const [writing, setWriting] = useState(false);
  const [sort, setSort] = useState("helpful");
  const [filter, setFilter] = useState("all");
  const [votes, setVotes] = useState<Record<string, -1 | 0 | 1>>({});
  const [report, setReport] = useState<string | null>(null);
  const [reportNotice, setReportNotice] = useState(false);
  if (!place)
    return (
      <>
        <Header onWrite={() => setWriting(true)} />
        <main className="empty-state">
          <MapPin size={32} />
          <h1>Place unavailable</h1>
          <p>
            This prototype has no live place records. The fictional place may not exist in this
            preview.
          </p>
          <Button asChild>
            <Link to="/explore">Back to explore</Link>
          </Button>
        </main>
        <WriteReview key={String(writing)} open={writing} onOpenChange={setWriting} place={null} />
      </>
    );
  const placeReviews = reviews.filter(
    (r) => r.placeId === place.id && r.moderation === "published",
  );
  const rating = placeRating(placeReviews);
  function score(r: Review) {
    const counts = voteCounts(r, votes[r.id] ?? 0);
    return wilsonLowerBound(counts.up, counts.down);
  }
  const shown = placeReviews
    .filter((r) => filter === "all" || r.rating === Number(filter))
    .sort((a, b) =>
      sort === "newest"
        ? b.publishedAt.localeCompare(a.publishedAt)
        : sort === "highest"
          ? b.rating - a.rating
          : sort === "lowest"
            ? a.rating - b.rating
            : score(b) - score(a),
    );
  function vote(id: string, direction: -1 | 1) {
    setVotes((previous) => ({ ...previous, [id]: previous[id] === direction ? 0 : direction }));
  }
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
            <div className="place-heading">
              <div className="eyebrow">Fictional demonstration place</div>
              <h1>{place.name}</h1>
              <p className="text-muted-foreground">{place.category}</p>
              <div className="rating-line">
                {rating.average !== null ? (
                  <>
                    <Star />
                    <strong className="text-xl">{rating.average.toFixed(1)}</strong>
                    <span className="rating-count">
                      out of 5 · {rating.count} fictional reviews
                    </span>
                  </>
                ) : (
                  <span>No ratings yet</span>
                )}
              </div>
              <Button className="mt-6" onClick={() => setWriting(true)}>
                <PencilLine />
                Write a review
              </Button>
            </div>
            <div className="review-toolbar">
              <h2>Independent reviews</h2>
              <select
                aria-label="Sort reviews"
                value={sort}
                onChange={(e) => setSort(e.target.value)}
              >
                <option value="helpful">Most helpful</option>
                <option value="newest">Newest first</option>
                <option value="highest">Highest rating</option>
                <option value="lowest">Lowest rating</option>
              </select>
              <select
                aria-label="Filter review rating"
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
              >
                <option value="all">All ratings</option>
                {[5, 4, 3, 2, 1].map((n) => (
                  <option key={n} value={n}>
                    {n} stars
                  </option>
                ))}
              </select>
            </div>
            <p className="form-help mt-4">
              Fictional reviews · Votes are non-persistent · Helpful ranking uses the Wilson lower
              bound
            </p>
            {shown.length ? (
              shown.map((review) => {
                const counts = voteCounts(review, votes[review.id] ?? 0);
                return (
                  <article key={review.id} className="review-card">
                    <div className="review-byline">
                      <div className="anonymous-avatar">
                        <UserRound />
                        <span>
                          <strong className="text-foreground">Anonymous</strong>
                          <br />
                          Fictional contributor
                        </span>
                      </div>
                      <time dateTime={review.publishedAt}>{review.publishedAt}</time>
                    </div>
                    <div className="review-stars" aria-label={`${review.rating} out of 5 stars`}>
                      {[1, 2, 3, 4, 5].map((n) => (
                        <Star
                          key={n}
                          className={n <= review.rating ? "fill-primary" : "text-muted-foreground"}
                        />
                      ))}
                    </div>
                    <h3>{review.title}</h3>
                    <p className="experience">{review.experience}</p>
                    <p className="experience-meta">
                      Experience: {review.experienceDate} · {review.relationship}
                    </p>
                    <div className="vote-row">
                      <Button
                        variant="outline"
                        className={votes[review.id] === 1 ? "vote-active" : ""}
                        aria-label={`Upvote ${review.title}`}
                        aria-pressed={votes[review.id] === 1}
                        onClick={() => vote(review.id, 1)}
                      >
                        <ArrowUp />
                        {counts.up}
                      </Button>
                      <Button
                        variant="outline"
                        className={votes[review.id] === -1 ? "vote-active" : ""}
                        aria-label={`Downvote ${review.title}`}
                        aria-pressed={votes[review.id] === -1}
                        onClick={() => vote(review.id, -1)}
                      >
                        <ArrowDown />
                        {counts.down}
                      </Button>
                      <Button
                        variant="ghost"
                        className="report"
                        onClick={() => {
                          setReport(review.id);
                          setReportNotice(false);
                        }}
                      >
                        <Flag />
                        Report
                      </Button>
                    </div>
                  </article>
                );
              })
            ) : (
              <div className="empty-state">
                <h2>{placeReviews.length ? "No reviews with this rating" : "No reviews yet"}</h2>
                <p>
                  {placeReviews.length
                    ? "Try another rating filter."
                    : "There are no independent reviews for this fictional place."}
                </p>
                {placeReviews.length > 0 && (
                  <Button variant="outline" onClick={() => setFilter("all")}>
                    Show all ratings
                  </Button>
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
                <dt>Location</dt>
                <dd>{place.locality}</dd>
              </div>
              <div>
                <dt>Coordinates · Illustrative</dt>
                <dd>
                  {place.latitude.toFixed(5)}, {place.longitude.toFixed(5)}
                </dd>
              </div>
              <div>
                <dt>Address</dt>
                <dd>{place.address ?? "Address not available"}</dd>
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
                    "No independently known website"
                  )}
                </dd>
              </div>
            </dl>
            <h2>Source & verification</h2>
            <p className="text-sm leading-relaxed text-muted-foreground">
              Development-only fictional fixture. Not an imported place, a verified organization, or
              an account of a real business.
            </p>
            <div className="notice mt-6">
              Unverified · No real-world claims
              <br />
              No live publication or sign-in.
            </div>
          </aside>
        </div>
      </main>
      <WriteReview key={String(writing)} open={writing} onOpenChange={setWriting} place={place} />
      <Dialog
        open={report !== null}
        onOpenChange={(open) => {
          if (!open) setReport(null);
        }}
      >
        <DialogContent className="bg-card w-[calc(100%-32px)] rounded-lg">
          <DialogTitle>Report review — preview</DialogTitle>
          <DialogDescription>
            No report will be sent. Moderation is not connected.
          </DialogDescription>
          <form
            className="flow-form"
            onSubmit={(e) => {
              e.preventDefault();
              setReportNotice(true);
            }}
          >
            <label className="form-field">
              Reason
              <select required>
                <option value="">Choose a reason</option>
                <option>Not a firsthand experience</option>
                <option>Personal information</option>
                <option>Abusive or harmful content</option>
                <option>Other</option>
              </select>
            </label>
            <label className="form-field">
              Additional context (optional)
              <textarea />
            </label>
            {reportNotice && (
              <p role="status" className="notice">
                Report preview checked. Nothing was submitted or saved.
              </p>
            )}
            <Button type="submit">Check report preview</Button>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
