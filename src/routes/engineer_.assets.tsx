import { createFileRoute } from "@tanstack/react-router";
import { AssetsPage } from "@/components/gridwise/grid-workspace";
import { pageHead } from "@/components/gridwise/shared";
export const Route = createFileRoute("/engineer_/assets")({
  head: () =>
    pageHead(
      "Grid assets",
      "Add your own substations, generation plants, storage and distribution infrastructure.",
    ),
  component: Page,
});
function Page() {
  return <AssetsPage />;
}
