import { createFileRoute } from "@tanstack/react-router";
import { ConsumerOverview } from "@/components/gridwise/consumer-workspace";
import { pageHead } from "@/components/gridwise/shared";
export const Route = createFileRoute("/_authenticated/consumer")({
  head: () =>
    pageHead(
      "Household overview",
      "Search your appliances, track active timers and estimate energy use from rated power and time.",
    ),
  component: Page,
});
function Page() {
  return <ConsumerOverview />;
}
