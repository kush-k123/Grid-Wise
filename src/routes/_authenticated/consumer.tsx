import { createFileRoute } from "@tanstack/react-router";
import { ConsumerOverview } from "@/components/gridwise/consumer-workspace";
import { pageHead } from "@/components/gridwise/shared";
export const Route = createFileRoute("/_authenticated/consumer")({
  head: () => pageHead("Overview", "Your home energy overview."),
  component: Page,
});
function Page() {
  return <ConsumerOverview />;
}
