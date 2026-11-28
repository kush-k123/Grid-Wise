import { createFileRoute } from "@tanstack/react-router";
import { EngineeringWorkspace } from "@/components/gridwise/grid-workspace";
import { pageHead } from "@/components/gridwise/shared";
export const Route = createFileRoute("/engineer")({
  head: () =>
    pageHead(
      "Grid engineering",
      "Search cities and inspect publicly mapped power infrastructure, real building footprints and local weather.",
    ),
  component: Page,
});
function Page() {
  return <EngineeringWorkspace />;
}
