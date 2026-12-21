import { useCallback, useEffect, useSyncExternalStore } from "react";

export type ConsumerTheme = "light" | "dark";

const STORAGE_KEY = "gridwise:consumer-theme";

let currentTheme: ConsumerTheme = "light";
let hydrated = false;
const listeners = new Set<() => void>();

function readStoredTheme(): ConsumerTheme {
  if (typeof window === "undefined") return "light";
  try {
    return window.localStorage.getItem(STORAGE_KEY) === "dark" ? "dark" : "light";
  } catch {
    return "light";
  }
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getSnapshot(): ConsumerTheme {
  return currentTheme;
}

function getServerSnapshot(): ConsumerTheme {
  return "light";
}

function emit(next: ConsumerTheme) {
  currentTheme = next;
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // Ignore storage errors (private mode / quota).
    }
  }
  for (const listener of listeners) listener();
}

export function useConsumerTheme() {
  const theme = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  useEffect(() => {
    if (hydrated) return;
    hydrated = true;
    const stored = readStoredTheme();
    if (stored !== currentTheme) {
      currentTheme = stored;
      for (const listener of listeners) listener();
    }
  }, []);

  const setTheme = useCallback((next: ConsumerTheme) => {
    emit(next);
  }, []);

  const toggleTheme = useCallback(() => {
    emit(currentTheme === "dark" ? "light" : "dark");
  }, []);

  const isDark = theme === "dark";
  return {
    theme,
    isDark,
    setTheme,
    toggleTheme,
    dialogClassName: isDark ? "consumer-theme dark" : "consumer-theme",
  };
}
