import { createServerFn } from "@tanstack/react-start";

import { signInSchema, signUpSchema } from "@/domain/validation";

export const getViewerFn = createServerFn({ method: "GET" }).handler(async () => {
  const { getCurrentViewer } = await import("@/backend/auth");
  return getCurrentViewer();
});

export const signUpFn = createServerFn({ method: "POST" })
  .validator(signUpSchema)
  .handler(async ({ data }) => {
    const [{ startUserSession }, { consumeRateLimit, requestSubject }, users] = await Promise.all([
      import("@/backend/auth"),
      import("@/backend/rate-limit"),
      import("@/backend/repositories/users"),
    ]);
    const limit = await consumeRateLimit({
      scope: "auth:sign-up",
      subject: requestSubject(),
      limit: 5,
      windowSeconds: 60 * 60,
    });
    if (!limit.allowed) {
      return { ok: false as const, message: "Too many sign-up attempts. Try again later." };
    }
    try {
      const viewer = await users.createUser(data.email, data.password);
      await startUserSession(viewer.id);
      await users.recordAudit({
        actorUserId: viewer.id,
        action: "auth.sign-up",
        targetType: "user",
        targetId: viewer.id,
      });
      return { ok: true as const, data: { viewer } };
    } catch (error) {
      if ((error as { code?: string }).code === "23505") {
        return { ok: false as const, message: "An account with that email already exists." };
      }
      console.error("sign-up failed", error);
      return { ok: false as const, message: "Could not create the account. Try again." };
    }
  });

export const signInFn = createServerFn({ method: "POST" })
  .validator(signInSchema)
  .handler(async ({ data }) => {
    const [{ startUserSession }, { combineSubjects, consumeRateLimit, requestSubject }, users] =
      await Promise.all([
        import("@/backend/auth"),
        import("@/backend/rate-limit"),
        import("@/backend/repositories/users"),
      ]);
    const limit = await consumeRateLimit({
      scope: "auth:sign-in",
      subject: combineSubjects(requestSubject(), data.email),
      limit: 10,
      windowSeconds: 15 * 60,
    });
    if (!limit.allowed) {
      return { ok: false as const, message: "Too many sign-in attempts. Try again later." };
    }
    try {
      const viewer = await users.authenticateUser(data.email, data.password);
      if (!viewer) {
        return { ok: false as const, message: "Email or password is incorrect." };
      }
      await startUserSession(viewer.id);
      await users.recordAudit({
        actorUserId: viewer.id,
        action: "auth.sign-in",
        targetType: "user",
        targetId: viewer.id,
      });
      return { ok: true as const, data: { viewer } };
    } catch (error) {
      console.error("sign-in failed", error);
      return { ok: false as const, message: "Could not sign in. Try again." };
    }
  });

export const signOutFn = createServerFn({ method: "POST" }).handler(async () => {
  const { endCurrentSession } = await import("@/backend/auth");
  await endCurrentSession();
  return { ok: true as const, data: { signedOut: true } };
});

export const deleteAccountFn = createServerFn({ method: "POST" })
  .validator(signInSchema)
  .handler(async ({ data }) => {
    const [{ endCurrentSession, getCurrentViewer }, users, { consumeRateLimit }] =
      await Promise.all([
        import("@/backend/auth"),
        import("@/backend/repositories/users"),
        import("@/backend/rate-limit"),
      ]);
    const current = await getCurrentViewer();
    if (!current) return { ok: false as const, message: "Sign in to delete your account." };
    const limit = await consumeRateLimit({
      scope: "account:delete",
      subject: current.id,
      limit: 5,
      windowSeconds: 60 * 60,
    });
    if (!limit.allowed) {
      return { ok: false as const, message: "Too many attempts. Try again later." };
    }
    const viewer = await users.authenticateUser(data.email, data.password);
    if (!viewer) return { ok: false as const, message: "Email or password is incorrect." };
    if (viewer.id !== current.id) {
      return { ok: false as const, message: "Enter the credentials for the signed-in account." };
    }
    await users.recordAudit({
      actorUserId: null,
      action: "account.delete",
      targetType: "user",
      targetId: viewer.id,
    });
    await users.deleteUser(viewer.id);
    await endCurrentSession();
    return { ok: true as const, data: { deleted: true } };
  });

export const refreshViewerFn = createServerFn({ method: "GET" }).handler(async () => {
  const [{ getCurrentViewer }, { getViewerById }] = await Promise.all([
    import("@/backend/auth"),
    import("@/backend/repositories/users"),
  ]);
  const viewer = await getCurrentViewer();
  return viewer ? getViewerById(viewer.id) : null;
});
