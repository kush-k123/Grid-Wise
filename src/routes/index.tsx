import { createFileRoute } from "@tanstack/react-router";
import { Landing } from "@/components/gridwise/landing";
import { pageHead } from "@/components/gridwise/shared";
export const Route = createFileRoute("/")({
  head: () =>
    pageHead(
      "GridWise — Energy intelligence",
      "Understand your energy. Engineer a smarter grid. Explore household insights and city-scale electrical networks.",
    ),
  component: Page,
});
function Page() {
  return <Landing />;
}
