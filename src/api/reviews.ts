import { createServerFn } from "@tanstack/react-start";

import {
  correctionModerationSchema,
  missingPlaceModerationSchema,
  missingPlaceSchema,
  moderationReviewSchema,
  placeCorrectionSchema,
  reportResolutionSchema,
  reviewIdSchema,
  reviewInputSchema,
  reviewReportSchema,
  reviewUpdateSchema,
  validateExperienceDate,
  voteSchema,
} from "@/domain/validation";

function authMessage(error: unknown): string | null {
  if (
    error instanceof Error &&
    (error.name === "AuthRequiredError" || error.name === "ForbiddenError")
  ) {
    return error.message;
  }
  return null;
}

function messageFor(error: unknown, fallback: string): string {
  return authMessage(error) ?? (error instanceof Error && error.message ? error.message : fallback);
}

export const createReviewFn = createServerFn({ method: "POST" })
  .validator(reviewInputSchema)
  .handler(async ({ data }) => {
    const [{ requireViewer }, { consumeRateLimit }, reviews, { query }] = await Promise.all([
      import("@/backend/auth"),
      import("@/backend/rate-limit"),
      import("@/backend/repositories/reviews"),
      import("@/backend/db"),
    ]);
    try {
      const viewer = await requireViewer();
      const rate = await consumeRateLimit({
        scope: "review:create",
        subject: viewer.id,
        limit: 5,
        windowSeconds: 24 * 60 * 60,
      });
      if (!rate.allowed) {
        return { ok: false as const, message: "Daily review limit reached. Try again tomorrow." };
      }
      if (!validateExperienceDate(data.experienceDate)) {
        return { ok: false as const, message: "Enter a valid experience date in the past." };
      }
      const place = await query("select 1 from places where id = $1", [data.placeId]);
      if (!place.rowCount) return { ok: false as const, message: "Place not found." };
      const result = await reviews.createReview({
        placeId: data.placeId,
        authorId: viewer.id,
        rating: data.rating,
        title: data.title,
        body: data.body,
        experienceDate: data.experienceDate,
        relationship: data.relationship,
      });
      return { ok: true as const, data: result };
    } catch (error) {
      if (error instanceof reviews.ReviewAlreadyExistsError) {
        return { ok: false as const, message: error.message };
      }
      return {
        ok: false as const,
        message: authMessage(error) ?? "Could not publish the review. Try again.",
      };
    }
  });

export const updateReviewFn = createServerFn({ method: "POST" })
  .validator(reviewUpdateSchema)
  .handler(async ({ data }) => {
    const [{ requireViewer }, { updateReview }] = await Promise.all([
      import("@/backend/auth"),
      import("@/backend/repositories/reviews"),
    ]);
    try {
      const viewer = await requireViewer();
      if (!validateExperienceDate(data.experienceDate)) {
        return { ok: false as const, message: "Enter a valid experience date in the past." };
      }
      const result = await updateReview({
        reviewId: data.reviewId,
        authorId: viewer.id,
        rating: data.rating,
        title: data.title,
        body: data.body,
        experienceDate: data.experienceDate,
        relationship: data.relationship,
      });
      return { ok: true as const, data: result };
    } catch (error) {
      return {
        ok: false as const,
        message: messageFor(error, "Could not update the review. Try again."),
      };
    }
  });

export const deleteReviewFn = createServerFn({ method: "POST" })
  .validator(reviewIdSchema)
  .handler(async ({ data }) => {
    const [{ requireViewer }, { deleteOwnReview }] = await Promise.all([
      import("@/backend/auth"),
      import("@/backend/repositories/reviews"),
    ]);
    try {
      const viewer = await requireViewer();
      const deleted = await deleteOwnReview(data.reviewId, viewer.id);
      if (!deleted) return { ok: false as const, message: "Review not found." };
      return { ok: true as const, data: { deleted: true } };
    } catch (error) {
      return { ok: false as const, message: messageFor(error, "Could not delete the review.") };
    }
  });

