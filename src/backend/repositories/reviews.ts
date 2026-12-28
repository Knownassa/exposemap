import { DomainError } from "@/domain/errors";
import { assessReviewRisk } from "@/domain/moderation";
import { DEFAULT_FEATURED_POLICY, isFeaturedEligible } from "@/domain/reviews";
import type { FeaturedReviewPolicy, Review, ReviewStatus } from "@/domain/types";
import { query, withTransaction } from "../db";
import { serverEnv } from "../env";

interface ReviewRow {
  id: string;
  place_id: string;
  rating: number;
  title: string;
  body: string;
  experience_date: Date | string;
  relationship: string;
  status: ReviewStatus;
  featured_approved: boolean;
  upvote_count: number;
  downvote_count: number;
  published_at: Date | string;
  viewer_vote: number | null;
  is_own: boolean;
  issue_type: string | null;
}

const REVIEW_SELECT = `
  select r.id, r.place_id, r.rating, r.title, r.body, r.experience_date, r.relationship,
         r.issue_type, r.status, r.featured_approved, r.upvote_count, r.downvote_count,
         coalesce(r.published_at, r.created_at) as published_at,
         coalesce(v.direction, 0) as viewer_vote,
         coalesce(r.author_id = $2::uuid, false) as is_own
    from reviews r
    left join review_votes v on v.review_id = r.id and v.user_id = $2::uuid
`;

function isoDate(value: Date | string): string {
  return value instanceof Date ? value.toISOString().slice(0, 10) : String(value).slice(0, 10);
}

