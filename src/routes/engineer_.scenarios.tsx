import { createFileRoute } from "@tanstack/react-router";
import { ScenarioPage } from "@/components/gridwise/grid-workspace";
import { pageHead } from "@/components/gridwise/shared";
export const Route = createFileRoute("/engineer_/scenarios")({
  head: () =>
    pageHead(
      "Scenario testing",
      "Create location-linked grid scenarios and compare their calculated effects on loads, generation, storage and lines.",
    ),
  component: Page,
});
function Page() {
  return <ScenarioPage />;
}
