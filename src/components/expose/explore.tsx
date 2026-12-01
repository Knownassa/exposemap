import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useRouter } from "@tanstack/react-router";
import {
  ArrowUpRight,
  Building2,
  ChevronDown,
  Factory,
  GraduationCap,
  HeartHandshake,
  Hotel,
  Landmark,
  List,
  Map as MapIcon,
  MapPin,
  Search,
  SlidersHorizontal,
  Star,
  Store,
  Trees,
  Utensils,
  Bus,
  Wrench,
  School,
  Hospital,
} from "lucide-react";

import { Header } from "./header";
import { WriteReview } from "./write-review";
import { MapView } from "./map-view";
import { Button } from "@/components/ui/button";
import type { Category, CategoryId, Place } from "@/domain/types";
import { searchPlacesFn } from "@/api/places";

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

const categoryIcons: Record<CategoryId, typeof Building2> = {
  "offices-organizations": Building2,
  universities: GraduationCap,
  "hospitals-healthcare": Hospital,
  shops: Store,
  "community-ngos": HeartHandshake,
  "restaurants-cafes": Utensils,
  hotels: Hotel,
  government: Landmark,
  schools: School,
  "factories-industry": Factory,
  services: Wrench,
  culture: Trees,
  transport: Bus,
  other: MapPin,
};

