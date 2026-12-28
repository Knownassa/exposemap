import { Link } from "@tanstack/react-router";
import { Compass, LogIn, PencilLine, ShieldCheck, UserRound } from "lucide-react";

import { useAuth } from "./auth-context";

/**
 * Mobile bottom navigation bar.
 * Shown only on small screens via CSS.
 * Provides quick access to Explore, Write review, and Account/Sign in.
 */
export function MobileBottomNav({ onWrite }: { onWrite: () => void }) {
  const { viewer, openAuth, openAccount, isModerator } = useAuth();

  return (
    <nav className="mobile-bottom-nav" aria-label="Mobile navigation">
      <Link
        to="/explore"
        className="mobile-nav-item"
        activeProps={{ className: "mobile-nav-item is-active" }}
        activeOptions={{ includeSearch: false }}
      >
        <Compass aria-hidden="true" />
        <span>Explore</span>
      </Link>
      {isModerator && (
        <Link
          to="/moderation"
          className="mobile-nav-item"
          activeProps={{ className: "mobile-nav-item is-active" }}
        >
          <ShieldCheck aria-hidden="true" />
          <span>Moderate</span>
        </Link>
      )}
      <button type="button" className="mobile-nav-item mobile-nav-item-primary" onClick={onWrite}>
        <PencilLine aria-hidden="true" />
        <span>Review</span>
      </button>
      {viewer ? (
        <button type="button" className="mobile-nav-item" onClick={openAccount}>
          <UserRound aria-hidden="true" />
          <span>Account</span>
        </button>
      ) : (
        <button type="button" className="mobile-nav-item" onClick={() => openAuth("sign-in")}>
          <LogIn aria-hidden="true" />
          <span>Sign in</span>
        </button>
      )}
    </nav>
  );
}
