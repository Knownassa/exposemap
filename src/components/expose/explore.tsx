import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useRouter } from "@tanstack/react-router";
import {
  ArrowUpRight,
  ChevronLeft,
  ChevronUp,
  Compass,
  ExternalLink,
  MapPin,
  PanelLeftOpen,
  Search,
  Star,
  X,
} from "lucide-react";

import { Header } from "./header";
import { WriteReview } from "./write-review";
import { MapView } from "./map-view";
import { MarkerIcon } from "./marker-icon";
import { ExposeThis } from "./expose-this";
import { classifyPlaceReputation, REPUTATION_TOKENS } from "@/domain/reputation";
import type { Category, CategoryId, MapBounds, Place } from "@/domain/types";
import { searchPlacesFn, discoverPlacesFn, resolvePlaceFn } from "@/api/places";
import { googleMapsSearchUrl } from "@/lib/external-search";

interface Coverage {
  placeCount: number;
  categoryCount: number;
  publishedReviewCount: number;
  sourceAttribution: string | null;
  sourceLicense: string | null;
  osmTimestamp: string | null;
}

interface Props {
  initialPlaces: Place[];
  categories: Category[];
  coverage: Coverage;
  hasOsmExport?: boolean;
}

const LEGEND = [
  { label: "Excellent", color: "#C9F36A" },
  { label: "Good", color: "#68D5A0" },
  { label: "Mixed", color: "#F3CF65" },
  { label: "Poor", color: "#FFAA60" },
  { label: "Very poor", color: "#FF646B" },
  { label: "Limited", color: "#929BA8" },
];

