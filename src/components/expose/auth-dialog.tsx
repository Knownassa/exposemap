import { useState } from "react";
import { LockKeyhole, Mail, ShieldCheck } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { signInFn, signUpFn } from "@/api/auth";
import type { Viewer } from "@/domain/types";

export type AuthMode = "sign-in" | "sign-up";

export function AuthDialog({
  open,
  mode,
  onModeChange,
  onOpenChange,
  onAuthenticated,
}: {
  open: boolean;
  mode: AuthMode;
  onModeChange: (mode: AuthMode) => void;
  onOpenChange: (open: boolean) => void;
  onAuthenticated: (viewer: Viewer) => void | Promise<void>;
}) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError("");
    setPending(true);
    try {
      const result =
        mode === "sign-up"
          ? await signUpFn({
              data: {
                email,
                password,
                ...(displayName.trim() ? { displayName: displayName.trim() } : {}),
              },
            })
          : await signInFn({ data: { email, password } });
      if (!result.ok) {
        setError(result.message);
        return;
      }
      setPassword("");
      await onAuthenticated(result.data.viewer);
    } catch {
      setError("Could not reach the server. Try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="bg-card w-[calc(100%-32px)] rounded-lg sm:max-w-md max-h-[90dvh] overflow-y-auto">
        <DialogTitle>{mode === "sign-up" ? "Create a private account" : "Sign in"}</DialogTitle>
        <DialogDescription>
          Public browsing stays open. An account is required to publish reviews and vote. Your
          review author name is always shown as Anonymous.
        </DialogDescription>
        <div className="auth-switch" role="group" aria-label="Authentication mode">
          <Button
            type="button"
            variant={mode === "sign-in" ? "secondary" : "ghost"}
            aria-pressed={mode === "sign-in"}
            onClick={() => onModeChange("sign-in")}
          >
            Sign in
          </Button>
          <Button
            type="button"
            variant={mode === "sign-up" ? "secondary" : "ghost"}
            aria-pressed={mode === "sign-up"}
            onClick={() => onModeChange("sign-up")}
          >
            Create account
          </Button>
        </div>
        <form className="flow-form" onSubmit={submit}>
          {mode === "sign-up" && (
            <Label className="form-field">
              Display name (optional, never public)
              <Input
                value={displayName}
                onChange={(event) => setDisplayName(event.target.value)}
                maxLength={80}
                autoComplete="nickname"
              />
            </Label>
          )}
          <Label className="form-field">
            <span>
              <Mail aria-hidden="true" className="inline-icon" /> Email
            </span>
            <Input
              type="email"
              required
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              autoComplete="email"
              maxLength={254}
            />
          </Label>
          <Label className="form-field">
            <span>
              <LockKeyhole aria-hidden="true" className="inline-icon" /> Password
            </span>
            <Input
              type="password"
              required
              minLength={mode === "sign-up" ? 10 : 1}
              maxLength={200}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              autoComplete={mode === "sign-up" ? "new-password" : "current-password"}
            />
          </Label>
          {mode === "sign-up" && (
            <p className="form-help">Use at least 10 characters. Email is never shown publicly.</p>
          )}
          {error && (
            <p role="alert" className="notice notice-error">
              {error}
            </p>
          )}
          <Button type="submit" disabled={pending}>
            {pending ? "Working…" : mode === "sign-up" ? "Create account" : "Sign in"}
          </Button>
          <p className="privacy-note">
            <ShieldCheck aria-hidden="true" /> Sessions are private and stored server-side. Reviews
            are published anonymously.
          </p>
        </form>
      </DialogContent>
    </Dialog>
  );
}
