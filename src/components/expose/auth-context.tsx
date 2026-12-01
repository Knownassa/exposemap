import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import { useRouter } from "@tanstack/react-router";

import { AuthDialog, type AuthMode } from "./auth-dialog";
import { AccountDialog } from "./account-dialog";
import { signOutFn } from "@/api/auth";
import type { Viewer } from "@/domain/types";

interface AuthContextValue {
  viewer: Viewer | null;
  setViewer: (viewer: Viewer | null) => void;
  openAuth: (mode?: AuthMode) => void;
  openAccount: () => void;
  signOut: () => Promise<void>;
  isModerator: boolean;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({
  initialViewer,
  children,
}: {
  initialViewer: Viewer | null;
  children: ReactNode;
}) {
  const router = useRouter();
  const [viewer, setViewerState] = useState<Viewer | null>(initialViewer);
  const [authOpen, setAuthOpen] = useState(false);
  const [authMode, setAuthMode] = useState<AuthMode>("sign-in");
  const [accountOpen, setAccountOpen] = useState(false);

  const setViewer = useCallback((next: Viewer | null) => {
    setViewerState(next);
  }, []);

  const openAuth = useCallback((mode: AuthMode = "sign-in") => {
    setAuthMode(mode);
    setAuthOpen(true);
  }, []);

  const signOut = useCallback(async () => {
    await signOutFn();
    setViewerState(null);
    setAccountOpen(false);
    await router.invalidate();
  }, [router]);

  const value = useMemo<AuthContextValue>(
    () => ({
      viewer,
      setViewer,
      openAuth,
      openAccount: () => setAccountOpen(true),
      signOut,
      isModerator: viewer?.role === "moderator" || viewer?.role === "admin",
    }),
    [viewer, setViewer, openAuth, signOut],
  );

  return (
    <AuthContext.Provider value={value}>
      {children}
      <AuthDialog
        open={authOpen}
        mode={authMode}
        onModeChange={setAuthMode}
        onOpenChange={setAuthOpen}
        onAuthenticated={async (next) => {
          setViewerState(next);
          setAuthOpen(false);
          await router.invalidate();
        }}
      />
      <AccountDialog
        open={accountOpen}
        onOpenChange={setAccountOpen}
        onSignOut={signOut}
        onDeleted={async () => {
          setViewerState(null);
          setAccountOpen(false);
          await router.invalidate();
        }}
      />
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext);
  if (!value) throw new Error("useAuth must be used inside AuthProvider.");
  return value;
}
