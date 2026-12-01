import { createFileRoute } from "@tanstack/react-router";
import { Explore } from "@/components/expose/explore";
import { prototypeHead } from "@/domain/metadata";
export const Route = createFileRoute("/explore")({
  head: () =>
    prototypeHead(
      "Explore the Map | ExposeMap",
      "Browse places and organizations with a coordinated map and list. Fictional development preview.",
    ),
  component: Explore,
});
