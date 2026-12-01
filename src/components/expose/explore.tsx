import { useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import {
  Building2,
  GraduationCap,
  Hospital,
  Store,
  HeartHandshake,
  MapPin,
  SlidersHorizontal,
  ArrowUpRight,
  Star,
  Search,
  List,
  Map as MapIcon,
  LocateFixed,
  ChevronDown,
} from "lucide-react";
import { Header } from "./header";
import { WriteReview } from "./write-review";
import { MapView } from "./map-view";
import { Button } from "@/components/ui/button";
import { categories, places, reviews, isDemo } from "@/data/demo";
import type { Category, Place } from "@/domain/types";
import { placeRating } from "@/domain/reviews";
const categoryIcons = {
  "Offices & Organizations": Building2,
  Universities: GraduationCap,
  Hospitals: Hospital,
  Shops: Store,
  "Community & NGOs": HeartHandshake,
};
export function Explore() {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");
  const [region, setRegion] = useState("london");
  const [selected, setSelected] = useState<Place | null>(null);
  const [view, setView] = useState<"map" | "list">("map");
  const [writing, setWriting] = useState(false);
  const filtered = useMemo(
    () =>
      places.filter(
        (p) =>
          (!category || p.category === category) &&
          `${p.name} ${p.category} ${p.locality}`
            .toLowerCase()
            .includes(query.trim().toLowerCase()),
      ),
    [query, category],
  );
  const active = selected && filtered.some((p) => p.id === selected.id) ? selected : null;
  function reset() {
    setQuery("");
    setCategory("");
  }
  return (
    <>
      <Header query={query} onQuery={setQuery} onWrite={() => setWriting(true)} />
      <div className="explore-filters">
        <label className="filter-control">
          <MapPin aria-hidden="true" />
          <select
            aria-label="Location area"
            value={region}
            onChange={(e) => setRegion(e.target.value)}
          >
            <option value="london">London map area</option>
            <option value="global">Worldwide</option>
          </select>
        </label>
        <label className="filter-control">
          <SlidersHorizontal aria-hidden="true" />
          <select
            aria-label="Place category"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
          >
            <option value="">All categories</option>
            {categories.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
        {(query || category) && (
          <Button variant="ghost" onClick={reset}>
            Reset
          </Button>
        )}
        <div className="filter-spacer" />
        <span className="subtle-label filter-summary">Global places & organizations</span>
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
            List ({filtered.length})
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
            <p>
              {filtered.length} {isDemo ? "fictional demo places" : "places"}
              {category ? ` · ${category}` : " · All categories"}
            </p>
          </div>
          {filtered.length ? (
            filtered.map((place) => {
              const Icon = categoryIcons[place.category as Category];
              const rating = placeRating(reviews.filter((r) => r.placeId === place.id));
              return (
                <article
                  key={place.id}
                  className={`result-item ${active?.id === place.id ? "selected" : ""}`}
                >
                  <div className="result-top">
                    <div className="category-icon">
                      <Icon size={20} />
                    </div>
                    <div>
                      <h2 className="result-name">
                        <Link to="/places/$slug" params={{ slug: place.slug }}>
                          {place.name}
                        </Link>
                      </h2>
                      <p className="result-category">{place.category}</p>
                    </div>
                  </div>
                  <div className="rating-line">
                    {rating.average !== null ? (
                      <>
                        <Star />
                        <strong>{rating.average.toFixed(1)}</strong>
                        <span className="rating-count">
                          · {rating.count} fictional {rating.count === 1 ? "review" : "reviews"}
                        </span>
                      </>
                    ) : (
                      <span className="rating-count">No reviews yet</span>
                    )}
                  </div>
                  <div className="result-meta">
                    <p>Fictional place · Address unavailable</p>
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
              <h2>{isDemo ? "No matching places" : "No live places yet"}</h2>
              <p>
                {isDemo
                  ? "Try another name or category. This preview only searches the fictional demo collection."
                  : "The public place repository is not connected."}
              </p>
              {isDemo && (
                <Button variant="outline" onClick={reset}>
                  Clear filters
                </Button>
              )}
            </div>
          )}
          <div className="list-footer">
            <p>Can’t find the place you’re looking for?</p>
            <Button variant="link" onClick={() => setWriting(true)}>
              Request a missing place
              <ArrowUpRight />
            </Button>
            <p className="mt-3">Demo coordinates are illustrative, not real business locations.</p>
          </div>
        </section>
        <section className="map-area" aria-label="Map of places">
          <MapView
            places={filtered}
            selectedId={active?.id ?? null}
            onSelect={setSelected}
            global={region === "global"}
          />
          <div className="map-note">
            <LocateFixed />
            <span>{isDemo ? "Fictional demo pins · London map area" : "No live place data"}</span>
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
              <p>{active.category} · Fictional demo</p>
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
        key={`${writing}-${active?.id ?? "none"}`}
        open={writing}
        onOpenChange={setWriting}
        place={active}
      />
    </>
  );
}
