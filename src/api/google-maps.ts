import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { DomainError } from "@/domain/errors";
import { categoryIds } from "@/domain/types";

const urlSchema = z.string().trim().min(1).max(2000);

export const previewGoogleMapsFn = createServerFn({ method: "POST" })
  .validator(z.object({ url: urlSchema }))
  .handler(async ({ data }) => {
    const [{ readGoogleMapsLink }, places, { consumeRateLimit, requestSubject }] =
      await Promise.all([
        import("@/backend/google-maps"),
        import("@/backend/repositories/google-places"),
        import("@/backend/rate-limit"),
      ]);
    const limit = await consumeRateLimit({
      scope: "maps:preview",
      subject: requestSubject(),
      limit: 30,
      windowSeconds: 60 * 60,
    });
    if (!limit.allowed) return { ok: false as const, message: "Too many links. Try again later." };
    const link = await readGoogleMapsLink(data.url);
    if (!link.valid) return { ok: false as const, message: link.error ?? "Invalid link." };
    const existingSlug = await places.findLinkedPlace(link);
    return {
      ok: true as const,
      data: {
        name: link.query,
        latitude: link.latitude,
        longitude: link.longitude,
        existingSlug,
        matches: existingSlug ? [] : await places.findMatches(link),
      },
    };
  });

export const importGoogleMapsPlaceFn = createServerFn({ method: "POST" })
  .validator(
    z.object({
      url: urlSchema,
      name: z.string().trim().min(2).max(200),
      categoryId: z.enum(categoryIds),
      latitude: z.number().min(-90).max(90),
      longitude: z.number().min(-180).max(180),
      attachTo: z.string().uuid().optional(),
      addAnyway: z.boolean().optional(),
    }),
  )
  .handler(async ({ data }) => {
    const [{ requireViewer, AuthRequiredError }, { readGoogleMapsLink }, places, limits] =
      await Promise.all([
        import("@/backend/auth"),
        import("@/backend/google-maps"),
        import("@/backend/repositories/google-places"),
        import("@/backend/rate-limit"),
      ]);
    try {
      const viewer = await requireViewer();
      const limit = await limits.consumeRateLimit({
        scope: "maps:import",
        subject: viewer.id,
        limit: 10,
        windowSeconds: 24 * 60 * 60,
      });
      if (!limit.allowed) return { ok: false as const, message: "Daily place limit reached." };
      const link = await readGoogleMapsLink(data.url);
      if (!link.valid) return { ok: false as const, message: link.error ?? "Invalid link." };
      const result = await places.importGooglePlace({
        link,
        name: data.name,
        categoryId: data.categoryId,
        latitude: data.latitude,
        longitude: data.longitude,
        userId: viewer.id,
        ...(data.attachTo ? { attachTo: data.attachTo } : {}),
        ...(data.addAnyway ? { addAnyway: true } : {}),
      });
      return { ok: true as const, data: result };
    } catch (error) {
      if (error instanceof DomainError || error instanceof AuthRequiredError) {
        return { ok: false as const, message: error.message };
      }
      console.error("google maps import failed", error);
      return { ok: false as const, message: "Could not add the place. Try again." };
    }
  });
