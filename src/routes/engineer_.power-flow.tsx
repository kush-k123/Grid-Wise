import { createFileRoute } from "@tanstack/react-router";
import { EngineeringWorkspace } from "@/components/gridwise/grid-workspace";
import { pageHead } from "@/components/gridwise/shared";
export const Route = createFileRoute("/engineer_/power-flow")({
  head: () =>
    pageHead("Power flow", "Inspect your electrical network without preloaded power-flow results."),
  component: Page,
});
function Page() {
  return <EngineeringWorkspace type="power-flow" />;
}
