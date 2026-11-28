import { createFileRoute } from "@tanstack/react-router";
import { SavingsPage } from "@/components/gridwise/consumer-workspace";
import { pageHead } from "@/components/gridwise/shared";
export const Route = createFileRoute("/_authenticated/consumer_/savings")({
  head: () =>
    pageHead(
      "Savings opportunities",
      "Keep your own opportunities for a more energy-efficient household.",
    ),
  component: Page,
});
function Page() {
  return <SavingsPage />;
}
