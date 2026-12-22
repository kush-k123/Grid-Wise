import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/engineer_/assets")({
  beforeLoad: () => {
    throw redirect({ to: "/engineer", replace: true });
  },
});
