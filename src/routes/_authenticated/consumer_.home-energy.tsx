import { createFileRoute } from "@tanstack/react-router";
import { HomeEnergyPage } from "@/components/gridwise/consumer-workspace";
import { pageHead } from "@/components/gridwise/shared";

export const Route = createFileRoute("/_authenticated/consumer_/home-energy")({
  head: () => pageHead("Home Energy", "Manage your appliances, savings opportunities, and goals."),
  component: HomeEnergyPage,
});
