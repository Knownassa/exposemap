#!/usr/bin/env bun
/**
 * Builds db/seed/places-bloomsbury.json from a live OpenStreetMap API extract.
 *
 * The extract is a genuine regional dataset (central Bloomsbury, London) and is
 * redistributed under ODbL-1.0 with attribution. The checked-in JSON keeps the
 * seed reproducible without hitting a public API on every install.
 *
 * Usage: bun run scripts/import-osm.ts
 */
import { XMLParser } from "fast-xml-parser";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { getRegion } from "./regions";

const regionName = process.argv[2] ?? "bloomsbury";
const REGION = getRegion(regionName);
const BBOX = REGION.bbox;
const CACHE = path.join(process.cwd(), ".cache", `osm-${REGION.name}.xml`);
const OUTPUT = path.join(process.cwd(), REGION.output);
const USER_AGENT = "ExposeMapLocalDev/1.0 (local MVP development)";

type OsmTags = Record<string, string>;
interface OsmRawTag {
  k?: string | number;
  v?: string | number;
}
interface OsmRawNode {
  id: string | number;
  lat?: string | number;
  lon?: string | number;
  tag?: OsmRawTag[];
}
interface OsmRawNd {
  ref: string | number;
}
interface OsmRawWay {
  id: string | number;
  nd?: OsmRawNd[];
  tag?: OsmRawTag[];
}
interface OsmRawMember {
  type?: string;
  ref: string | number;
}
interface OsmRawRelation {
  id: string | number;
  member?: OsmRawMember[];
  tag?: OsmRawTag[];
}
interface OsmElement {
  type: "node" | "way" | "relation";
  id: number;
  lat?: number;
  lon?: number;
  center?: { lat: number; lon: number };
  tags?: OsmTags;
}

type CategoryId =
  | "offices-organizations"
  | "universities"
  | "hospitals-healthcare"
  | "shops"
  | "community-ngos"
  | "restaurants-cafes"
  | "hotels"
  | "government"
  | "schools"
  | "factories-industry"
  | "services"
  | "culture"
  | "transport"
  | "other";

const categoryRules: Array<[CategoryId, (t: OsmTags) => boolean]> = [
  [
    "universities",
    (t) =>
      ["university", "college", "language_school", "research_institute"].includes(t.amenity ?? ""),
  ],
  [
    "hospitals-healthcare",
    (t) =>
      ["hospital", "clinic", "doctors", "dentist", "pharmacy"].includes(t.amenity ?? "") ||
      Boolean(t.healthcare),
  ],
  ["schools", (t) => ["school", "kindergarten", "childcare"].includes(t.amenity ?? "")],
  [
    "government",
    (t) =>
      ["townhall", "courthouse", "police", "fire_station", "post_office", "embassy"].includes(
        t.amenity ?? "",
      ) || ["government", "diplomatic", "administrative"].includes(t.office ?? ""),
  ],
  [
    "community-ngos",
    (t) =>
      ["ngo", "charity", "association", "foundation", "political_party", "religious"].includes(
        t.office ?? "",
      ) ||
      ["community_centre", "social_facility", "place_of_worship"].includes(t.amenity ?? "") ||
      Boolean(t.club),
  ],
  [
    "offices-organizations",
    (t) => Boolean(t.office) || ["office", "commercial", "coworking"].includes(t.building ?? ""),
  ],
  [
    "restaurants-cafes",
    (t) =>
      ["restaurant", "cafe", "fast_food", "pub", "bar", "food_court", "ice_cream"].includes(
        t.amenity ?? "",
      ),
  ],
  ["hotels", (t) => ["hotel", "hostel", "guest_house", "apartment"].includes(t.tourism ?? "")],
  [
    "culture",
    (t) =>
      [
        "museum",
        "gallery",
        "attraction",
        "artwork",
        "theatre",
        "arts_centre",
        "cinema",
        "library",
      ].includes(t.tourism ?? "") ||
      ["theatre", "arts_centre", "cinema", "library", "public_art"].includes(t.amenity ?? ""),
  ],
  ["shops", (t) => Boolean(t.shop)],
  [
    "factories-industry",
    (t) => Boolean(t.industrial) || ["factory", "works", "warehouse"].includes(t.building ?? ""),
  ],
  [
    "transport",
    (t) =>
      ["bus_station", "taxi", "bicycle_rental", "car_rental", "ferry_terminal"].includes(
        t.amenity ?? "",
      ) || Boolean(t.public_transport),
  ],
  ["services", (t) => Boolean(t.craft) || ["laundry", "dry_cleaning"].includes(t.shop ?? "")],
];

const perCategoryLimit: Partial<Record<CategoryId, number>> = {
  "offices-organizations": 34,
  universities: 16,
  "hospitals-healthcare": 22,
  shops: 34,
  "restaurants-cafes": 24,
  hotels: 12,
  government: 12,
  "community-ngos": 12,
  culture: 18,
  schools: 8,
  "factories-industry": 6,
  transport: 8,
  services: 8,
};

