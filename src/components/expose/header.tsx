import { Link } from "@tanstack/react-router";
import { Compass, LogIn, PencilLine, Search, ShieldCheck, UserRound, X } from "lucide-react";

import { Brand } from "./brand";
import { Button } from "@/components/ui/button";
import { useAuth } from "./auth-context";

export function Header({
  query,
  onQuery,
  onWrite,
}: {
  query?: string;
  onQuery?: (query: string) => void;
  onWrite: () => void;
}) {
  const { viewer, openAuth, openAccount, isModerator } = useAuth();
  return (
    <>
      <header className="app-header">
        <Brand />
        {onQuery ? (
          <form
            className="header-search"
            role="search"
            onSubmit={(event) => event.preventDefault()}
          >
            <Search aria-hidden="true" />
            <input
              aria-label="Search places, organizations or locations"
              placeholder="Search places, organizations or locations"
              value={query ?? ""}
              onChange={(event) => onQuery(event.target.value)}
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
          <Button variant="outline" asChild className="header-search-link">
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
          {isModerator && (
            <Link to="/moderation" className="explore-link">
              <ShieldCheck size={17} />
              Moderation
            </Link>
          )}
          {viewer ? (
            <Button variant="outline" onClick={openAccount}>
              <UserRound />
              Account
            </Button>
          ) : (
            <Button variant="outline" onClick={() => openAuth("sign-in")}>
              <LogIn />
              Sign in
            </Button>
          )}
          <Button onClick={onWrite}>
            <PencilLine />
            Write a review
          </Button>
        </nav>
      </header>
      <div className="data-strip">
        <span>
          <strong>Independent community reviews.</strong> Place facts from{" "}
          <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">
            OpenStreetMap contributors
          </a>{" "}
          (ODbL).
        </span>
      </div>
    </>
  );
}
