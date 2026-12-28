/**
 * What went wrong at a place: a sector, and an issue inside it.
 *
 * Ids are stored on reviews, so never rename or reuse one. Add new ones instead.
 * `serious` marks an accusation that can harm a named place or person if it is
 * wrong. Those reviews are held until a moderator reads them.
 */

export interface IssueType {
  id: string;
  label: string;
  serious: boolean;
}

export interface IssueSector {
  id: string;
  label: string;
  issues: IssueType[];
}

type Entry = [slug: string, label: string, serious?: "serious"];

function sector(id: string, label: string, entries: Entry[]): IssueSector {
  return {
    id,
    label,
    issues: [...entries, ["other", "Something else"] as Entry].map(([slug, text, flag]) => ({
      id: `${id}.${slug}`,
      label: text,
      serious: flag === "serious",
    })),
  };
}

export const ISSUE_SECTORS: IssueSector[] = [
  sector("education", "Education", [
    ["fee-corruption", "Fee corruption (extra or unreceipted charges)", "serious"],
    ["marks-bribery", "Money asked for marks, attendance or exam entry", "serious"],
    ["admission-bribery", "Bribe or unofficial payment for admission", "serious"],
    ["document-withholding", "Certificate or transcript held back", "serious"],
    ["scholarship-misuse", "Scholarship or stipend money missing", "serious"],
    ["forced-coaching", "Pressure to take paid private coaching", "serious"],
    ["harassment", "Harassment or bullying", "serious"],
    ["discrimination", "Discrimination", "serious"],
    ["exam-irregularity", "Exam or result irregularity", "serious"],
    ["classes-not-held", "Classes or labs not held"],
    ["facilities", "Promised facilities missing"],
    ["unsafe-campus", "Unsafe building, hostel or transport"],
  ]),
  sector("health", "Health care", [
    ["overcharging", "Overcharging or hidden bill"],
    ["unneeded-tests", "Unneeded tests or treatment pushed", "serious"],
    ["negligence", "Negligent treatment", "serious"],
    ["bribe", "Extra money asked for service or a bed", "serious"],
    ["expired-medicine", "Expired or fake medicine", "serious"],
    ["records-withheld", "Reports or patient held until payment", "serious"],
    ["behaviour", "Abusive or careless behaviour"],
    ["cleanliness", "Unclean or unsafe conditions"],
    ["waiting", "Very long wait or nobody on duty"],
  ]),
  sector("government", "Government services", [
    ["bribe", "Bribe asked", "serious"],
    ["middleman", "Pushed to use a broker", "serious"],
    ["extra-fee", "Charge above the official fee", "serious"],
    ["delay", "File or service delayed without reason"],
    ["refused", "Service refused"],
    ["behaviour", "Rude or abusive behaviour"],
  ]),
  sector("police-legal", "Police and legal", [
    ["bribe", "Bribe asked", "serious"],
    ["extortion", "Extortion or threat", "serious"],
    ["complaint-refused", "Complaint or case not taken", "serious"],
    ["abuse-of-power", "Abuse of power", "serious"],
    ["delay", "Unreasonable delay"],
  ]),
  sector("workplace", "Workplace", [
    ["unpaid-wages", "Salary or overtime unpaid or late", "serious"],
    ["harassment", "Harassment or bullying", "serious"],
    ["discrimination", "Discrimination", "serious"],
    ["unsafe", "Unsafe working conditions", "serious"],
    ["documents-held", "Certificates or deposit held", "serious"],
    ["fake-job", "Fake job or training fee", "serious"],
    ["excess-hours", "Forced long hours or no leave"],
  ]),
  sector("shopping-food", "Shops and food", [
    ["overcharging", "Charged above the marked price"],
    ["fake-product", "Fake or copied product", "serious"],
    ["expired", "Expired or spoiled goods or food", "serious"],
    ["short-weight", "Short weight or measure", "serious"],
    ["no-refund", "Refund or warranty refused"],
    ["hygiene", "Poor hygiene"],
    ["behaviour", "Rude behaviour"],
  ]),
  sector("housing-hotels", "Housing and hotels", [
    ["deposit", "Deposit not returned", "serious"],
    ["hidden-charges", "Hidden charges"],
    ["misleading", "Room or building not as shown"],
    ["safety", "Fire or safety risk"],
    ["privacy", "Privacy violation", "serious"],
    ["hygiene", "Dirty or unhealthy"],
  ]),
  sector("transport", "Transport", [
    ["overfare", "Fare above the official rate"],
    ["extortion", "Toll or extortion demanded", "serious"],
    ["reckless", "Reckless driving", "serious"],
    ["harassment", "Harassment", "serious"],
    ["cancelled", "Cancelled or very late"],
    ["lost-goods", "Luggage or goods lost"],
  ]),
  sector("money", "Banks and finance", [
    ["hidden-fees", "Hidden fees"],
    ["money-missing", "Money missing or wrongly taken", "serious"],
    ["mis-selling", "Misleading loan, insurance or scheme", "serious"],
    ["bribe", "Extra money asked for a loan or service", "serious"],
    ["withdrawal", "Withdrawal refused or delayed", "serious"],
    ["behaviour", "Poor or rude service"],
  ]),
  sector("utilities", "Utilities and internet", [
    ["false-bill", "Wrong or inflated bill"],
    ["outage", "Frequent outage"],
    ["connection-bribe", "Extra money for connection or repair", "serious"],
    ["not-as-sold", "Speed or service not as sold"],
    ["cancel-refused", "Cannot cancel"],
  ]),
  sector("community", "NGOs and community", [
    ["funds-misuse", "Donations or funds misused", "serious"],
    ["aid-bribe", "Money asked for aid or membership benefit", "serious"],
    ["favouritism", "Favouritism in who gets help", "serious"],
    ["false-claims", "Work claimed but not done", "serious"],
    ["behaviour", "Poor treatment of people"],
  ]),
  sector("industry-environment", "Factories and environment", [
    ["pollution", "Water, air or noise pollution", "serious"],
    ["waste", "Waste dumping", "serious"],
    ["worker-safety", "Workers at risk", "serious"],
    ["child-labour", "Child labour", "serious"],
    ["encroachment", "Land, canal or road occupied", "serious"],
  ]),
];

const BY_ID = new Map(
  ISSUE_SECTORS.flatMap((item) =>
    item.issues.map((issue) => [issue.id, { sector: item, issue }] as const),
  ),
);

export function findIssue(id: string | null | undefined) {
  return id ? (BY_ID.get(id) ?? null) : null;
}

export function issueLabel(id: string | null | undefined): string | null {
  const found = findIssue(id);
  return found ? `${found.sector.label} · ${found.issue.label}` : null;
}

const SECTOR_FOR_CATEGORY: Record<string, string> = {
  universities: "education",
  schools: "education",
  "hospitals-healthcare": "health",
  government: "government",
  "offices-organizations": "workplace",
  shops: "shopping-food",
  "restaurants-cafes": "shopping-food",
  hotels: "housing-hotels",
  transport: "transport",
  "community-ngos": "community",
  "factories-industry": "industry-environment",
};

/** All sectors, the one that fits the place's category first. */
export function sectorsFor(category: string): IssueSector[] {
  const first = SECTOR_FOR_CATEGORY[category];
  if (!first) return ISSUE_SECTORS;
  return [...ISSUE_SECTORS].sort((a, b) => Number(b.id === first) - Number(a.id === first));
}