function categoryFor(tags: OsmTags): CategoryId {
  for (const [id, matches] of categoryRules) if (matches(tags)) return id;
  return "other";
}

function clean(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.replace(/\s+/g, " ").trim();
  return trimmed.length ? trimmed : undefined;
}

function websiteOf(tags: OsmTags): string | undefined {
  const candidate = clean(tags.website) ?? clean(tags["contact:website"]);
  if (!candidate) return undefined;
  try {
    const url = new URL(candidate.startsWith("http") ? candidate : `https://${candidate}`);
    if (url.protocol !== "http:" && url.protocol !== "https:") return undefined;
    return url.toString();
  } catch {
    return undefined;
  }
}

function addressOf(tags: OsmTags): string | undefined {
  const house = clean(tags["addr:housenumber"]);
  const street = clean(tags["addr:street"]);
  const line = [house, street].filter(Boolean).join(" ");
  return clean(line) ?? clean(tags["addr:full"]);
}

function localityOf(tags: OsmTags): string {
  return (
    clean(tags["addr:suburb"]) ??
    clean(tags["addr:city"]) ??
    clean(tags["addr:place"]) ??
    REGION.osmLocalityFallback
  );
}

function aliasesOf(tags: OsmTags, name: string): string[] {
  const values = [
    tags.alt_name,
    tags.old_name,
    tags.short_name,
    tags["name:en"],
    tags["name:bn"],
    tags["name:fr"],
    tags.brand,
    tags.operator,
  ];
  return [...new Set(values.flatMap((value) => (value ? value.split(";") : [])).map(clean))]
    .filter((value): value is string => Boolean(value) && value !== name)
    .slice(0, 6);
}

function slugBase(name: string): string {
  return name
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 90);
}

async function fetchXml(): Promise<string> {
  try {
    return await readFile(CACHE, "utf8");
  } catch {
    const query = new URLSearchParams({
      bbox: `${BBOX.west},${BBOX.south},${BBOX.east},${BBOX.north}`,
    });
    const response = await fetch(`https://api.openstreetmap.org/api/0.6/map?${query}`, {
      headers: { "user-agent": USER_AGENT },
    });
    if (!response.ok) throw new Error(`OSM API ${response.status}: ${await response.text()}`);
    const xml = await response.text();
    await mkdir(path.dirname(CACHE), { recursive: true });
    await writeFile(CACHE, xml);
    console.log(`Fetched ${(xml.length / 1_000_000).toFixed(1)} MB from the OpenStreetMap API.`);
    return xml;
  }
}

function parse(xml: string): { elements: OsmElement[]; timestamp: string } {
  const parser = new XMLParser({
    ignoreAttributes: false,
    attributeNamePrefix: "",
    isArray: (name) =>
      name === "node" ||
      name === "way" ||
      name === "relation" ||
      name === "tag" ||
      name === "nd" ||
      name === "member",
  });
  const doc = parser.parse(xml) as {
    osm: {
      timestamp?: string;
      node?: OsmRawNode[];
      way?: OsmRawWay[];
      relation?: OsmRawRelation[];
    };
  };
  const elements: OsmElement[] = [];
  const tagsOf = (tags: OsmRawTag[] | undefined): OsmTags =>
    Object.fromEntries((tags ?? []).map((tag) => [String(tag.k), String(tag.v ?? "")]));
  const nodeCoordinates = new Map<number, { lat: number; lon: number }>();

  for (const node of doc.osm.node ?? []) {
    const id = Number(node.id);
    const lat = Number(node.lat);
    const lon = Number(node.lon);
    if (Number.isFinite(lat) && Number.isFinite(lon)) nodeCoordinates.set(id, { lat, lon });
    elements.push({
      type: "node",
      id,
      lat,
      lon,
      tags: tagsOf(node.tag),
    });
  }

  const wayCenters = new Map<number, { lat: number; lon: number }>();
  for (const way of doc.osm.way ?? []) {
    const coordinates = (way.nd ?? [])
      .map((nd: OsmRawNd) => nodeCoordinates.get(Number(nd.ref)))
      .filter((value: unknown): value is { lat: number; lon: number } => Boolean(value));
    const center = coordinates.length
      ? {
          lat:
            coordinates.reduce((sum: number, c: { lat: number }) => sum + c.lat, 0) /
            coordinates.length,
          lon:
            coordinates.reduce((sum: number, c: { lon: number }) => sum + c.lon, 0) /
            coordinates.length,
        }
      : undefined;
    if (center) wayCenters.set(Number(way.id), center);
    elements.push({
      type: "way",
      id: Number(way.id),
      center,
      tags: tagsOf(way.tag),
    });
  }

  for (const relation of doc.osm.relation ?? []) {
    const coordinates = (relation.member ?? [])
      .map((member: OsmRawMember) =>
        member.type === "node"
          ? nodeCoordinates.get(Number(member.ref))
          : member.type === "way"
            ? wayCenters.get(Number(member.ref))
            : undefined,
      )
      .filter((value: unknown): value is { lat: number; lon: number } => Boolean(value));
    const center = coordinates.length
      ? {
          lat:
            coordinates.reduce((sum: number, c: { lat: number }) => sum + c.lat, 0) /
            coordinates.length,
          lon:
            coordinates.reduce((sum: number, c: { lon: number }) => sum + c.lon, 0) /
            coordinates.length,
        }
      : undefined;
    if (center) wayCenters.set(Number(relation.id), center);
    elements.push({
      type: "relation",
      id: Number(relation.id),
      center,
      tags: tagsOf(relation.tag),
    });
  }
  return { elements, timestamp: doc.osm.timestamp ?? new Date().toISOString() };
}