export const voteFn = createServerFn({ method: "POST" })
  .validator(voteSchema)
  .handler(async ({ data }) => {
    const [{ requireViewer }, { consumeRateLimit }, { voteOnReview }] = await Promise.all([
      import("@/backend/auth"),
      import("@/backend/rate-limit"),
      import("@/backend/repositories/reviews"),
    ]);
    try {
      const viewer = await requireViewer();
      const rate = await consumeRateLimit({
        scope: "review:vote",
        subject: viewer.id,
        limit: 120,
        windowSeconds: 60 * 60,
      });
      if (!rate.allowed) {
        return { ok: false as const, message: "Voting too quickly. Try again shortly." };
      }
      const result = await voteOnReview({
        reviewId: data.reviewId,
        userId: viewer.id,
        direction: data.direction,
      });
      return { ok: true as const, data: result };
    } catch (error) {
      return { ok: false as const, message: messageFor(error, "Could not save the vote.") };
    }
  });

export const reportReviewFn = createServerFn({ method: "POST" })
  .validator(reviewReportSchema)
  .handler(async ({ data }) => {
    const [{ requireViewer }, { consumeRateLimit }, { reportReview }] = await Promise.all([
      import("@/backend/auth"),
      import("@/backend/rate-limit"),
      import("@/backend/repositories/reviews"),
    ]);
    try {
      const viewer = await requireViewer();
      const rate = await consumeRateLimit({
        scope: "review:report",
        subject: viewer.id,
        limit: 10,
        windowSeconds: 24 * 60 * 60,
      });
      if (!rate.allowed) {
        return { ok: false as const, message: "Daily report limit reached." };
      }
      const result = await reportReview({
        reviewId: data.reviewId,
        reporterId: viewer.id,
        reason: data.reason,
        ...(data.details ? { details: data.details } : {}),
      });
      return { ok: true as const, data: result };
    } catch (error) {
      return { ok: false as const, message: messageFor(error, "Could not send the report.") };
    }
  });

export const loadModerationQueueFn = createServerFn({ method: "GET" }).handler(async () => {
  const { loadModerationQueue } = await import("@/backend/queries");
  return loadModerationQueue();
});

export const moderateReviewFn = createServerFn({ method: "POST" })
  .validator(moderationReviewSchema)
  .handler(async ({ data }) => {
    const [{ requireModerator }, reviews, { isFeaturedEligible }, { query }] = await Promise.all([
      import("@/backend/auth"),
      import("@/backend/repositories/reviews"),
      import("@/domain/reviews"),
      import("@/backend/db"),
    ]);
    try {
      const moderator = await requireModerator();
      if (data.action === "approve-featured") {
        const policy = await reviews.getFeaturedPolicy();
        const review = await query<{
          status: string;
          upvote_count: number;
          downvote_count: number;
          title: string;
        }>(`select status, upvote_count, downvote_count, title from reviews where id = $1`, [
          data.reviewId,
        ]);
        const row = review.rows[0];
        if (!row) return { ok: false as const, message: "Review not found." };
        if (row.status !== "published") {
          return { ok: false as const, message: "Only published reviews can be featured." };
        }
        if (
          !isFeaturedEligible(
            {
              status: "published",
              upvotes: Number(row.upvote_count),
              downvotes: Number(row.downvote_count),
              title: row.title,
              featuredApproved: true,
            },
            policy,
          )
        ) {
          return {
            ok: false as const,
            message: `Featured headlines need at least ${policy.minUpvotes} upvotes and a ${Math.round(
              policy.minRatio * 100,
            )}% upvote ratio.`,
          };
        }
      }
      await reviews.moderateReview({
        moderatorId: moderator.id,
        reviewId: data.reviewId,
        action: data.action,
        reason: data.reason,
      });
      return { ok: true as const, data: { updated: true } };
    } catch (error) {
      return {
        ok: false as const,
        message: messageFor(error, "Could not apply the moderation action."),
      };
    }
  });

export const resolveReportFn = createServerFn({ method: "POST" })
  .validator(reportResolutionSchema)
  .handler(async ({ data }) => {
    const [{ requireModerator }, { resolveReport }] = await Promise.all([
      import("@/backend/auth"),
      import("@/backend/repositories/reviews"),
    ]);
    try {
      const moderator = await requireModerator();
      await resolveReport({
        moderatorId: moderator.id,
        reportId: data.reportId,
        resolution: data.resolution,
        note: data.note,
      });
      return { ok: true as const, data: { updated: true } };
    } catch (error) {
      return { ok: false as const, message: messageFor(error, "Could not resolve the report.") };
    }
  });

