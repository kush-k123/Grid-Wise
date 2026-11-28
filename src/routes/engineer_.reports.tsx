import { createFileRoute } from "@tanstack/react-router";
import { ReportsPage } from "@/components/gridwise/grid-workspace";
import { pageHead } from "@/components/gridwise/shared";
export const Route = createFileRoute("/engineer_/reports")({
  head: () =>
    pageHead("Engineering reports", "Create and manage your own engineering reports and notes."),
  component: Page,
});
function Page() {
  return <ReportsPage />;
}
