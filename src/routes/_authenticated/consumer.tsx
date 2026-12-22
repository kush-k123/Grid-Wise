import { createFileRoute } from "@tanstack/react-router";
import { ConsumerOverview } from "@/components/gridwise/consumer-workspace";
import { pageHead } from "@/components/gridwise/shared";
import { useEffect, useState } from "react";
import { useAppMode } from "@/components/gridwise/app-mode";
import { Onboarding, ONBOARDING_COMPLETION_KEY } from "@/components/gridwise/onboarding";
export const Route = createFileRoute("/_authenticated/consumer")({
  head: () => pageHead("Overview", "Your home energy overview."),
  component: Page,
});
function Page() {
  const appMode = useAppMode();
  const [showOnboarding, setShowOnboarding] = useState<boolean | null>(null);
  useEffect(() => {
    if (appMode === null) return;
    let replay = false;
    try { replay = new URLSearchParams(window.location.search).get("onboarding") === "1"; } catch { /* Ignore malformed browser state. */ }
    let completed = false;
    try { completed = window.localStorage.getItem(ONBOARDING_COMPLETION_KEY) === "yes"; } catch { /* Storage may be unavailable. */ }
    setShowOnboarding((appMode || replay) && (replay || !completed));
  }, [appMode]);
  if (showOnboarding === null) return null;
  if (showOnboarding) return <Onboarding onDone={() => setShowOnboarding(false)} />;
  return <ConsumerOverview onReplayOnboarding={() => {
    window.scrollTo({ top: 0, behavior: "auto" });
    setShowOnboarding(true);
  }} />;
}
