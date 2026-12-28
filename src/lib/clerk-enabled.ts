/**
 * Clerk is used when both of its keys are set. Without them the app keeps its
 * own email and password sign-in, so it can go online before the keys exist.
 */
export function clerkEnabled(): boolean {
  return (
    typeof process !== "undefined" &&
    Boolean(process.env["CLERK_SECRET_KEY"] && process.env["VITE_CLERK_PUBLISHABLE_KEY"])
  );
}
