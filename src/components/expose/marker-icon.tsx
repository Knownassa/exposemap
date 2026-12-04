import type { CategoryId } from "@/domain/types";

/**
 * Original illustrated marker family for ExposeMap.
 *
 * Every category shares one construction so the set reads as a family:
 *  - the same rounded map-pin silhouette and 44×52 grid;
 *  - the same top-left highlight and bottom shadow;
 *  - a 24×24 glyph drawn with a consistent 1.8 stroke weight;
 *  - accent glyph colour, with reputation/selection swapping the fill only.
 */
export const MARKER_GLYPHS: Record<CategoryId, string[]> = {
  "offices-organizations": [
    "M6 21V6a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v15",
    "M4 21h16",
    "M9 8h2M13 8h2M9 12h2M13 12h2M9 16h2M13 16h2",
  ],
  universities: [
    "M3 9l9-4 9 4-9 4-9-4Z",
    "M7 11.5V16c0 1.4 2.2 2.6 5 2.6s5-1.2 5-2.6v-4.5",
    "M21 9v5",
  ],
  "hospitals-healthcare": [
    "M5 21V7a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v14",
    "M3 21h18",
    "M12 9v7",
    "M8.5 12.5h7",
  ],
  shops: ["M4 9.5 5.6 5h12.8L20 9.5", "M4 9.5h16", "M4 9.5V20h16V9.5", "M9 20v-5.5h6V20"],
  "community-ngos": [
    "M12 20s-6.2-3.7-6.2-8.3A3.6 3.6 0 0 1 12 8.9a3.6 3.6 0 0 1 6.2 2.8C18.2 16.3 12 20 12 20Z",
  ],
  "restaurants-cafes": [
    "M8 3v7a2 2 0 0 0 4 0V3",
    "M10 10v11",
    "M16.5 3c-1.4 1.6-1.4 5.2 0 6.4",
    "M16.5 9.4V21",
  ],
  hotels: [
    "M3 19v-9",
    "M3 15h18v4",
    "M21 19v-5a3 3 0 0 0-3-3h-7v4",
    "M6.5 9.5a1.8 1.8 0 1 0 0-.01",
  ],
  government: ["M3 21h18", "M4.5 21V9M19.5 21V9", "M3 9l9-5 9 5", "M8 21v-7M12 21v-7M16 21v-7"],
  schools: [
    "M4 5.5A1.5 1.5 0 0 1 5.5 4H11v17H5.5A1.5 1.5 0 0 1 4 19.5Z",
    "M20 5.5A1.5 1.5 0 0 0 18.5 4H13v17h5.5a1.5 1.5 0 0 0 1.5-1.5Z",
    "M13 4v17",
  ],
  "factories-industry": ["M3 21V10l5 3V10l5 3V8l6 4v9H3Z", "M7 21v-4h2.5v4"],
  services: [
    "M15 3a4 4 0 0 0-3.9 5L3.4 15.7a2 2 0 1 0 2.8 2.8L13.9 10.8A4 4 0 0 0 19 7l-2.4 2.4-2-2L17 5h-2Z",
  ],
  culture: [
    "M12 3l4.8 5.6h-2.9l3.7 4.6h-3.9l2.6 3.8H7.7l2.6-3.8H6.4l3.7-4.6H7.2L12 3Z",
    "M12 17v4",
  ],
  transport: [
    "M5 4h14a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Z",
    "M3 11h18",
    "M7 17v2.5M17 17v2.5",
    "M8 14.5h.01M16 14.5h.01",
  ],
  other: [
    "M12 21s7-6.2 7-11a7 7 0 1 0-14 0c0 4.8 7 11 7 11Z",
    "M12 12.4a2.4 2.4 0 1 0 0-4.8 2.4 2.4 0 0 0 0 4.8Z",
  ],
};

const PIN_PATH = "M22 50.5S36.5 35.2 36.5 23A14.5 14.5 0 1 0 7.5 23C7.5 35.2 22 50.5 22 50.5Z";
const INNER_PATH = "M22 36.6A13.1 13.1 0 1 0 22 10.4a13.1 13.1 0 0 0 0 26.2Z";

export interface MarkerTone {
  /** Outer pin fill. */
  pin: string;
  /** Outer pin stroke. */
  pinStroke: string;
  /** Inner disc fill. */
  disc: string;
  /** Glyph stroke. */
  glyph: string;
  /** Highlight stroke on top edge. */
  highlight: string;
}

export const MARKER_TONES: Record<"default" | "selected" | "muted", MarkerTone> = {
  default: {
    pin: "#ffffff",
    pinStroke: "#176b52",
    disc: "#eaf2ed",
    glyph: "#176b52",
    highlight: "#ffffff",
  },
  selected: {
    pin: "#176b52",
    pinStroke: "#0f503f",
    disc: "#ffffff",
    glyph: "#176b52",
    highlight: "#b8d7c9",
  },
  muted: {
    pin: "#ecefeb",
    pinStroke: "#c5cec7",
    disc: "#f7f7f3",
    glyph: "#6b786f",
    highlight: "#ffffff",
  },
};

export function markerToneFor(options: {
  selected?: boolean;
  accent?: string | null | undefined;
}): MarkerTone {
  if (options.selected) return MARKER_TONES.selected;
  if (options.accent) {
    return {
      pin: "#ffffff",
      pinStroke: options.accent,
      disc: "#f7f7f3",
      glyph: options.accent,
      highlight: options.accent,
    };
  }
  return MARKER_TONES.default;
}

/** SVG body strings, shared by the React component and MapLibre DOM markers. */
export function markerSvgBody(category: CategoryId, tone: MarkerTone): string {
  const glyph = MARKER_GLYPHS[category] ?? MARKER_GLYPHS.other;
  const paths = glyph.map((d) => `<path d="${d}"/>`).join("");
  return (
    `<ellipse cx="22" cy="49.5" rx="8.5" ry="2.4" fill="rgba(0,0,0,0.45)"/>` +
    `<path d="${PIN_PATH}" fill="${tone.pin}" stroke="${tone.pinStroke}" stroke-width="1.6"/>` +
    `<path d="M22 9.6a13.4 13.4 0 0 0-12.9 10" fill="none" stroke="${tone.highlight}" stroke-width="1.4" stroke-linecap="round" opacity="0.55"/>` +
    `<path d="${INNER_PATH}" fill="${tone.disc}" stroke="${tone.pinStroke}" stroke-width="1"/>` +
    `<g transform="translate(10 10.6)" fill="none" stroke="${tone.glyph}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${paths}</g>`
  );
}

export function markerMarkup(
  category: CategoryId,
  options: { selected?: boolean; accent?: string | null | undefined } = {},
): string {
  const tone = markerToneFor(options);
  return `<svg viewBox="0 0 44 52" aria-hidden="true" focusable="false">${markerSvgBody(
    category,
    tone,
  )}</svg>`;
}

export function MarkerIcon({
  category,
  selected = false,
  accent,
  size = 34,
  title,
  className,
}: {
  category: CategoryId;
  selected?: boolean;
  accent?: string | null | undefined;
  size?: number;
  title?: string;
  className?: string;
}) {
  const tone = markerToneFor({ selected, accent });
  const height = Math.round((size * 52) / 44);
  return (
    <svg
      viewBox="0 0 44 52"
      width={size}
      height={height}
      className={className}
      role={title ? "img" : undefined}
      aria-hidden={title ? undefined : true}
      focusable="false"
    >
      {title ? <title>{title}</title> : null}
      <g dangerouslySetInnerHTML={{ __html: markerSvgBody(category, tone) }} />
    </svg>
  );
}
