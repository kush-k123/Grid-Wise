import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/engineer_/scenarios")({
  beforeLoad: () => {
    throw redirect({ to: "/engineer", replace: true });
  },
});
