import { createFileRoute, redirect } from "@tanstack/react-router";
import { pageHead } from "@/components/gridwise/shared";
export const Route = createFileRoute("/_authenticated/consumer_/history")({
  head: () => pageHead("Home Energy", "Manage your appliances, savings ideas, and goals."),
  beforeLoad: () => {
    throw redirect({ to: "/consumer" });
  },
});
