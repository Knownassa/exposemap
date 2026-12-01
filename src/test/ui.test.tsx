import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { AuthDialog } from "@/components/expose/auth-dialog";
import { ReportDialog } from "@/components/expose/report-dialog";
import type { Review } from "@/domain/types";

const openAuth = vi.fn();
vi.mock("@/components/expose/auth-context", () => ({
  useAuth: () => ({ viewer: null, openAuth, isModerator: false }),
}));

describe("authentication dialog accessibility", () => {
  it("exposes labelled email and password fields and mode controls", () => {
    render(
      <AuthDialog
        open
        mode="sign-up"
        onModeChange={() => {}}
        onOpenChange={() => {}}
        onAuthenticated={() => {}}
      />,
    );

    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(screen.getByLabelText(/email/i)).toHaveAttribute("type", "email");
    const password = screen.getByLabelText(/password/i);
    expect(password).toHaveAttribute("type", "password");
    expect(password).toHaveAttribute("minlength", "10");
    expect(
      screen.getByRole("button", { name: /create account/i, pressed: true }),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /sign in/i, pressed: false })).toBeInTheDocument();
    expect(screen.getByText(/reviews are published anonymously/i)).toBeInTheDocument();
  });
});

describe("report dialog signed-out behaviour", () => {
  const review: Review = {
    id: "00000000-0000-4000-8000-000000000001",
    placeId: "00000000-0000-4000-8000-000000000002",
    rating: 4,
    title: "Example review",
    body: "A sufficiently long example review body for the dialog test.",
    experienceDate: "2026-01-01",
    relationship: "Visitor",
    publishedAt: "2026-01-02T00:00:00.000Z",
    upvotes: 2,
    downvotes: 0,
    status: "published",
    featuredApproved: false,
    viewerVote: 0,
    isOwn: false,
  };

  it("explains that sign-in is required instead of showing the report form", () => {
    render(<ReportDialog review={review} open onOpenChange={() => {}} />);

    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(screen.getByText(/sign in to report a review/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /sign in to report/i })).toBeInTheDocument();
    expect(screen.queryByLabelText(/reason/i)).not.toBeInTheDocument();
  });
});
