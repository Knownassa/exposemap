import { describe, expect, it } from "vitest";

import { ISSUE_SECTORS, findIssue, issueLabel, sectorsFor } from "@/domain/issues";
import { assessReviewRisk } from "@/domain/moderation";

describe("issue types", () => {
  it("has unique ids that fit the database check", () => {
    const ids = ISSUE_SECTORS.flatMap((sector) => sector.issues.map((issue) => issue.id));
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(id).toMatch(/^[a-z-]+\.[a-z-]+$/);
  });

  it("lists education first for a school and names fee corruption", () => {
    expect(sectorsFor("schools")[0]?.id).toBe("education");
    expect(issueLabel("education.fee-corruption")).toContain("Fee corruption");
    expect(findIssue("nope.nope")).toBeNull();
  });

  const calm = { title: "Fees", body: "They asked for more than the printed fee list said." };

  it("holds serious issue types and lets ordinary ones publish", () => {
    expect(assessReviewRisk({ ...calm, issueType: "education.fee-corruption" }).status).toBe(
      "pending",
    );
    expect(assessReviewRisk({ ...calm, issueType: "education.facilities" }).status).toBe(
      "published",
    );
  });

  it("holds Bangla allegations", () => {
    expect(assessReviewRisk({ title: "অভিযোগ", body: "ভর্তির জন্য ঘুষ চাওয়া হয়েছে।" }).status).toBe(
      "pending",
    );
  });
});