async function main() {
  const xml = await fetchXml();
  const { elements, timestamp } = parse(xml);

  const candidates = elements
    .map((element) => {
      const tags = element.tags ?? {};
      const name = clean(tags.name);
      if (!name) return null;
      const lat = element.lat ?? element.center?.lat;
      const lon = element.lon ?? element.center?.lon;
      if (typeof lat !== "number" || typeof lon !== "number") return null;
      if (
        !Number.isFinite(lat) ||
        !Number.isFinite(lon) ||
        lat < BBOX.south ||
        lat > BBOX.north ||
        lon < BBOX.west ||
        lon > BBOX.east
      )
        return null;
      const category = categoryFor(tags);
      const website = websiteOf(tags);
      const address = addressOf(tags);
      const rank =
        (website ? 3 : 0) +
        (address ? 2 : 0) +
        (tags.wikidata || tags.wikipedia ? 2 : 0) +
        (tags.tourism ? 1 : 0) +
        (category !== "other" ? 2 : 0);
      return {
        category,
        rank,
        source: "openstreetmap" as const,
        sourceExternalId: `${element.type}/${element.id}`,
        sourceUrl: `https://www.openstreetmap.org/${element.type}/${element.id}`,
        name,
        aliases: aliasesOf(tags, name),
        latitude: Number(lat.toFixed(7)),
        longitude: Number(lon.toFixed(7)),
        locality: localityOf(tags),
        address: address ?? null,
        postcode: clean(tags["addr:postcode"]) ?? null,
        website: website ?? null,
        phone: clean(tags.phone) ?? clean(tags["contact:phone"]) ?? null,
        organization: clean(tags.brand) ?? clean(tags.operator) ?? null,
        osmTags: {
          ...(tags.amenity ? { amenity: tags.amenity } : {}),
          ...(tags.office ? { office: tags.office } : {}),
          ...(tags.shop ? { shop: tags.shop } : {}),
          ...(tags.tourism ? { tourism: tags.tourism } : {}),
          ...(tags.healthcare ? { healthcare: tags.healthcare } : {}),
          ...(tags.wikidata ? { wikidata: tags.wikidata } : {}),
        },
      };
    })
    .filter((entry): entry is NonNullable<typeof entry> => entry !== null)
    .sort((a, b) => b.rank - a.rank || a.name.localeCompare(b.name));

  const seenIds = new Set<string>();
  const seenNames = new Set<string>();
  const counts = new Map<CategoryId, number>();
  const selected: typeof candidates = [];
  for (const candidate of candidates) {
    const key = candidate.name.toLowerCase();
    if (seenIds.has(candidate.sourceExternalId) || seenNames.has(key)) continue;
    const used = counts.get(candidate.category) ?? 0;
    const limit = perCategoryLimit[candidate.category] ?? 10;
    if (used >= limit) continue;
    seenIds.add(candidate.sourceExternalId);
    seenNames.add(key);
    counts.set(candidate.category, used + 1);
    selected.push(candidate);
  }

  const slugCounts = new Map<string, number>();
  const places = selected
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((place) => {
      const base = slugBase(place.name) || "place";
      const used = slugCounts.get(base) ?? 0;
      slugCounts.set(base, used + 1);
      return {
        ...place,
        slug: used ? `${base}-${used + 1}` : base,
      };
    });

  const output = {
    $comment:
      `Genuine OpenStreetMap POI extract for ${REGION.name}. Data © OpenStreetMap contributors, ODbL-1.0. Generated by scripts/import-osm.ts.`,
    attribution: "© OpenStreetMap contributors",
    license: "ODbL-1.0",
    licenseUrl: "https://opendatacommons.org/licenses/odbl/1-0/",
    bbox: BBOX,
    countryCode: REGION.countryCode,
    osmTimestamp: timestamp,
    generatedAt: new Date().toISOString(),
    count: places.length,
    places,
  };

  await mkdir(path.dirname(OUTPUT), { recursive: true });
  await writeFile(OUTPUT, `${JSON.stringify(output, null, 2)}\n`);
  console.log(`Wrote ${places.length} places to ${path.relative(process.cwd(), OUTPUT)}`);
  console.log(Object.fromEntries([...counts.entries()].sort()));
}

await main();
