import { createFileRoute } from "@tanstack/react-router";
import { GoalsPage } from "@/components/gridwise/consumer-workspace";
import { pageHead } from "@/components/gridwise/shared";
export const Route = createFileRoute("/_authenticated/consumer_/goals")({
  head: () => pageHead("Energy goals", "Set your own household energy reduction goals."),
  component: Page,
});
function Page() {
  return <GoalsPage />;
}
