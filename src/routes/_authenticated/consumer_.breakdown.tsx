import { createFileRoute } from "@tanstack/react-router";
import { BreakdownPage } from "@/components/gridwise/consumer-workspace";
import { pageHead } from "@/components/gridwise/shared";
export const Route = createFileRoute("/_authenticated/consumer_/breakdown")({
  head: () =>
    pageHead(
      "Energy breakdown",
      "See how heating, lighting and household appliances contribute to electricity consumption.",
    ),
  component: Page,
});
function Page() {
  return <BreakdownPage />;
}
