import { createFileRoute } from "@tanstack/react-router";
import { About } from "@/components/gridwise/landing";
import { pageHead } from "@/components/gridwise/shared";
export const Route = createFileRoute("/about")({
  head: () =>
    pageHead(
      "About GridWise",
      "A clearer view of the electricity that connects our homes and cities.",
    ),
  component: Page,
});
function Page() {
  return <About />;
}