export function Explore({ initialPlaces, categories, coverage }: Props) {
  const router = useRouter();
  const [places, setPlaces] = useState(initialPlaces);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");
  const [mode, setMode] = useState<"explore" | "reputation">("explore");
  const [discoveryMode, setDiscoveryMode] = useState<"exposemap" | "google">("exposemap");
  const [selected, setSelected] = useState<Place | null>(null);
  const [sheet, setSheet] = useState<"peek" | "open">("peek");
  const [collapsed, setCollapsed] = useState(false);
  const [writing, setWriting] = useState(false);
  const [writePlace, setWritePlace] = useState<Place | null>(null);
  const [exposeThisOpen, setExposeThisOpen] = useState(false);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState("");
  const firstSearch = useRef(true);
  const [viewportBounds, setViewportBounds] = useState<MapBounds | null>(null);
  const [viewportZoom, setViewportZoom] = useState<number | null>(null);
  const [areaSearching, setAreaSearching] = useState(false);
  const [areaError, setAreaError] = useState("");
  const [autoArea, setAutoArea] = useState(false);
  const [areaHint, setAreaHint] = useState("");
  const viewportRequest = useRef(0);
  const activeSearch = useRef<AbortController | null>(null);
  const lastViewportKey = useRef("");

  useEffect(() => {
    viewportRequest.current += 1;
    activeSearch.current?.abort();
    lastViewportKey.current = "";
    setAreaSearching(false);
    if (firstSearch.current && !query && !category) {
      firstSearch.current = false;
      return;
    }
    let cancelled = false;
    const controller = new AbortController();
    activeSearch.current = controller;
    const timer = setTimeout(() => {
      setSearching(true);
      setSearchError("");
      searchPlacesFn({
        signal: controller.signal,
        data: {
          query,
          ...(category ? { category: category as CategoryId } : {}),
          limit: 300,
        },
      })
        .then((results) => {
          if (!cancelled) setPlaces(results);
        })
        .catch(() => {
          if (!cancelled) {
            setSearchError("Search is temporarily unavailable. Existing results remain visible.");
          }
        });
      discoverPlacesFn({
        signal: controller.signal,
        data: {
          query,
          ...(category ? { category: category as CategoryId } : {}),
        },
      })
        .then((result) => {
          if (!cancelled) {
            const externalResults = result.external ?? [];
            setPlaces((prev) => {
              const existingIds = new Set(prev.map((p) => p.id));
              const merged = externalResults.filter((p) => !existingIds.has(p.id));
              return [...prev, ...merged];
            });
          }
        })
        .catch(() => {
          if (!cancelled) {
            setSearchError("Search is temporarily unavailable. Existing results remain visible.");
          }
        })
        .finally(() => {
          if (!cancelled) setSearching(false);
        });
    }, 240);
    return () => {
      cancelled = true;
      controller.abort();
      clearTimeout(timer);
    };
  }, [query, category]);

  const active = selected && places.some((place) => place.id === selected.id) ? selected : null;

  const runViewportSearch = useCallback(
    async (bounds: MapBounds, zoom: number, cat: string) => {
      if (zoom < 9) {
        viewportRequest.current += 1;
        activeSearch.current?.abort();
        lastViewportKey.current = "";
        setAreaSearching(false);
        setAreaHint("Zoom in to search this area.");
        return;
      }
      setAreaHint("");
      const key = `${bounds.west.toFixed(3)},${bounds.south.toFixed(3)},${bounds.east.toFixed(3)},${bounds.north.toFixed(3)},${cat},${zoom >= 14 ? "high" : zoom >= 12 ? "mid" : "low"}`;
      if (key === lastViewportKey.current) return;
      lastViewportKey.current = key;
      activeSearch.current?.abort();
      const controller = new AbortController();
      activeSearch.current = controller;
      const req = ++viewportRequest.current;
      setAreaSearching(true);
      setAreaError("");
      const limit = zoom >= 14 ? 200 : zoom >= 12 ? 120 : 60;
      try {
        const results = await searchPlacesFn({
          signal: controller.signal,
          data: {
            query: "",
            ...(cat ? { category: cat as CategoryId } : {}),
            bounds,
            limit,
          },
        });
        if (req !== viewportRequest.current) return;
        setPlaces(results);
      } catch {
        if (req !== viewportRequest.current) return;
        lastViewportKey.current = "";
        setAreaError("Area search is temporarily unavailable.");
      } finally {
        if (req === viewportRequest.current) setAreaSearching(false);
      }
    },
    [setPlaces],
  );

  const reputation = useMemo(() => {
    const map = new Map<string, { label: string; accent: string; surface: string }>();
    for (const place of places) {
      const classification = classifyPlaceReputation(place);
      const tokens = REPUTATION_TOKENS[classification];
      map.set(place.id, {
        label: classification,
        accent: tokens.accent,
        surface: tokens.tintedSurface,
      });
    }
    return map;
  }, [places]);

  function reset() {
    setQuery("");
    setCategory("");
  }

  async function select(place: Place) {
    // If the place has an external source provider, resolve/create canonical place first.
    if (place.source && place.source.provider && place.source.provider !== "openstreetmap") {
      try {
        const result = await resolvePlaceFn({
          data: {
            name: place.name,
            latitude: place.latitude,
            longitude: place.longitude,
            category: place.category,
            sourceProvider: place.source.provider,
            sourceExternalId: place.source.externalId ?? place.id,
            sourceUrl: place.source.url ?? null,
            address: place.address ?? null,
            website: place.website ?? null,
            aliases: [],
            countryCode: null,
          },
        });

        // Navigate based on resolution status.
        if (result.status === "existing" || result.status === "created") {
          setSelected(place);
          router.navigate({
            to: "/places/$slug",
            params: { slug: result.slug },
          });
        } else if (result.status === "duplicate") {
          // Navigate to the first duplicate candidate.
          if (result.duplicateCandidates?.[0]) {
            setSelected(place);
            router.navigate({
              to: "/places/$slug",
              params: { slug: result.duplicateCandidates[0].slug },
            });
          }
        } else if (result.status === "uncertain") {
          // Close to existing but not certain — return the uncertain match.
          setSelected(place);
          router.navigate({
            to: "/places/$slug",
            params: { slug: result.slug },
          });
        }
      } catch {
        // Resolver failed; fall through to default selection behavior.
      }
    }

    // Default: just select the place.
    setSelected(place);
  }

  function openReview(place: Place | null) {
    setWritePlace(place);
    setWriting(true);
  }

  const resultLabel = useMemo(() => {
    const placeWord = places.length === 1 ? "place" : "places";
    const categoryLabel = category ? categories.find((item) => item.id === category)?.label : null;
    return `${places.length} ${placeWord}${categoryLabel ? ` in ${categoryLabel}` : ""}`;
  }, [places.length, category, categories]);

  return (
    <div className="atlas">
      <Header onWrite={() => openReview(active)} />

      <div className="atlas-map">
        <MapView
          places={places}
          selectedId={active?.id ?? null}
          onSelect={select}
          reputationMode={mode === "reputation"}
          onViewportChange={(bounds, zoom) => {
            setViewportBounds(bounds);
            setViewportZoom(zoom);
            if (autoArea && !query) {
              runViewportSearch(bounds, zoom, category);
            }
          }}
        />
      </div>

      {collapsed ? (
        <button
          type="button"
          className="panel-open"
          onClick={() => setCollapsed(false)}
          aria-expanded={false}
        >
          <PanelLeftOpen aria-hidden="true" />
          Open search
        </button>
      ) : (
        <aside
          className="discovery"
          data-sheet={sheet}
          data-collapsed={collapsed}
          aria-label="Place discovery"
        >
          <button
            type="button"
            className="discovery-handle"
            aria-label={sheet === "peek" ? "Expand results" : "Collapse results"}
            aria-expanded={sheet === "open"}
            onClick={() => setSheet(sheet === "peek" ? "open" : "peek")}
          >
            <span />
          </button>

          <div className="discovery-head">
            <div className="discovery-title">
              <h1>Explore</h1>
              <p aria-live="polite">{searching ? "Searching the directory…" : resultLabel}</p>
            </div>
            <button
              type="button"
              className="panel-toggle"
              aria-label="Collapse search panel"
              aria-expanded
              onClick={() => setCollapsed(true)}
            >
              <ChevronLeft aria-hidden="true" />
            </button>
          </div>

          <div className="discovery-search">
            <Search aria-hidden="true" />
            <input
              id="place-search"
              type="search"
              aria-label="Search places, organizations or locations"
              placeholder="Search places, organizations, address"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              autoComplete="off"
            />
            {query && (
              <button
                type="button"
                className="search-clear"
                aria-label="Clear search"
                onClick={() => setQuery("")}
              >
                <X aria-hidden="true" />
              </button>
            )}
          </div>

          <div className="segmented" role="group" aria-label="Discovery mode">
            <button
              type="button"
              aria-pressed={discoveryMode === "exposemap"}
              onClick={() => setDiscoveryMode("exposemap")}
            >
              <Compass aria-hidden="true" />
              ExposeMap
            </button>
            <button
              type="button"
              aria-pressed={discoveryMode === "google"}
              onClick={() => setDiscoveryMode("google")}
            >
              <ExternalLink aria-hidden="true" />
              Google discovery
            </button>
          </div>

          {discoveryMode === "google" && (
            <div className="notice" style={{ margin: "0 16px 8px" }}>
              <strong>Google discovery mode</strong>
              <p style={{ marginTop: 4, fontSize: 12 }}>
                Search places using Google's normal experience. ExposeMap cannot read Google's
                internal results. Use the <strong>Expose This!</strong> button to submit a Google
                Maps link for independent resolution.
              </p>
              <a
                href={googleMapsSearchUrl(query || "")}
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-sm btn-ghost"
                style={{ marginTop: 8 }}
              >
                <ExternalLink aria-hidden="true" />
                Open Google Maps
              </a>
            </div>
          )}

          {discoveryMode === "exposemap" && (
            <div className="segmented" role="group" aria-label="Map layer">
              <button
                type="button"
                aria-pressed={mode === "explore"}
                onClick={() => setMode("explore")}
              >
                <Compass aria-hidden="true" />
                Explore
              </button>
              <button
                type="button"
                aria-pressed={mode === "reputation"}
                onClick={() => setMode("reputation")}
              >
                <Star aria-hidden="true" />
                Reputation
              </button>
            </div>
          )}

          <div className="chips" role="group" aria-label="Filter by category">
            <button
              type="button"
              className="chip"
              aria-pressed={category === ""}
              onClick={() => setCategory("")}
            >
              All places
            </button>
            {categories.map((item) => (
              <button
                key={item.id}
                type="button"
                className="chip"
                aria-pressed={category === item.id}
                onClick={() => setCategory(category === item.id ? "" : item.id)}
              >
                <MarkerIcon category={item.id} size={14} />
                {item.label}
              </button>
            ))}
          </div>

          <div className="results-meta">
            <span>
              {searching ? <strong>Searching…</strong> : <strong>{resultLabel}</strong>}
              {mode === "reputation" ? " · colour shows reputation" : " · map centred on results"}
            </span>
            {(query || category) && (
              <button type="button" className="chip" onClick={reset} style={{ minHeight: 26 }}>
                Reset
              </button>
            )}
          </div>

          {searchError && (
            <p className="notice notice-warn" role="status" style={{ margin: "0 16px 8px" }}>
              {searchError}
            </p>
          )}

          <div className="results-list" role="listbox" aria-label="Place results">
            {places.length ? (
              places.map((place) => {
                const rep = reputation.get(place.id);
                const isSelected = active?.id === place.id;
                return (
                  <div
                    key={place.id}
                    role="option"
                    aria-selected={isSelected}
                    tabIndex={0}
                    className={`result-card ${isSelected ? "is-selected" : ""}`}
                    onClick={() => select(place)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault();
                        select(place);
                      }
                    }}
                    style={{ "--rep-accent": rep?.accent } as React.CSSProperties}
                  >
                    <div className="result-row">
                      <div className="result-marker">
                        <MarkerIcon
                          category={place.category}
                          size={22}
                          accent={mode === "reputation" ? rep?.accent : undefined}
                        />
                      </div>
                      <div className="result-text">
                        <h2>
                          <Link
                            to="/places/$slug"
                            params={{ slug: place.slug }}
                            onClick={(event) => event.stopPropagation()}
                          >
                            {place.name}
                          </Link>
                        </h2>
                        <p className="result-category">
                          {place.categoryLabel}
                          {place.locality ? ` · ${place.locality}` : ""}
                        </p>
                        <a
                          href={googleMapsSearchUrl(place.name + " " + (place.locality ?? ""))}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="result-open"
                          aria-label={`Open ${place.name} on Google Maps`}
                        >
                          <ExternalLink aria-hidden="true" />
                          Google Maps
                        </a>
                      </div>
                    </div>
                    <div className="result-foot">
                      {place.averageRating !== null ? (
                        <span className="rating-pill">
                          <Star aria-hidden="true" />
                          {place.averageRating.toFixed(1)}
                          <span className="rating-count" style={{ color: "var(--text-muted)" }}>
                            ({place.reviewCount})
                          </span>
                        </span>
                      ) : (
                        <span className="rating-pill is-muted">No reviews yet</span>
                      )}
                      <span className="result-open">
                        Details <ArrowUpRight aria-hidden="true" />
                      </span>
                    </div>
                  </div>
                );
              })
            ) : (
              <div className="empty-state">
                <Search aria-hidden="true" />
                <h2>No matching places</h2>
                <p>
                  Try another name, address, category or location. Coverage is currently limited to
                  imported OpenStreetMap records. You can also search the wider web for this place.
                </p>
                <div
                  style={{ display: "flex", gap: 8, flexWrap: "wrap", justifyContent: "center" }}
                >
                  <button type="button" className="btn btn-sm" onClick={reset}>
                    Clear filters
                  </button>
                  <a
                    href={googleMapsSearchUrl(query || "")}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn btn-sm btn-ghost"
                  >
                    <ExternalLink aria-hidden="true" />
                    Search on Google Maps
                  </a>
                </div>
              </div>
            )}
          </div>

          <div className="panel-footer">
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => {
                  if (viewportBounds && viewportZoom !== null)
                    runViewportSearch(viewportBounds, viewportZoom, category);
                }}
                disabled={!viewportBounds || areaSearching}
              >
                {areaSearching ? "Searching area…" : "Search this area"}
              </button>
              <label style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 12 }}>
                <input
                  type="checkbox"
                  checked={autoArea}
                  onChange={(e) => setAutoArea(e.target.checked)}
                />
                Auto-update
              </label>
            </div>
            {areaHint && <p className="panel-credit">{areaHint}</p>}
            {areaError && <p className="notice notice-warn">{areaError}</p>}
            <button type="button" className="btn btn-sm" onClick={() => openReview(active)}>
              <MapPin aria-hidden="true" />
              Can’t find it? Request a place
            </button>
            <button
              type="button"
              className="btn btn-sm btn-accent"
              onClick={() => setExposeThisOpen(true)}
            >
              <ExternalLink aria-hidden="true" />
              Expose This!
            </button>
            <p className="panel-credit">
              {coverage.placeCount} places · {coverage.publishedReviewCount} published reviews ·
              place facts ©{" "}
              <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">
                OpenStreetMap contributors
              </a>{" "}
              ({coverage.sourceLicense ?? "ODbL"}).
            </p>
          </div>
        </aside>
      )}

      {mode === "reputation" && (
        <div className="map-legend" role="note" aria-label="Reputation legend">
          <strong>Reputation</strong>
          {LEGEND.map((item) => (
            <span key={item.label} className="legend-item">
              <span className="legend-dot" style={{ background: item.color }} />
              {item.label}
            </span>
          ))}
        </div>
      )}

      {active && (
        <div
          className="place-preview"
          style={
            {
              "--rep-accent": reputation.get(active.id)?.accent,
              "--rep-surface": reputation.get(active.id)?.surface,
            } as React.CSSProperties
          }
        >
          <div className="place-preview-head">
            <MarkerIcon
              category={active.category}
              size={30}
              selected
              accent={mode === "reputation" ? reputation.get(active.id)?.accent : undefined}
            />
            <div style={{ flex: 1, minWidth: 0 }}>
              <h2>{active.name}</h2>
              <p>
                {active.categoryLabel}
                {active.locality ? ` · ${active.locality}` : ""}
              </p>
            </div>
            <button
              type="button"
              className="panel-toggle"
              aria-label="Dismiss selected place"
              onClick={() => setSelected(null)}
            >
              <ChevronUp aria-hidden="true" style={{ transform: "rotate(180deg)" }} />
            </button>
          </div>
          <div className="place-preview-rating">
            {active.averageRating !== null ? (
              <>
                <span className="rating-pill">
                  <Star aria-hidden="true" />
                  {active.averageRating.toFixed(1)}
                </span>
                <span>
                  {active.reviewCount} published {active.reviewCount === 1 ? "review" : "reviews"}
                </span>
              </>
            ) : (
              <span>No published reviews yet</span>
            )}
          </div>
          <div className="place-preview-actions">
            <button type="button" className="btn btn-sm" onClick={() => openReview(active)}>
              Write review
            </button>
            <Link
              to="/places/$slug"
              params={{ slug: active.slug }}
              className="btn btn-sm btn-accent"
            >
              View place
              <ArrowUpRight aria-hidden="true" />
            </Link>
          </div>
        </div>
      )}

      <WriteReview
        key={`${writing}-${writePlace?.id ?? "none"}`}
        open={writing}
        onOpenChange={setWriting}
        place={writePlace}
        places={places}
        onSubmitted={async () => {
          await router.invalidate();
        }}
      />

      <ExposeThis
        open={exposeThisOpen}
        onOpenChange={setExposeThisOpen}
        places={places}
        onResolved={async (slug) => {
          router.navigate({
            to: "/places/$slug",
            params: { slug },
          });
        }}
      />
    </div>
  );
}
