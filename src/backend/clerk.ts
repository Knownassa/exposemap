import { findClerkViewer, syncClerkViewer } from "./repositories/users";
import type { Viewer } from "@/domain/types";

/** The signed-in Clerk user as an ExposeMap account. Only a verified email gets one. */
export async function getClerkViewer(): Promise<Viewer | null> {
  try {
    const { auth, clerkClient } = await import("@clerk/tanstack-react-start/server");
    const { userId } = await auth();
    if (!userId) return null;
    const known = await findClerkViewer(userId);
    if (known) return known;
    const user = await clerkClient().users.getUser(userId);
    const address = user.primaryEmailAddress;
    if (!address || address.verification?.status !== "verified") return null;
    return await syncClerkViewer({ id: userId, email: address.emailAddress });
  } catch (error) {
    console.error("Clerk sign-in could not be read", error);
    return null;
  }
}

export async function deleteClerkUser(clerkUserId: string): Promise<void> {
  const { clerkClient } = await import("@clerk/tanstack-react-start/server");
  await clerkClient().users.deleteUser(clerkUserId);
}
