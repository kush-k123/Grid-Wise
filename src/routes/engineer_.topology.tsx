import { createFileRoute } from "@tanstack/react-router";
import { EngineeringWorkspace } from "@/components/gridwise/grid-workspace";
import { pageHead } from "@/components/gridwise/shared";
export const Route = createFileRoute("/engineer_/topology")({
  head: () =>
    pageHead(
      "Network topology",
      "Inspect the connections between generation, substations and city distribution assets.",
    ),
  component: Page,
});
function Page() {
  return <EngineeringWorkspace type="topology" />;
}
