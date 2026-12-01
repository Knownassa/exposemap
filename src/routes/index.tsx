import { createFileRoute } from "@tanstack/react-router";
import { Explore } from "@/components/expose/explore";
import { prototypeHead } from "@/domain/metadata";
export const Route = createFileRoute("/")({
  head: () =>
    prototypeHead(
      "ExposeMap — Explore Places",
      "Explore geographic places and independent reviews in the ExposeMap frontend prototype.",
    ),
  component: Explore,
});
