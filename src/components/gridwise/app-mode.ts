import { useEffect, useState, useSyncExternalStore } from "react";

type DisplayMode = { app: boolean; mobile: boolean } | null;
let cachedMode: DisplayMode = null;
const listeners = new Set<() => void>();
let observing = false;

function readMode(): DisplayMode {
  if (typeof window === "undefined") return null;
  const standalone =
    window.matchMedia?.("(display-mode: standalone)").matches === true ||
    (window.navigator as Navigator & { standalone?: boolean }).standalone === true;
  const landscape = window.matchMedia?.("(orientation: landscape)").matches === true;
  return {
    app: standalone,
    // The installed app uses its app shell in portrait and the responsive
    // website layout in landscape.
    mobile: standalone && !landscape,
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
    window.matchMedia?.("(orientation: landscape)").addEventListener?.("change", refreshMode);
    window.addEventListener("resize", refreshMode);
  }
  return () => {
    listeners.delete(listener);
    if (!listeners.size && observing && typeof window !== "undefined") {
      observing = false;
      window
        .matchMedia?.("(display-mode: standalone)")
        .removeEventListener?.("change", refreshMode);
      window.matchMedia?.("(orientation: landscape)").removeEventListener?.("change", refreshMode);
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

/** Installed app in portrait, or null until the browser snapshot is available. */
export function useStandaloneMobileMode() {
  return useDisplayMode()?.mobile ?? null;
}

/** True when the installed app viewport is landscape. Safe on the server. */
export function useLandscape() {
  const [landscape, setLandscape] = useState<boolean | undefined>(undefined);

  useEffect(() => {
    const mql = window.matchMedia?.("(orientation: landscape)");
    const onChange = () => setLandscape(!!mql?.matches);
    onChange();
    mql?.addEventListener?.("change", onChange);
    return () => {
      mql?.removeEventListener?.("change", onChange);
    };
  }, []);

  return !!landscape;
}
