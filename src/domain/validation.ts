import { z } from "zod";

import { findIssue } from "@/domain/issues";
import { categoryIds } from "@/domain/types";

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const emailSchema = z
  .string()
  .trim()
  .min(3)
  .max(254)
  .refine((value) => emailPattern.test(value), "Enter a valid email address.")
  .transform((value) => value.toLowerCase());

export const passwordSchema = z
  .string()
  .min(10, "Use at least 10 characters.")
  .max(200, "Password is too long.");

export const signUpSchema = z.object({
  email: emailSchema,
  password: passwordSchema,
  displayName: z.string().trim().max(80).optional(),
});

export const signInSchema = z.object({
  email: emailSchema,
  password: z.string().min(1).max(200),
});

export const searchSchema = z.object({
  query: z.string().max(200).default(""),
  category: z.enum(categoryIds).or(z.literal("")).optional(),
  bounds: z
    .object({
      west: z.number().min(-180).max(180),
      south: z.number().min(-90).max(90),
      east: z.number().min(-180).max(180),
      north: z.number().min(-90).max(90),
    })
    .refine((bounds) => bounds.south < bounds.north, "Invalid latitude bounds.")
    .optional(),
  limit: z.number().int().min(1).max(500).optional(),
});

export const slugSchema = z.object({
  slug: z
    .string()
    .min(1)
    .max(120)
    .regex(/^[a-z0-9-]+$/),
});

export const issueTypeSchema = z
  .string()
  .max(80)
  .refine((value) => findIssue(value) !== null, "Choose an issue from the list.");

export const reviewInputSchema = z.object({
  placeId: z.string().uuid(),
  issueType: issueTypeSchema.nullable().optional(),
  rating: z.number().int().min(1).max(5),
  title: z.string().trim().min(3).max(160),
  body: z.string().trim().min(20).max(5000),
  experienceDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  relationship: z.enum([
    "Visitor",
    "Customer",
    "Employee",
    "Student",
    "Patient",
    "Volunteer",
    "Resident",
    "Other",
  ]),
  confirmedFirsthand: z.literal(true),
  acceptedPolicy: z.literal(true),
});

export const reviewUpdateSchema = reviewInputSchema
  .omit({
    placeId: true,
    confirmedFirsthand: true,
    acceptedPolicy: true,
  })
  .extend({ reviewId: z.string().uuid() });

export const reviewIdSchema = z.object({ reviewId: z.string().uuid() });

export const voteSchema = z.object({
  reviewId: z.string().uuid(),
  direction: z.union([z.literal(-1), z.literal(0), z.literal(1)]),
});

export const reviewReportSchema = z.object({
  reviewId: z.string().uuid(),
  reason: z.enum([
    "not-firsthand",
    "personal-information",
    "harassment",
    "spam",
    "impersonation",
    "coordinated-voting",
    "false-accusation",
    "other",
  ]),
  details: z.string().trim().max(2000).optional(),
});

export const missingPlaceSchema = z.object({
  name: z.string().trim().min(1).max(200),
  categoryId: z.enum(categoryIds),
  longitude: z.number().min(-180).max(180),
  latitude: z.number().min(-90).max(90),
  address: z.string().trim().max(300).optional(),
  website: z.string().trim().url().max(500).optional().or(z.literal("")),
  note: z.string().trim().max(2000).optional(),
});

export const placeCorrectionSchema = z.object({
  placeId: z.string().uuid(),
  field: z.enum(["name", "address", "website", "category", "location", "closed"]),
  suggestedValue: z.string().trim().max(500).optional(),
  note: z.string().trim().max(2000).optional(),
});

export const moderationReviewSchema = z.object({
  reviewId: z.string().uuid(),
  action: z.enum([
    "approve-review",
    "remove-review",
    "restore-review",
    "approve-featured",
    "revoke-featured",
  ]),
  reason: z.string().trim().min(3).max(500),
});

export const reportResolutionSchema = z.object({
  reportId: z.string().uuid(),
  resolution: z.enum(["resolved", "dismissed"]),
  note: z.string().trim().min(3).max(500),
});

export const missingPlaceModerationSchema = z.object({
  requestId: z.string().uuid(),
  action: z.enum(["accept", "reject", "duplicate"]),
  reason: z.string().trim().min(3).max(500),
  duplicateOfPlaceId: z.string().uuid().optional(),
});

export const correctionModerationSchema = z.object({
  correctionId: z.string().uuid(),
  action: z.enum(["accept", "reject"]),
  reason: z.string().trim().min(3).max(500),
});

export function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

export function validateExperienceDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value < "1900-01-01" || value > todayIso()) {
    return false;
  }
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().startsWith(value);
}
