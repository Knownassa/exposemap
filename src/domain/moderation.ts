export interface ReviewRiskAssessment {
  status: "published" | "pending";
  reasons: string[];
  note: string;
}

const HIGH_RISK_TERMS =
  /\b(fraud|fraudster|scam|scammer|stole|stolen|theft|criminal|assault|abuse|abusive|harass|harassment|bribe|bribery|corrupt|corruption|racist|racism|sexist|sexism|terror|terrorist|money laundering)\b/i;
const CONTACT_PATTERNS = [
  /https?:\/\/|www\./i,
  /\b[\w.+-]+@[\w-]+\.[\w.]+\b/,
  /\b(?:\+?\d[\s().-]?){9,}\b/,
];

/**
 * Low-risk firsthand reviews publish immediately under post-moderation.
 * Contact details, links and high-risk allegations are held for a human.
 */
export function assessReviewRisk(input: { title: string; body: string }): ReviewRiskAssessment {
  const text = `${input.title}\n${input.body}`;
  const reasons: string[] = [];
  if (HIGH_RISK_TERMS.test(text)) reasons.push("high-risk allegation");
  if (CONTACT_PATTERNS.some((pattern) => pattern.test(text)))
    reasons.push("personal contact or link");
  if (/(.)\1{7,}/.test(text)) reasons.push("possible spam repetition");
  if (reasons.length) {
    return {
      status: "pending",
      reasons,
      note: `Held for moderation: ${reasons.join(", ")}.`,
    };
  }
  return {
    status: "published",
    reasons: [],
    note: "Published under post-moderation. Community reports trigger human review.",
  };
}
