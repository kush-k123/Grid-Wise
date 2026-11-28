import { createFileRoute } from "@tanstack/react-router";
import { HistoryPage } from "@/components/gridwise/consumer-workspace";
import { pageHead } from "@/components/gridwise/shared";
export const Route = createFileRoute("/_authenticated/consumer_/history")({
  head: () =>
    pageHead(
      "Usage history",
      "Review appliance timers, log time manually and manage your household energy and bill history.",
    ),
  component: Page,
});
function Page() {
  return <HistoryPage />;
}
