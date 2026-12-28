import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { signInSchema, signUpSchema } from "@/domain/validation";
import { clerkEnabled } from "@/lib/clerk-enabled";

const USE_CLERK = "Sign-in has moved. Reload the page and use the new sign-in.";

export const getAuthModeFn = createServerFn({ method: "GET" }).handler(async () => ({
  clerk: clerkEnabled(),
}));

export const getViewerFn = createServerFn({ method: "GET" }).handler(async () => {
  const { getCurrentViewer } = await import("@/backend/auth");
  return getCurrentViewer();
});

export const signUpFn = createServerFn({ method: "POST" })
  .validator(signUpSchema)
  .handler(async ({ data }) => {
    if (clerkEnabled()) return { ok: false as const, message: USE_CLERK };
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
      const { getManagedAuth } = await import("@/backend/neon-auth");
      const managed = getManagedAuth();
      let viewer;
      if (managed) {
        const result = await managed.signUp.email({
          email: data.email,
          password: data.password,
          name: data.displayName || "ExposeMap member",
        });
        if (result.error || !result.data?.user) {
          return { ok: false as const, message: "Could not create the account. Try again." };
        }
        if (!result.data.token) {
          return {
            ok: false as const,
            message: "Check your email to verify your account, then sign in.",
          };
        }
        viewer = await users.syncManagedViewer(result.data.user);
        const { endCurrentSession } = await import("@/backend/auth");
        await endCurrentSession();
      } else {
        viewer = await users.createUser(data.email, data.password);
        await startUserSession(viewer.id);
      }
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
    if (clerkEnabled()) return { ok: false as const, message: USE_CLERK };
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
      let viewer = await users.authenticateUser(data.email, data.password);
      if (viewer) {
        await startUserSession(viewer.id);
      } else {
        const { getManagedAuth } = await import("@/backend/neon-auth");
        const managed = getManagedAuth();
        const result = await managed?.signIn.email(data);
        if (result?.data?.user && !result.error) {
          viewer = await users.syncManagedViewer(result.data.user);
          const { endCurrentSession } = await import("@/backend/auth");
          await endCurrentSession();
        }
      }
      if (!viewer) {
        return { ok: false as const, message: "Email or password is incorrect." };
      }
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
  const { endCurrentSession, getManagedSessionAuth } = await import("@/backend/auth");
  await (await getManagedSessionAuth())?.signOut();
  await endCurrentSession();
  return { ok: true as const, data: { signedOut: true } };
});

export const deleteAccountFn = createServerFn({ method: "POST" })
  .validator(signInSchema)
  .handler(async ({ data }) => {
    const [
      { endCurrentSession, getCurrentViewer, getManagedSessionAuth },
      users,
      { consumeRateLimit },
    ] = await Promise.all([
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
    const managed = await getManagedSessionAuth();
    const session = await managed?.getSession();
    const managedViewer = session?.data?.user
      ? await users.findManagedViewer(session.data.user.id)
      : null;
    if (managed && managedViewer?.id === current.id && current.email === data.email) {
      const result = await managed.deleteUser({ password: data.password });
      if (result.error || result.data?.message !== "User deleted") {
        return {
          ok: false as const,
          message: "Neon Auth did not confirm deletion. Check your credentials or contact support.",
        };
      }
      await users.deleteUser(current.id);
      await endCurrentSession();
      return { ok: true as const, data: { deleted: true } };
    }
    const viewer = await users.authenticateUser(data.email, data.password);
    if (!viewer) return { ok: false as const, message: "Email or password is incorrect." };
    if (viewer.id !== current.id) {
      return { ok: false as const, message: "Enter the credentials for the signed-in account." };
    }
    await users.deleteUser(viewer.id);
    await endCurrentSession();
    return { ok: true as const, data: { deleted: true } };
  });

export const deleteClerkAccountFn = createServerFn({ method: "POST" })
  .validator(z.object({ confirm: z.literal("DELETE") }))
  .handler(async () => {
    if (!clerkEnabled()) return { ok: false as const, message: "Reload the page and try again." };
    const [{ getCurrentViewer }, users, { deleteClerkUser }, { consumeRateLimit }] =
      await Promise.all([
        import("@/backend/auth"),
        import("@/backend/repositories/users"),
        import("@/backend/clerk"),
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
    try {
      const clerkUserId = await users.getClerkUserId(current.id);
      if (clerkUserId) await deleteClerkUser(clerkUserId);
      await users.deleteUser(current.id);
    } catch (error) {
      console.error("account deletion failed", error);
      return { ok: false as const, message: "Could not delete the account. Try again." };
    }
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
