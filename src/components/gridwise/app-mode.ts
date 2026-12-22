import { useSyncExternalStore } from "react";

type DisplayMode = { app: boolean; mobile: boolean } | null;
let cachedMode: DisplayMode = null;
const listeners = new Set<() => void>();
let observing = false;

function readMode(): DisplayMode {
  if (typeof window === "undefined") return null;
  const standalone =
    window.matchMedia?.("(display-mode: standalone)").matches === true ||
    (window.navigator as Navigator & { standalone?: boolean }).standalone === true;
  return {
    app: standalone,
    mobile: standalone && window.matchMedia?.("(max-width: 767px)").matches === true,
  };
}

function refreshMode() {
  const next = readMode();
  if (next?.app === cachedMode?.app && next?.mobile === cachedMode?.mobile) return;
  cachedMode = next;
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  refreshMode();
  if (!observing && typeof window !== "undefined") {
    observing = true;
    window.matchMedia?.("(display-mode: standalone)").addEventListener?.("change", refreshMode);
    window.matchMedia?.("(max-width: 767px)").addEventListener?.("change", refreshMode);
    window.addEventListener("resize", refreshMode);
  }
  return () => {
    listeners.delete(listener);
    if (!listeners.size && observing && typeof window !== "undefined") {
      observing = false;
      window
        .matchMedia?.("(display-mode: standalone)")
        .removeEventListener?.("change", refreshMode);
      window.matchMedia?.("(max-width: 767px)").removeEventListener?.("change", refreshMode);
      window.removeEventListener("resize", refreshMode);
    }
  };
}

function getSnapshot() {
  return cachedMode;
}

function getServerSnapshot(): DisplayMode {
  return null;
}

function useDisplayMode() {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}

export function useAppMode() {
  return useDisplayMode()?.app ?? null;
}

/** Installed app in a narrow viewport, or null until the browser snapshot is available. */
export function useStandaloneMobileMode() {
  return useDisplayMode()?.mobile ?? null;
}
