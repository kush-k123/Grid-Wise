import { createFileRoute } from "@tanstack/react-router";
import { EngineeringWorkspace } from "@/components/gridwise/grid-workspace";
import { pageHead } from "@/components/gridwise/shared";
export const Route = createFileRoute("/engineer_/power-flow")({
  head: () =>
    pageHead(
      "Power flow",
      "Calculate a simplified lossless DC power-flow, battery dispatch and N-1 checks from your own grid entries.",
    ),
  component: Page,
});
function Page() {
  return <EngineeringWorkspace type="power-flow" />;
}
