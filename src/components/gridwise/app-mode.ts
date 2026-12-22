import { useEffect, useState } from "react";

export function useAppMode() {
  const [appMode, setAppMode] = useState<boolean | null>(null);
  useEffect(() => {
    setAppMode(
      window.matchMedia?.("(display-mode: standalone)").matches === true ||
        (window.navigator as Navigator & { standalone?: boolean }).standalone === true,
    );
  }, []);
  return appMode;
}
