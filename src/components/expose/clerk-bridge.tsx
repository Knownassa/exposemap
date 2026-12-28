import { useEffect, useRef, type MutableRefObject } from "react";
import { useAuth as useClerkAuth, useClerk } from "@clerk/tanstack-react-start";

export interface ClerkActions {
  signOut: () => Promise<void>;
  openProfile: () => void;
}

/** Only mounted inside ClerkProvider. Tells the app when the Clerk session changes. */
export function ClerkBridge({
  signedIn,
  actions,
  onSessionChange,
}: {
  signedIn: boolean;
  actions: MutableRefObject<ClerkActions | null>;
  onSessionChange: () => void;
}) {
  const clerk = useClerk();
  const { isLoaded, userId } = useClerkAuth();
  const previous = useRef<string | null | undefined>(undefined);

  actions.current = {
    signOut: async () => {
      await clerk.signOut();
    },
    openProfile: () => clerk.openUserProfile(),
  };

  useEffect(() => {
    if (!isLoaded) return;
    const current = userId ?? null;
    const before = previous.current;
    previous.current = current;
    // On first load, only reload when the page and Clerk disagree.
    const changed = before === undefined ? Boolean(current) !== signedIn : before !== current;
    if (changed) onSessionChange();
  }, [isLoaded, userId, signedIn, onSessionChange]);

  return null;
}
