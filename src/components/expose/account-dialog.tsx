import { useState } from "react";
import { LogOut, ShieldAlert } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { deleteAccountFn, deleteClerkAccountFn } from "@/api/auth";
import { useAuth } from "./auth-context";

export function AccountDialog({
  open,
  onOpenChange,
  onSignOut,
  onDeleted,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSignOut: () => Promise<void>;
  onDeleted: () => Promise<void>;
}) {
  const { viewer, clerk, openProfile } = useAuth();
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  if (!viewer) return null;

  async function removeAccount(event: React.FormEvent) {
    event.preventDefault();
    setError("");
    setPending(true);
    try {
      const result = clerk
        ? await deleteClerkAccountFn({ data: { confirm: "DELETE" } })
        : await deleteAccountFn({ data: { email: viewer!.email, password } });
      if (!result.ok) {
        setError(result.message);
        return;
      }
      await onDeleted();
    } catch {
      setError("Could not delete the account. Try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="bg-card w-[calc(100%-32px)] rounded-lg sm:max-w-md">
        <DialogTitle>Private account</DialogTitle>
        <DialogDescription>
          Your email is never displayed publicly. Public reviews remain anonymous.
        </DialogDescription>
        <dl className="place-facts">
          <div>
            <dt>Email</dt>
            <dd>{viewer.email}</dd>
          </div>
          <div>
            <dt>Role</dt>
            <dd>{viewer.role === "member" ? "Member" : "Moderator"}</dd>
          </div>
        </dl>
        {clerk && (
          <Button
            variant="outline"
            onClick={() => {
              // Close first: Clerk's screen cannot be used behind our dialog.
              onOpenChange(false);
              openProfile();
            }}
          >
            Manage sign-in
          </Button>
        )}
        <Button variant="outline" onClick={() => void onSignOut()}>
          <LogOut /> Sign out
        </Button>
        <div className="danger-zone">
          <h3>
            <ShieldAlert aria-hidden="true" /> Delete account
          </h3>
          <p>
            This removes your account, sessions, votes and reviews. Moderation audit records keep no
            email address.
          </p>
          {!confirmDelete ? (
            <Button variant="outline" onClick={() => setConfirmDelete(true)}>
              Continue to delete
            </Button>
          ) : (
            <form className="flow-form" onSubmit={removeAccount}>
              <Label className="form-field">
                {clerk ? "Type DELETE to confirm" : "Confirm your password"}
                <Input
                  type={clerk ? "text" : "password"}
                  required
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  autoComplete={clerk ? "off" : "current-password"}
                />
              </Label>
              {error && (
                <p role="alert" className="notice notice-error">
                  {error}
                </p>
              )}
              <Button type="submit" variant="destructive" disabled={pending || (clerk ? password !== "DELETE" : !password)}>
                {pending ? "Deleting…" : "Delete my account"}
              </Button>
            </form>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
