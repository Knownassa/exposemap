import { SignIn } from "@clerk/tanstack-react-start";

import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";

/**
 * Clerk's form inside our own dialog, so it also works on top of the review
 * dialog. It covers both signing in and creating an account.
 */
export function ClerkDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const here = typeof window === "undefined" ? "/explore" : window.location.href.split("#")[0]!;
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="bg-card w-[calc(100%-32px)] rounded-lg sm:max-w-md max-h-[90dvh] overflow-y-auto">
        <DialogTitle>Sign in or create an account</DialogTitle>
        <DialogDescription>
          Public browsing stays open. An account is required to publish reviews and vote. Your
          review author name is always shown as Anonymous.
        </DialogDescription>
        <SignIn routing="hash" withSignUp fallbackRedirectUrl={here} signUpFallbackRedirectUrl={here} />
      </DialogContent>
    </Dialog>
  );
}
