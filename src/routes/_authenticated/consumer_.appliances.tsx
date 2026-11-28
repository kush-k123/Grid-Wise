import { createFileRoute } from "@tanstack/react-router";
import { AppliancePage } from "@/components/gridwise/consumer-workspace";
import { pageHead } from "@/components/gridwise/shared";
export const Route = createFileRoute("/_authenticated/consumer_/appliances")({
  head: () => pageHead("My appliances", "Add and manage your own household appliance inventory."),
  component: Page,
});
function Page() {
  return <AppliancePage />;
}
