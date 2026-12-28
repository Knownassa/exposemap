import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useRouter } from "@tanstack/react-router";

import { AuthDialog, type AuthMode } from "./auth-dialog";
import { AccountDialog } from "./account-dialog";
import { ClerkBridge, type ClerkActions } from "./clerk-bridge";
import { ClerkDialog } from "./clerk-dialog";
import { getViewerFn, signOutFn } from "@/api/auth";
import type { Viewer } from "@/domain/types";

interface AuthContextValue {
  viewer: Viewer | null;
  setViewer: (viewer: Viewer | null) => void;
  openAuth: (mode?: AuthMode) => void;
  openAccount: () => void;
  signOut: () => Promise<void>;
  isModerator: boolean;
  /** True when sign-in runs on Clerk. */
  clerk: boolean;
  /** Clerk's own screen for email, password and connected accounts. */
  openProfile: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({
  initialViewer,
  clerk,
  children,
}: {
  initialViewer: Viewer | null;
  clerk: boolean;
  children: ReactNode;
}) {
  const router = useRouter();
  const [viewer, setViewerState] = useState<Viewer | null>(initialViewer);
  const [authOpen, setAuthOpen] = useState(false);
  const [authMode, setAuthMode] = useState<AuthMode>("sign-in");
  const [accountOpen, setAccountOpen] = useState(false);
  const clerkActions = useRef<ClerkActions | null>(null);

  const setViewer = useCallback((next: Viewer | null) => {
    setViewerState(next);
  }, []);

  const openAuth = useCallback((mode: AuthMode = "sign-in") => {
    setAuthMode(mode);
    setAuthOpen(true);
  }, []);

  const signOut = useCallback(async () => {
    await clerkActions.current?.signOut();
    await signOutFn();
    setViewerState(null);
    setAccountOpen(false);
    await router.invalidate();
  }, [router]);

  const onClerkSession = useCallback(() => {
    void (async () => {
      const next = await getViewerFn();
      setViewerState(next);
      if (next) setAuthOpen(false);
      await router.invalidate();
    })();
  }, [router]);

  // Coming back from Google or another provider, Clerk finishes in the dialog.
  useEffect(() => {
    if (clerk && window.location.hash.startsWith("#/")) setAuthOpen(true);
  }, [clerk]);

  const value = useMemo<AuthContextValue>(
    () => ({
      viewer,
      setViewer,
      openAuth,
      openAccount: () => setAccountOpen(true),
      signOut,
      isModerator: viewer?.role === "moderator" || viewer?.role === "admin",
      clerk,
      openProfile: () => clerkActions.current?.openProfile(),
    }),
    [viewer, setViewer, openAuth, signOut, clerk],
  );

  return (
    <AuthContext.Provider value={value}>
      {children}
      {clerk ? (
        <>
          <ClerkBridge
            signedIn={viewer !== null}
            actions={clerkActions}
            onSessionChange={onClerkSession}
          />
          <ClerkDialog open={authOpen} onOpenChange={setAuthOpen} />
        </>
      ) : (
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
      )}
      <AccountDialog
        open={accountOpen}
        onOpenChange={setAccountOpen}
        onSignOut={signOut}
        onDeleted={async () => {
          await clerkActions.current?.signOut();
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
