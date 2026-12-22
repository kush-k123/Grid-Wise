import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/engineer_/city")({
  beforeLoad: () => {
    throw redirect({ to: "/engineer", replace: true });
  },
});
