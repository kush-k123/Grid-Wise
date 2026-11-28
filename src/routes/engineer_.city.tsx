import { createFileRoute } from "@tanstack/react-router";
import { EngineeringWorkspace } from "@/components/gridwise/grid-workspace";
import { pageHead } from "@/components/gridwise/shared";
export const Route = createFileRoute("/engineer_/city")({
  head: () =>
    pageHead(
      "City digital twin",
      "Explore geographically matched 2D and 3D city buildings, streets and mapped power assets.",
    ),
  component: Page,
});
function Page() {
  return <EngineeringWorkspace type="city" />;
}
