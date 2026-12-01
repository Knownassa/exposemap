import { Link } from "@tanstack/react-router";
import { Compass, PencilLine, Search, X, Info } from "lucide-react";
import { Brand } from "./brand";
import { Button } from "@/components/ui/button";
import { isDemo } from "@/data/demo";
export function Header({
  query,
  onQuery,
  onWrite,
}: {
  query?: string;
  onQuery?: (query: string) => void;
  onWrite: () => void;
}) {
  return (
    <>
      <header className="app-header">
        <Brand />
        {onQuery ? (
          <form className="header-search" role="search" onSubmit={(e) => e.preventDefault()}>
            <Search aria-hidden="true" />
            <input
              aria-label="Search places, organizations or locations"
              placeholder="Search places, organizations or locations"
              value={query ?? ""}
              onChange={(e) => onQuery(e.target.value)}
            />
            {query && (
              <Button
                className="clear-search"
                size="icon"
                variant="ghost"
                aria-label="Clear search"
                onClick={() => onQuery("")}
              >
                <X />
              </Button>
            )}
          </form>
        ) : (
          <Button variant="outline" asChild className="hidden sm:inline-flex">
            <Link to="/explore">
              <Search />
              Search places
            </Link>
          </Button>
        )}
        <nav className="header-actions" aria-label="Main navigation">
          <Link to="/explore" className="explore-link">
            <Compass size={17} />
            Explore
          </Link>
          <Button onClick={onWrite}>
            <PencilLine />
            Write a review
          </Button>
        </nav>
      </header>
      <div className="prototype-strip">
        <Info size={14} className="shrink-0" />
        <span>
          <strong>{isDemo ? "Development preview" : "Prototype"}</strong>
          <span aria-hidden="true"> · </span>
          {isDemo
            ? "All places & reviews are fictional. Interactions are not saved."
            : "No live places or reviews. Backend not connected."}
        </span>
      </div>
    </>
  );
}