export const moderateMissingPlaceFn = createServerFn({ method: "POST" })
  .validator(missingPlaceModerationSchema)
  .handler(async ({ data }) => {
    const [{ requireModerator }, { moderateMissingPlace }] = await Promise.all([
      import("@/backend/auth"),
      import("@/backend/repositories/submissions"),
    ]);
    try {
      const moderator = await requireModerator();
      const result = await moderateMissingPlace({
        moderatorId: moderator.id,
        requestId: data.requestId,
        action: data.action,
        reason: data.reason,
        ...(data.duplicateOfPlaceId ? { duplicateOfPlaceId: data.duplicateOfPlaceId } : {}),
      });
      return { ok: true as const, data: result };
    } catch (error) {
      return {
        ok: false as const,
        message: messageFor(error, "Could not update the place request."),
      };
    }
  });

export const moderateCorrectionFn = createServerFn({ method: "POST" })
  .validator(correctionModerationSchema)
  .handler(async ({ data }) => {
    const [{ requireModerator }, { moderateCorrection }] = await Promise.all([
      import("@/backend/auth"),
      import("@/backend/repositories/submissions"),
    ]);
    try {
      const moderator = await requireModerator();
      await moderateCorrection({
        moderatorId: moderator.id,
        correctionId: data.correctionId,
        action: data.action,
        reason: data.reason,
      });
      return { ok: true as const, data: { updated: true } };
    } catch (error) {
      return { ok: false as const, message: messageFor(error, "Could not update the correction.") };
    }
  });

export const submitMissingPlaceFn = createServerFn({ method: "POST" })
  .validator(missingPlaceSchema)
  .handler(async ({ data }) => {
    const [{ requireViewer }, { consumeRateLimit }, { submitMissingPlace }] = await Promise.all([
      import("@/backend/auth"),
      import("@/backend/rate-limit"),
      import("@/backend/repositories/submissions"),
    ]);
    try {
      const viewer = await requireViewer();
      const rate = await consumeRateLimit({
        scope: "place:request",
        subject: viewer.id,
        limit: 5,
        windowSeconds: 24 * 60 * 60,
      });
      if (!rate.allowed) {
        return { ok: false as const, message: "Daily place-request limit reached." };
      }
      const result = await submitMissingPlace({
        name: data.name,
        categoryId: data.categoryId,
        longitude: data.longitude,
        latitude: data.latitude,
        ...(data.address ? { address: data.address } : {}),
        ...(data.website ? { website: data.website } : {}),
        ...(data.note ? { note: data.note } : {}),
        submittedBy: viewer.id,
      });
      return { ok: true as const, data: result };
    } catch (error) {
      return {
        ok: false as const,
        message: messageFor(error, "Could not submit the place request."),
      };
    }
  });

export const submitCorrectionFn = createServerFn({ method: "POST" })
  .validator(placeCorrectionSchema)
  .handler(async ({ data }) => {
    const [{ requireViewer }, { consumeRateLimit }, { submitPlaceCorrection }] = await Promise.all([
      import("@/backend/auth"),
      import("@/backend/rate-limit"),
      import("@/backend/repositories/submissions"),
    ]);
    try {
      const viewer = await requireViewer();
      const rate = await consumeRateLimit({
        scope: "place:correction",
        subject: viewer.id,
        limit: 10,
        windowSeconds: 24 * 60 * 60,
      });
      if (!rate.allowed) {
        return { ok: false as const, message: "Daily correction limit reached." };
      }
      const result = await submitPlaceCorrection({
        placeId: data.placeId,
        submittedBy: viewer.id,
        field: data.field,
        ...(data.suggestedValue ? { suggestedValue: data.suggestedValue } : {}),
        ...(data.note ? { note: data.note } : {}),
      });
      return { ok: true as const, data: result };
    } catch (error) {
      return { ok: false as const, message: messageFor(error, "Could not submit the correction.") };
    }
  });
