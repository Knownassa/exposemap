import { Link } from "@tanstack/react-router";
import { Compass, LogIn, PencilLine, ShieldCheck, UserRound } from "lucide-react";

import { Brand } from "./brand";
import { useAuth } from "./auth-context";

/** Floating Night Atlas navigation. Rendered over the map and on document pages. */
export function Header({ onWrite }: { onWrite?: () => void }) {
  const { viewer, openAuth, openAccount, isModerator } = useAuth();
  return (
    <header className="topbar">
      <nav className="nav-shell" aria-label="Main navigation">
        <Brand />
        <div className="nav-links">
          <Link
            to="/explore"
            className="nav-link"
            activeProps={{ className: "nav-link is-active" }}
            activeOptions={{ includeSearch: false }}
          >
            <Compass aria-hidden="true" />
            <span>Explore</span>
          </Link>
          {isModerator && (
            <Link
              to="/moderation"
              className="nav-link"
              activeProps={{ className: "nav-link is-active" }}
            >
              <ShieldCheck aria-hidden="true" />
              <span>Moderation</span>
            </Link>
          )}
        </div>
        <div className="nav-spacer" />
        <div className="nav-actions">
          {viewer ? (
            <button type="button" className="nav-btn" onClick={openAccount}>
              <UserRound aria-hidden="true" />
              <span className="nav-label">Account</span>
            </button>
          ) : (
            <button type="button" className="nav-btn" onClick={() => openAuth("sign-in")}>
              <LogIn aria-hidden="true" />
              <span className="nav-label">Sign in</span>
            </button>
          )}
          {onWrite ? (
            <button type="button" className="btn btn-accent btn-sm" onClick={onWrite}>
              <PencilLine aria-hidden="true" />
              <span className="nav-label">Write review</span>
              <span aria-hidden="true" className="nav-compact-label">
                Review
              </span>
            </button>
          ) : (
            <Link to="/explore" className="btn btn-accent btn-sm">
              <Compass aria-hidden="true" />
              <span className="nav-label">Explore map</span>
              <span aria-hidden="true" className="nav-compact-label">
                Map
              </span>
            </Link>
          )}
        </div>
      </nav>
    </header>
  );
}
