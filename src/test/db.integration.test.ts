import { Pool } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const testDatabaseUrl =
  process.env["TEST_DATABASE_URL"] ??
  "postgres://exposemap:exposemap@127.0.0.1:55432/exposemap_test";

const pool = new Pool({ connectionString: testDatabaseUrl, max: 4 });

let available = true;
try {
  await pool.query("select 1");
} catch {
  available = false;
}

if (!available && process.env["CI"] === "true") {
  throw new Error("Database integration tests require a reachable TEST_DATABASE_URL in CI.");
}

describe.skipIf(!available)("database schema and repositories", () => {
  const suffix = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
  let placeId = "";
  let authorId = "";
  let voterId = "";
  let voterTwoId = "";
  let moderatorId = "";
  let publishedReviewId = "";
  let pendingReviewId = "";
  let reportId = "";

  beforeAll(async () => {
    const place = await pool.query<{ id: string }>(
      `insert into places (
         slug, name, category_id, location, longitude, latitude, locality,
         source_kind, verification
       ) values (
         $1, 'Integration Test Place', 'other',
         ST_SetSRID(ST_MakePoint(-0.1278, 51.5185), 4326)::geography,
         -0.1278, 51.5185, 'Bloomsbury, London', 'integration-test', 'imported'
       ) returning id`,
      [`integration-place-${suffix}`],
    );
    placeId = place.rows[0]!.id;

    await pool.query(
      `insert into place_names (place_id, name, kind)
       values ($1, 'Alias Integration Hall', 'alias')`,
      [placeId],
    );

    const users = await pool.query<{ id: string; email: string }>(
      `insert into users (email, password_hash, role)
       values
         ($1, 'scrypt$test', 'member'),
         ($2, 'scrypt$test', 'member'),
         ($3, 'scrypt$test', 'member'),
         ($4, 'scrypt$test', 'moderator')
       returning id, email`,
      [
        `integration-author-${suffix}@example.test`,
        `integration-voter-${suffix}@example.test`,
        `integration-voter-two-${suffix}@example.test`,
        `integration-moderator-${suffix}@example.test`,
      ],
    );
    authorId = users.rows.find((row) => row.email.startsWith("integration-author"))!.id;
    voterId = users.rows.find(
      (row) => row.email === `integration-voter-${suffix}@example.test`,
    )!.id;
    voterTwoId = users.rows.find((row) => row.email.startsWith("integration-voter-two"))!.id;
    moderatorId = users.rows.find((row) => row.email.startsWith("integration-moderator"))!.id;
  });

  afterAll(async () => {
    await pool.query("delete from users where id = any($1::uuid[])", [
      [authorId, voterId, voterTwoId, moderatorId],
    ]);
    await pool.query("delete from places where id = $1", [placeId]);
    await pool.end();
  });

  it("applies PostGIS and the core schema with the expected constraints", async () => {
    const extension = await pool.query<{ extname: string }>(
      "select extname from pg_extension where extname = 'postgis'",
    );
    expect(extension.rowCount).toBe(1);

    const index = await pool.query<{ indexname: string }>(
      "select indexname from pg_indexes where indexname = 'reviews_one_active_per_user_place_idx'",
    );
    expect(index.rowCount).toBe(1);

    const categories = await pool.query<{ count: string }>("select count(*) from categories");
    expect(Number(categories.rows[0]!.count)).toBeGreaterThan(10);
  });

  it("searches by name, alias, category and bounds and detects duplicates", async () => {
    const { boundsAround, findNearbyDuplicates, searchPlaces } =
      await import("@/backend/repositories/places");

    const exact = await searchPlaces({ query: "Integration Test Place", limit: 10 });
    expect(exact.some((place) => place.id === placeId)).toBe(true);

    const lowerCase = await searchPlaces({ query: "integration test", limit: 10 });
    expect(lowerCase.some((place) => place.id === placeId)).toBe(true);

    const alias = await searchPlaces({ query: "Alias Integration Hall", limit: 10 });
    expect(alias.some((place) => place.id === placeId)).toBe(true);

    const category = await searchPlaces({ query: "", category: "other", limit: 500 });
    expect(category.some((place) => place.id === placeId)).toBe(true);

    const bounds = boundsAround(-0.1278, 51.5185, 150);
    const nearby = await searchPlaces({ query: "", bounds, limit: 50 });
    expect(nearby.some((place) => place.id === placeId)).toBe(true);

    const duplicates = await findNearbyDuplicates({
      name: "Integration Test Place",
      longitude: -0.1278,
      latitude: 51.5185,
    });
    expect(duplicates[0]).toMatchObject({ id: placeId, distanceMeters: 0 });
  });

  it("persists missing-place requests and applies approved corrections", async () => {
    const { moderateCorrection, moderateMissingPlace, submitMissingPlace, submitPlaceCorrection } =
      await import("@/backend/repositories/submissions");
    const request = await submitMissingPlace({
      name: `Integration Community Place ${suffix}`,
      categoryId: "other",
      longitude: -0.128,
      latitude: 51.5185,
      submittedBy: voterId,
    });
    try {
      const accepted = await moderateMissingPlace({
        moderatorId,
        requestId: request.id,
        action: "accept",
        reason: "Confirmed place and location.",
      });
      expect(accepted.placeId).toBeTruthy();
      const correctedName = `Corrected Community Place ${suffix}`;
      const correction = await submitPlaceCorrection({
        placeId: accepted.placeId!,
        submittedBy: voterId,
        field: "name",
        suggestedValue: correctedName,
      });
      await moderateCorrection({
        moderatorId,
        correctionId: correction.id,
        action: "accept",
        reason: "Confirmed updated place name.",
      });
      const place = await pool.query("select name, verification from places where id = $1", [
        accepted.placeId,
      ]);
      expect(place.rows[0]).toEqual({ name: correctedName, verification: "community" });
    } finally {
      await pool.query(
        "delete from places where source_kind = 'community-request' and source_external_id = $1",
        [`request/${request.id}`],
      );
      await pool.query("delete from moderation_actions where target_id = $1", [request.id]);
      await pool.query("delete from missing_place_requests where id = $1", [request.id]);
    }
  });

  it("publishes low-risk reviews and rejects a second active review", async () => {
    const { createReview, ReviewAlreadyExistsError } =
      await import("@/backend/repositories/reviews");
    const created = await createReview({
      placeId,
      authorId,
      rating: 5,
      title: "A clear firsthand visit",
      body: "I visited in person and the staff explained each step clearly without rushing me.",
      experienceDate: "2026-11-01",
      relationship: "Visitor",
    });
    expect(created.status).toBe("published");
    publishedReviewId = created.id;

    await expect(
      createReview({
        placeId,
        authorId,
        rating: 4,
        title: "A duplicate active review",
        body: "This second review must be rejected because one active review already exists.",
        experienceDate: "2026-11-02",
        relationship: "Visitor",
      }),
    ).rejects.toBeInstanceOf(ReviewAlreadyExistsError);
  });

  it("holds high-risk content as pending and hides it from public review lists", async () => {
    const { createReview, getPlaceReviews } = await import("@/backend/repositories/reviews");
    const held = await createReview({
      placeId,
      authorId: voterId,
      rating: 2,
      title: "Please contact me directly",
      body: "Contact me at integration-held@example.test to discuss the details of this visit.",
      experienceDate: "2026-11-03",
      relationship: "Customer",
    });
    expect(held.status).toBe("pending");
    pendingReviewId = held.id;

    const reviews = await getPlaceReviews(placeId, voterId);
    expect(reviews).toHaveLength(1);
    expect(reviews[0]!.id).toBe(publishedReviewId);
  });

  it("never exposes reviewer identity in public review data", async () => {
    const { getPlaceReviews } = await import("@/backend/repositories/reviews");
    const reviews = await getPlaceReviews(placeId, voterId);
    const review = reviews[0]!;
    expect(Object.keys(review)).not.toContain("authorId");
    expect(Object.keys(review)).not.toContain("email");
    expect(JSON.stringify(review)).not.toContain("integration-author");
    expect(review.isOwn).toBe(false);
  });

  it("revokes featured approval when an author edits a review", async () => {
    const { moderateReview, updateReview, getPlaceReviews } =
      await import("@/backend/repositories/reviews");
    const { selectFeaturedReview } = await import("@/domain/reviews");
    const approval = {
      moderatorId,
      reviewId: publishedReviewId,
      action: "approve-featured" as const,
      reason: "Reviewed the headline.",
    };
    await pool.query("update reviews set upvote_count = 100 where id = $1", [publishedReviewId]);
    await expect(moderateReview(approval)).rejects.toThrow(/101 upvotes/);
    await pool.query("update reviews set upvote_count = 101 where id = $1", [publishedReviewId]);
    await moderateReview(approval);
    expect(selectFeaturedReview(await getPlaceReviews(placeId, null))?.id).toBe(publishedReviewId);
    await pool.query("update reviews set downvote_count = 26 where id = $1", [publishedReviewId]);
    expect(selectFeaturedReview(await getPlaceReviews(placeId, null))).toBeNull();
    await pool.query("update reviews set downvote_count = 0 where id = $1", [publishedReviewId]);

    await expect(
      updateReview({
        reviewId: publishedReviewId,
        authorId: voterId,
        rating: 4,
        title: "Not the author",
        body: "Another user must not be able to edit a review that they did not write.",
        experienceDate: "2026-11-04",
        relationship: "Visitor",
      }),
    ).rejects.toThrow(/own review/i);

    const updated = await updateReview({
      reviewId: publishedReviewId,
      authorId,
      rating: 4,
      title: "An edited firsthand visit",
      body: "I visited again in person and the process was still clear, calm and easy to follow.",
      experienceDate: "2026-11-02",
      relationship: "Visitor",
    });
    expect(updated.status).toBe("published");

    const row = await pool.query<{ featured_approved: boolean }>(
      "select featured_approved from reviews where id = $1",
      [publishedReviewId],
    );
    expect(row.rows[0]!.featured_approved).toBe(false);
    expect(selectFeaturedReview(await getPlaceReviews(placeId, null))).toBeNull();
    await pool.query("update reviews set upvote_count = 0 where id = $1", [publishedReviewId]);

    const revisions = await pool.query<{ count: string }>(
      "select count(*) from review_revisions where review_id = $1",
      [publishedReviewId],
    );
    expect(Number(revisions.rows[0]!.count)).toBe(2);
  });

  it("enforces one vote per user, supports switching and clears counts", async () => {
    const { voteOnReview } = await import("@/backend/repositories/reviews");
    await expect(
      voteOnReview({ reviewId: publishedReviewId, userId: authorId, direction: 1 }),
    ).rejects.toThrow(/own review/i);

    const up = await voteOnReview({
      reviewId: publishedReviewId,
      userId: voterId,
      direction: 1,
    });
    expect(up).toEqual({ upvotes: 1, downvotes: 0, viewerVote: 1 });

    const switched = await voteOnReview({
      reviewId: publishedReviewId,
      userId: voterId,
      direction: -1,
    });
    expect(switched).toEqual({ upvotes: 0, downvotes: 1, viewerVote: -1 });

    const cleared = await voteOnReview({
      reviewId: publishedReviewId,
      userId: voterId,
      direction: 0,
    });
    expect(cleared).toEqual({ upvotes: 0, downvotes: 0, viewerVote: 0 });
  });

  it("keeps counts correct under concurrent votes", async () => {
    const { voteOnReview } = await import("@/backend/repositories/reviews");
    const results = await Promise.all([
      voteOnReview({ reviewId: publishedReviewId, userId: voterId, direction: 1 }),
      voteOnReview({ reviewId: publishedReviewId, userId: voterTwoId, direction: 1 }),
      voteOnReview({ reviewId: publishedReviewId, userId: voterId, direction: 1 }),
    ]);
    expect(results.every((result) => result.upvotes >= 1)).toBe(true);

    const counts = await pool.query<{ upvote_count: number; downvote_count: number }>(
      "select upvote_count, downvote_count from reviews where id = $1",
      [publishedReviewId],
    );
    expect(Number(counts.rows[0]!.upvote_count)).toBe(2);
    expect(Number(counts.rows[0]!.downvote_count)).toBe(0);
  });

  it("rejects self-votes at the database level even without the repository guard", async () => {
    await pool.query("delete from review_votes where review_id = $1", [publishedReviewId]);
    await expect(
      pool.query(
        `insert into review_votes (review_id, user_id, direction)
         values ($1, $2, 1)`,
        [publishedReviewId, authorId],
      ),
    ).rejects.toMatchObject({ code: "23514" });
  });

  it("allows only one open report per reviewer and review", async () => {
    const { reportReview } = await import("@/backend/repositories/reviews");
    const first = await reportReview({
      reviewId: publishedReviewId,
      reporterId: voterId,
      reason: "not-firsthand",
      details: "Integration report.",
    });
    expect(first.id).toBeTruthy();
    reportId = first.id;
    await expect(
      reportReview({
        reviewId: publishedReviewId,
        reporterId: voterId,
        reason: "spam",
      }),
    ).rejects.toThrow(/already have an open report/i);
  });

  it("rejects votes on reviews that are not published", async () => {
    const { getPlaceReviews, voteOnReview } = await import("@/backend/repositories/reviews");
    const reviews = await getPlaceReviews(placeId, voterId);
    expect(reviews).toHaveLength(1);
    await expect(
      voteOnReview({ reviewId: pendingReviewId, userId: authorId, direction: 1 }),
    ).rejects.toThrow(/published reviews/i);
  });

  it("queues held reviews and reports for moderators and applies audited actions", async () => {
    const { getModerationQueue, moderateReview, resolveReport } =
      await import("@/backend/repositories/reviews");
    const queue = await getModerationQueue();
    expect(queue.pendingReviews.some((review) => review.id === pendingReviewId)).toBe(true);
    expect(queue.openReports.some((report) => report.id === reportId)).toBe(true);

    await moderateReview({
      moderatorId,
      reviewId: pendingReviewId,
      action: "approve-review",
      reason: "Checked firsthand detail.",
    });
    const published = await pool.query<{ status: string }>(
      "select status from reviews where id = $1",
      [pendingReviewId],
    );
    expect(published.rows[0]!.status).toBe("published");

    await resolveReport({
      moderatorId,
      reportId,
      resolution: "resolved",
      note: "Reviewed and resolved.",
    });
    const resolved = await pool.query<{ status: string }>(
      "select status from review_reports where id = $1",
      [reportId],
    );
    expect(resolved.rows[0]!.status).toBe("resolved");

    const actions = await pool.query<{ count: string }>(
      "select count(*) from moderation_actions where moderator_id = $1",
      [moderatorId],
    );
    expect(Number(actions.rows[0]!.count)).toBe(3);

    await moderateReview({
      moderatorId,
      reviewId: pendingReviewId,
      action: "remove-review",
      reason: "Removed after review.",
    });
    const removed = await pool.query<{ status: string }>(
      "select status from reviews where id = $1",
      [pendingReviewId],
    );
    expect(removed.rows[0]!.status).toBe("removed");
  });

  it("maps Neon Auth users by subject and never links an existing account by email", async () => {
    const { deleteUser, findManagedViewer, syncManagedViewer } =
      await import("@/backend/repositories/users");
    const subject = `neon-test-${suffix}`;
    const email = `managed-${suffix}@example.test`;
    await expect(
      syncManagedViewer({ id: subject, email: `integration-author-${suffix}@example.test` }),
    ).rejects.toMatchObject({ code: "23505" });
    expect(await findManagedViewer(subject)).toBeNull();
    const viewer = await syncManagedViewer({ id: subject, email });
    try {
      expect(await findManagedViewer(subject)).toEqual(viewer);
      expect((await syncManagedViewer({ id: subject, email })).id).toBe(viewer.id);
      expect(viewer.role).toBe("member");
    } finally {
      await deleteUser(viewer.id);
    }
  });

  it("hashes passwords and session tokens without storing plaintext", async () => {
    const {
      authenticateUser,
      createSessionRecord,
      createUser,
      hashSessionToken,
      resolveSessionToken,
      revokeSessionToken,
    } = await import("@/backend/repositories/users");

    const email = `integration-auth-${suffix}@example.test`;
    const password = "integration-password-123";
    const viewer = await createUser(email, password);
    expect(viewer.email).toBe(email);

    const stored = await pool.query<{ password_hash: string }>(
      "select password_hash from users where id = $1",
      [viewer.id],
    );
    expect(stored.rows[0]!.password_hash).not.toContain(password);
    expect(stored.rows[0]!.password_hash.startsWith("scrypt$")).toBe(true);

    expect(await authenticateUser(email, "wrong-password")).toBeNull();
    expect((await authenticateUser(email.toUpperCase(), password))?.id).toBe(viewer.id);

    const session = await createSessionRecord(viewer.id);
    const sessionRow = await pool.query<{ token_hash: string }>(
      "select token_hash from sessions where user_id = $1",
      [viewer.id],
    );
    expect(sessionRow.rows[0]!.token_hash).toBe(hashSessionToken(session.token));
    expect(sessionRow.rows[0]!.token_hash).not.toBe(session.token);

    expect((await resolveSessionToken(session.token))?.id).toBe(viewer.id);
    await revokeSessionToken(session.token);
    expect(await resolveSessionToken(session.token)).toBeNull();

    const { createReview } = await import("@/backend/repositories/reviews");
    const created = await createReview({
      placeId,
      authorId: viewer.id,
      rating: 4,
      title: "Temporary account review",
      body: "This review checks that deleting an account removes its content through cascades.",
      experienceDate: "2026-11-05",
      relationship: "Visitor",
    });
    expect(created.status).toBe("published");

    const { deleteUser, getViewerById } = await import("@/backend/repositories/users");
    await deleteUser(viewer.id);
    expect(await getViewerById(viewer.id)).toBeNull();
    const remaining = await pool.query<{ count: string }>(
      "select count(*) from reviews where author_id = $1",
      [viewer.id],
    );
    expect(Number(remaining.rows[0]!.count)).toBe(0);
  });
});