export function Explore({ initialPlaces, categories, coverage, hasOsmExport }: Props) {
  const router = useRouter();
  const [places, setPlaces] = useState(initialPlaces);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");
  const [selected, setSelected] = useState<Place | null>(null);
  const [view, setView] = useState<"map" | "list">("map");
  const [writing, setWriting] = useState(false);
  const [writePlace, setWritePlace] = useState<Place | null>(null);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState("");
  const firstSearch = useRef(true);

  useEffect(() => {
    if (firstSearch.current && !query && !category) {
      firstSearch.current = false;
      return;
    }
    const controller = new AbortController();
    const timer = setTimeout(() => {
      setSearching(true);
      setSearchError("");
      searchPlacesFn({
        data: {
          query,
          ...(category ? { category: category as CategoryId } : {}),
          limit: 300,
        },
      })
        .then((results) => {
          if (!controller.signal.aborted) setPlaces(results);
        })
        .catch(() => {
          if (!controller.signal.aborted) {
            setSearchError("Search is temporarily unavailable. Existing results remain visible.");
          }
        })
        .finally(() => {
          if (!controller.signal.aborted) setSearching(false);
        });
    }, 220);
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [query, category]);

  const active = selected && places.some((place) => place.id === selected.id) ? selected : null;

  function reset() {
    setQuery("");
    setCategory("");
  }

  function openReview(place: Place | null) {
    setWritePlace(place);
    setWriting(true);
  }

  const resultLabel = useMemo(() => {
    const placeWord = places.length === 1 ? "place" : "places";
    return `${places.length} ${placeWord}${category ? ` · ${categories.find((item) => item.id === category)?.label ?? category}` : " · All categories"}`;
  }, [places.length, category, categories]);

  return (
    <>
      <Header query={query} onQuery={setQuery} onWrite={() => openReview(active)} />
      <div className="explore-filters">
        <label className="filter-control">
          <MapPin aria-hidden="true" />
          <span className="visually-hidden">Location coverage</span>
          <span className="coverage-label">
            Coverage · {coverage.placeCount} places
          </span>
        </label>
        <label className="filter-control">
          <SlidersHorizontal aria-hidden="true" />
          <select
            aria-label="Place category"
            value={category}
            onChange={(event) => setCategory(event.target.value)}
          >
            <option value="">All categories</option>
            {categories.map((item) => (
              <option key={item.id} value={item.id}>
                {item.label}
              </option>
            ))}
          </select>
        </label>
        {(query || category) && (
          <Button variant="ghost" onClick={reset}>
            Reset
          </Button>
        )}
        <div className="filter-spacer" />
        <span className="subtle-label filter-summary" aria-live="polite">
          {searching ? "Searching…" : resultLabel}
        </span>
        <div className="mobile-view-switch" aria-label="Exploration view">
          <Button
            variant={view === "map" ? "outline" : "ghost"}
            aria-pressed={view === "map"}
            onClick={() => setView("map")}
          >
            <MapIcon />
            Map
          </Button>
          <Button
            variant={view === "list" ? "outline" : "ghost"}
            aria-pressed={view === "list"}
            onClick={() => setView("list")}
          >
            <List />
            List ({places.length})
          </Button>
        </div>
      </div>
      <main className="explore-layout" data-view={view}>
        <section className="results-pane" aria-label="Place results">
          <div className="results-heading">
            <div className="eyebrow">
              <span>Explore the map</span>
            </div>
            <h1>Explore places</h1>
            <p aria-live="polite">{searching ? "Searching the directory…" : resultLabel}</p>
            {searchError && (
              <p className="notice notice-warn mt-3" role="status">
                {searchError}
              </p>
            )}
          </div>
          {places.length ? (
            places.map((place) => {
              const Icon = categoryIcons[place.category] ?? MapPin;
              return (
                <article
                  key={place.id}
                  className={`result-item ${active?.id === place.id ? "selected" : ""}`}
                >
                  <div className="result-top">
                    <div className="category-icon">
                      <Icon size={20} aria-hidden="true" />
                    </div>
                    <div>
                      <h2 className="result-name">
                        <Link to="/places/$slug" params={{ slug: place.slug }}>
                          {place.name}
                        </Link>
                      </h2>
                      <p className="result-category">{place.categoryLabel}</p>
                    </div>
                  </div>
                  <div className="rating-line">
                    {place.averageRating !== null ? (
                      <>
                        <Star />
                        <strong>{place.averageRating.toFixed(1)}</strong>
                        <span className="rating-count">
                          · {place.reviewCount} published{" "}
                          {place.reviewCount === 1 ? "review" : "reviews"}
                        </span>
                      </>
                    ) : (
                      <span className="rating-count">No published reviews yet</span>
                    )}
                  </div>
                  <div className="result-meta">
                    <p>
                      {place.address ?? place.locality ?? "Address unavailable"}
                      {place.source.provider === "openstreetmap" ? " · OpenStreetMap" : ""}
                    </p>
                    <Button
                      variant="ghost"
                      aria-label={`Show ${place.name} on map`}
                      onClick={() => {
                        setSelected(place);
                        setView("map");
                      }}
                    >
                      <MapPin />
                      Show on map
                    </Button>
                  </div>
                </article>
              );
            })
          ) : (
            <div className="empty-state">
              <Search size={28} />
              <h2>No matching places</h2>
              <p>
                Try another name, address, category or location. Coverage is currently limited to imported OpenStreetMap records.
              </p>
              <Button variant="outline" onClick={reset}>
                Clear filters
              </Button>
            </div>
          )}
          <div className="list-footer">
            <p>Can’t find the place you’re looking for?</p>
            <Button variant="link" onClick={() => openReview(active)}>
              Request a missing place
              <ArrowUpRight />
            </Button>
            <p className="mt-3">
              Place facts ©{" "}
              <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">
                OpenStreetMap contributors
              </a>{" "}
              ({coverage.sourceLicense ?? "ODbL"}). Reviews are independent user opinions.
              {hasOsmExport && (
                <>
                  {" "}
                  <a href="/data.osm.json" className="underline">
                    Download the source extract
                  </a>
                  .
                </>
              )}
            </p>
          </div>
        </section>
        <section className="map-area" aria-label="Map of places">
          <MapView places={places} selectedId={active?.id ?? null} onSelect={setSelected} />
          <div className="map-note">
            <MapPin />
            <span>
              {coverage.placeCount} places · {coverage.publishedReviewCount} published reviews
            </span>
          </div>
          {active && (
            <div className="map-selection">
              <div className="flex justify-between gap-2">
                <h2>{active.name}</h2>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label="Dismiss selected place"
                  onClick={() => setSelected(null)}
                >
                  <ChevronDown />
                </Button>
              </div>
              <p>
                {active.categoryLabel}
                {active.address ? ` · ${active.address}` : ""}
              </p>
              <Button variant="outline" asChild>
                <Link to="/places/$slug" params={{ slug: active.slug }}>
                  View place & reviews
                  <ArrowUpRight />
                </Link>
              </Button>
            </div>
          )}
        </section>
      </main>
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
    </>
  );
}