function isoTimestamp(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

function mapReview(row: ReviewRow): Review {
  return {
    id: row.id,
    placeId: row.place_id,
    rating: Number(row.rating),
    title: row.title,
    body: row.body,
    experienceDate: isoDate(row.experience_date),
    relationship: row.relationship,
    publishedAt: isoTimestamp(row.published_at),
    upvotes: Number(row.upvote_count),
    downvotes: Number(row.downvote_count),
    status: row.status,
    featuredApproved: row.featured_approved,
    viewerVote: row.viewer_vote === 1 ? 1 : row.viewer_vote === -1 ? -1 : 0,
    isOwn: row.is_own,
    issueType: row.issue_type,
  };
}

export class ReviewAlreadyExistsError extends DomainError {
  constructor() {
    super("You already have an active review for this place.");
    this.name = "ReviewAlreadyExistsError";
  }
}

export async function getPlaceReviews(placeId: string, viewerId: string | null): Promise<Review[]> {
  const result = await query<ReviewRow>(
    `${REVIEW_SELECT}
     where r.place_id = $1 and r.status = 'published'
     order by r.published_at desc nulls last, r.created_at desc`,
    [placeId, viewerId],
  );
  return result.rows.map(mapReview);
}

export async function getViewerPendingReview(
  placeId: string,
  viewerId: string | null,
): Promise<Review | null> {
  if (!viewerId) return null;
  const result = await query<ReviewRow>(
    `${REVIEW_SELECT}
     where r.place_id = $1 and r.author_id = $2::uuid and r.status = 'pending'
     order by r.created_at desc limit 1`,
    [placeId, viewerId],
  );
  return result.rows[0] ? mapReview(result.rows[0]) : null;
}

export async function createReview(input: {
  placeId: string;
  authorId: string;
  rating: number;
  title: string;
  body: string;
  experienceDate: string;
  relationship: string;
  issueType?: string | null;
}): Promise<{ id: string; status: ReviewStatus }> {
  const assessment = assessReviewRisk(input);
  try {
    return await withTransaction(async (client) => {
      const result = await client.query<{ id: string; status: ReviewStatus }>(
        `insert into reviews (
           place_id, author_id, rating, title, body, experience_date, relationship,
           status, moderation_note, published_at, issue_type
         ) values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
         returning id, status`,
        [
          input.placeId,
          input.authorId,
          input.rating,
          input.title.trim(),
          input.body.trim(),
          input.experienceDate,
          input.relationship,
          assessment.status,
          assessment.note,
          assessment.status === "published" ? new Date() : null,
          input.issueType ?? null,
        ],
      );
      const review = result.rows[0]!;
      await client.query(
        `insert into review_revisions (review_id, title, body, rating, edited_by)
         values ($1, $2, $3, $4, $5)`,
        [review.id, input.title.trim(), input.body.trim(), input.rating, input.authorId],
      );
      await client.query(
        `insert into audit_log (actor_user_id, action, target_type, target_id, metadata)
         values ($1, 'review.create', 'review', $2, $3::jsonb)`,
        [
          input.authorId,
          review.id,
          JSON.stringify({ status: review.status, reasons: assessment.reasons }),
        ],
      );
      return review;
    });
  } catch (error) {
    if ((error as { code?: string }).code === "23505") throw new ReviewAlreadyExistsError();
    throw error;
  }
}

export async function updateReview(input: {
  reviewId: string;
  authorId: string;
  rating: number;
  title: string;
  body: string;
  experienceDate: string;
  relationship: string;
  /** Left out: keep the review's current issue. `null`: clear it. */
  issueType?: string | null;
}): Promise<{ status: ReviewStatus }> {
  return withTransaction(async (client) => {
    const existing = await client.query<{
      author_id: string;
      status: ReviewStatus;
      issue_type: string | null;
    }>(
      "select author_id, status, issue_type from reviews where id = $1 for update",
      [input.reviewId],
    );
    const review = existing.rows[0];
    if (!review) throw new DomainError("Review not found.");
    if (review.author_id !== input.authorId)
      throw new DomainError("You can only edit your own review.");
    if (review.status === "removed") throw new DomainError("A removed review cannot be edited.");

    const issueType = input.issueType === undefined ? review.issue_type : input.issueType;
    const assessment = assessReviewRisk({ title: input.title, body: input.body, issueType });
    const status: ReviewStatus = assessment.status;
    await client.query(
      `update reviews set
         rating = $2, title = $3, body = $4, experience_date = $5, relationship = $6,
         status = $7, moderation_note = $8, issue_type = $9,
         featured_approved = false, featured_approved_by = null, featured_approved_at = null,
         published_at = case when $7 = 'published' then coalesce(published_at, now()) else null end
       where id = $1`,
      [
        input.reviewId,
        input.rating,
        input.title.trim(),
        input.body.trim(),
        input.experienceDate,
        input.relationship,
        status,
        assessment.note,
        issueType,
      ],
    );
    await client.query(
      `insert into review_revisions (review_id, title, body, rating, edited_by)
       values ($1, $2, $3, $4, $5)`,
      [input.reviewId, input.title.trim(), input.body.trim(), input.rating, input.authorId],
    );
    await client.query(
      `insert into audit_log (actor_user_id, action, target_type, target_id, metadata)
       values ($1, 'review.update', 'review', $2, $3::jsonb)`,
      [input.authorId, input.reviewId, JSON.stringify({ status })],
    );
    return { status };
  });
}

export async function deleteOwnReview(reviewId: string, authorId: string): Promise<boolean> {
  const result = await query(
    `update reviews set status = 'removed', featured_approved = false,
            moderation_note = 'Removed by author', published_at = null
      where id = $1 and author_id = $2 and status in ('pending', 'published')`,
    [reviewId, authorId],
  );
  if (result.rowCount) {
    await query(
      `insert into audit_log (actor_user_id, action, target_type, target_id)
       values ($1, 'review.delete-own', 'review', $2)`,
      [authorId, reviewId],
    );
  }
  return Boolean(result.rowCount);
}

export async function voteOnReview(input: {
  reviewId: string;
  userId: string;
  direction: -1 | 0 | 1;
}): Promise<{ upvotes: number; downvotes: number; viewerVote: -1 | 0 | 1 }> {
  return withTransaction(async (client) => {
    const reviewResult = await client.query<{
      author_id: string;
      status: ReviewStatus;
    }>("select author_id, status from reviews where id = $1 for update", [input.reviewId]);
    const review = reviewResult.rows[0];
    if (!review) throw new DomainError("Review not found.");
    if (review.status !== "published")
      throw new DomainError("Only published reviews can be voted on.");
    if (review.author_id === input.userId)
      throw new DomainError("You cannot vote on your own review.");

    if (input.direction === 0) {
      await client.query("delete from review_votes where review_id = $1 and user_id = $2", [
        input.reviewId,
        input.userId,
      ]);
    } else {
      await client.query(
        `insert into review_votes (review_id, user_id, direction)
         values ($1, $2, $3)
         on conflict (review_id, user_id)
         do update set direction = excluded.direction`,
        [input.reviewId, input.userId, input.direction],
      );
    }
    const counts = await client.query<{ upvote_count: number; downvote_count: number }>(
      "select upvote_count, downvote_count from reviews where id = $1",
      [input.reviewId],
    );
    return {
      upvotes: Number(counts.rows[0]!.upvote_count),
      downvotes: Number(counts.rows[0]!.downvote_count),
      viewerVote: input.direction,
    };
  });
}

export async function reportReview(input: {
  reviewId: string;
  reporterId: string;
  reason: string;
  details?: string;
}): Promise<{ id: string }> {
  const review = await query<{ author_id: string; status: ReviewStatus }>(
    "select author_id, status from reviews where id = $1",
    [input.reviewId],
  );
  const row = review.rows[0];
  if (!row || row.status !== "published")
    throw new DomainError("Review is not available for reporting.");
  if (row.author_id === input.reporterId)
    throw new DomainError("You cannot report your own review.");
  try {
    const result = await query<{ id: string }>(
      `insert into review_reports (review_id, reporter_user_id, reason, details)
       values ($1, $2, $3, $4) returning id`,
      [input.reviewId, input.reporterId, input.reason, input.details?.trim() || null],
    );
    await query(
      `insert into audit_log (actor_user_id, action, target_type, target_id, metadata)
       values ($1, 'review.report', 'review', $2, $3::jsonb)`,
      [
        input.reporterId,
        input.reviewId,
        JSON.stringify({ reportId: result.rows[0]!.id, reason: input.reason }),
      ],
    );
    return { id: result.rows[0]!.id };
  } catch (error) {
    if ((error as { code?: string }).code === "23505") {
      throw new DomainError("You already have an open report for this review.");
    }
    throw error;
  }
}

export async function getFeaturedPolicy(): Promise<FeaturedReviewPolicy> {
  const result = await query<{ value: Partial<FeaturedReviewPolicy> }>(
    "select value from app_settings where key = 'featured_review'",
  );
  const saved = result.rows[0]?.value ?? {};
  const upvotes = Number(saved.minUpvotes ?? serverEnv.featured.minUpvotes);
  const ratio = Number(saved.minRatio ?? serverEnv.featured.minRatio);
  return {
    minUpvotes:
      Number.isSafeInteger(upvotes) && upvotes >= 101
        ? upvotes
        : DEFAULT_FEATURED_POLICY.minUpvotes,
    minRatio: ratio >= 0.8 && ratio <= 1 ? ratio : DEFAULT_FEATURED_POLICY.minRatio,
    requireModerationApproval: true,
  };
}

export interface ModerationQueue {
  pendingReviews: Array<{
    id: string;
    placeName: string;
    placeSlug: string;
    title: string;
    body: string;
    rating: number;
    createdAt: string;
    moderationNote: string | null;
    issueType: string | null;
  }>;
  openReports: Array<{
    id: string;
    reviewId: string;
    reviewTitle: string;
    placeName: string;
    placeSlug: string;
    reason: string;
    details: string | null;
    createdAt: string;
  }>;
  missingPlaces: Array<{
    id: string;
    name: string;
    categoryId: string;
    latitude: number;
    longitude: number;
    website: string | null;
    address: string | null;
    note: string | null;
    createdAt: string;
  }>;
  corrections: Array<{
    id: string;
    placeName: string;
    placeSlug: string;
    field: string;
    suggestedValue: string | null;
    note: string | null;
    createdAt: string;
  }>;
  highVoteReviews: Array<{
    id: string;
    placeName: string;
    placeSlug: string;
    title: string;
    upvotes: number;
    downvotes: number;
  }>;
}

export async function getModerationQueue(): Promise<ModerationQueue> {
  const [pending, reports, missing, corrections, highVotes] = await Promise.all([
    query<{
      id: string;
      place_name: string;
      place_slug: string;
      title: string;
      body: string;
      rating: number;
      created_at: Date;
      moderation_note: string | null;
      issue_type: string | null;
    }>(
      `select r.id, p.name as place_name, p.slug as place_slug, r.title, r.body, r.rating,
              r.created_at, r.moderation_note, r.issue_type
         from reviews r join places p on p.id = r.place_id
        where r.status = 'pending'
        order by r.created_at asc`,
    ),
    query<{
      id: string;
      review_id: string;
      review_title: string;
      place_name: string;
      place_slug: string;
      reason: string;
      details: string | null;
      created_at: Date;
    }>(
      `select rr.id, rr.review_id, r.title as review_title, p.name as place_name,
              p.slug as place_slug, rr.reason, rr.details, rr.created_at
         from review_reports rr
         join reviews r on r.id = rr.review_id
         join places p on p.id = r.place_id
        where rr.status = 'open'
        order by rr.created_at asc`,
    ),
    query<{
      id: string;
      name: string;
      category_id: string;
      latitude: number;
      longitude: number;
      website: string | null;
      address: string | null;
      note: string | null;
      created_at: Date;
    }>(
      `select id, name, category_id, latitude, longitude, website, address, note, created_at
         from missing_place_requests where status = 'open' order by created_at asc`,
    ),
    query<{
      id: string;
      place_name: string;
      place_slug: string;
      field: string;
      suggested_value: string | null;
      note: string | null;
      created_at: Date;
    }>(
      `select pc.id, p.name as place_name, p.slug as place_slug, pc.field,
              pc.suggested_value, pc.note, pc.created_at
         from place_corrections pc join places p on p.id = pc.place_id
        where pc.status = 'open' order by pc.created_at asc`,
    ),
    query<{
      id: string;
      place_name: string;
      place_slug: string;
      title: string;
      upvote_count: number;
      downvote_count: number;
    }>(
      `select r.id, p.name as place_name, p.slug as place_slug, r.title,
              r.upvote_count, r.downvote_count
         from reviews r join places p on p.id = r.place_id
        where r.status = 'published' and r.featured_approved = false and r.upvote_count >= 101
        order by r.upvote_count desc limit 25`,
    ),
  ]);

  return {
    pendingReviews: pending.rows.map((row) => ({
      id: row.id,
      placeName: row.place_name,
      placeSlug: row.place_slug,
      title: row.title,
      body: row.body,
      rating: row.rating,
      createdAt: isoTimestamp(row.created_at),
      moderationNote: row.moderation_note,
      issueType: row.issue_type,
    })),
    openReports: reports.rows.map((row) => ({
      id: row.id,
      reviewId: row.review_id,
      reviewTitle: row.review_title,
      placeName: row.place_name,
      placeSlug: row.place_slug,
      reason: row.reason,
      details: row.details,
      createdAt: isoTimestamp(row.created_at),
    })),
    missingPlaces: missing.rows.map((row) => ({
      id: row.id,
      name: row.name,
      categoryId: row.category_id,
      latitude: Number(row.latitude),
      longitude: Number(row.longitude),
      website: row.website,
      address: row.address,
      note: row.note,
      createdAt: isoTimestamp(row.created_at),
    })),
    corrections: corrections.rows.map((row) => ({
      id: row.id,
      placeName: row.place_name,
      placeSlug: row.place_slug,
      field: row.field,
      suggestedValue: row.suggested_value,
      note: row.note,
      createdAt: isoTimestamp(row.created_at),
    })),
    highVoteReviews: highVotes.rows.map((row) => ({
      id: row.id,
      placeName: row.place_name,
      placeSlug: row.place_slug,
      title: row.title,
      upvotes: Number(row.upvote_count),
      downvotes: Number(row.downvote_count),
    })),
  };
}

export async function moderateReview(input: {
  moderatorId: string;
  reviewId: string;
  action:
    "approve-review" | "remove-review" | "restore-review" | "approve-featured" | "revoke-featured";
  reason: string;
}): Promise<void> {
  const policy = input.action === "approve-featured" ? await getFeaturedPolicy() : null;
  await withTransaction(async (client) => {
    const review = await client.query<
      Pick<ReviewRow, "status" | "title" | "upvote_count" | "downvote_count">
    >("select status, title, upvote_count, downvote_count from reviews where id = $1 for update", [
      input.reviewId,
    ]);
    const row = review.rows[0];
    if (!row) throw new DomainError("Review not found.");
    if (
      policy &&
      !isFeaturedEligible(
        {
          status: row.status,
          title: row.title,
          upvotes: row.upvote_count,
          downvotes: row.downvote_count,
          featuredApproved: true,
        },
        policy,
      )
    ) {
      throw new DomainError(
        `Featured headlines need a published review with at least ${policy.minUpvotes} upvotes and a ${policy.minRatio * 100}% upvote ratio.`,
      );
    }
    switch (input.action) {
      case "approve-review":
      case "restore-review":
        await client.query(
          `update reviews set status = 'published', published_at = coalesce(published_at, now()),
                  moderation_approved_by = $2, moderation_approved_at = now(),
                  moderation_note = $3
            where id = $1`,
          [input.reviewId, input.moderatorId, input.reason],
        );
        break;
      case "remove-review":
        await client.query(
          `update reviews set status = 'removed', featured_approved = false,
                  moderation_note = $2, published_at = null
            where id = $1`,
          [input.reviewId, input.reason],
        );
        break;
      case "approve-featured":
        await client.query(
          `update reviews set featured_approved = true, featured_approved_by = $2,
                  featured_approved_at = now()
            where id = $1 and status = 'published'`,
          [input.reviewId, input.moderatorId],
        );
        break;
      case "revoke-featured":
        await client.query(
          `update reviews set featured_approved = false, featured_approved_by = null,
                  featured_approved_at = null
            where id = $1`,
          [input.reviewId],
        );
        break;
    }
    await client.query(
      `insert into moderation_actions (moderator_id, target_type, target_id, action, reason)
       values ($1, 'review', $2, $3, $4)`,
      [input.moderatorId, input.reviewId, input.action, input.reason],
    );
    await client.query(
      `insert into audit_log (actor_user_id, action, target_type, target_id, metadata)
       values ($1, $2, 'review', $3, $4::jsonb)`,
      [
        input.moderatorId,
        `moderation.${input.action}`,
        input.reviewId,
        JSON.stringify({ reason: input.reason }),
      ],
    );
  });
}

export async function resolveReport(input: {
  moderatorId: string;
  reportId: string;
  resolution: "resolved" | "dismissed";
  note: string;
}): Promise<void> {
  await withTransaction(async (client) => {
    const result = await client.query(
      `update review_reports set status = $2, resolution_note = $3, resolved_by = $4,
              resolved_at = now()
        where id = $1 and status = 'open'`,
      [input.reportId, input.resolution, input.note, input.moderatorId],
    );
    if (!result.rowCount) throw new DomainError("Open report not found.");
    await client.query(
      `insert into moderation_actions (moderator_id, target_type, target_id, action, reason)
       values ($1, 'report', $2, $3, $4)`,
      [
        input.moderatorId,
        input.reportId,
        input.resolution === "resolved" ? "resolve-report" : "dismiss-report",
        input.note,
      ],
    );
    await client.query(
      `insert into audit_log (actor_user_id, action, target_type, target_id, metadata)
       values ($1, $2, 'report', $3, $4::jsonb)`,
      [
        input.moderatorId,
        `moderation.${input.resolution}`,
        input.reportId,
        JSON.stringify({ note: input.note }),
      ],
    );
  });
}
