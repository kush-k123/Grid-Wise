import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/engineer_/power-flow")({
  beforeLoad: () => {
    throw redirect({ to: "/engineer", replace: true });
  },
});
