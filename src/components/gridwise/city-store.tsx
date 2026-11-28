import { createContext, useContext, useState, type ReactNode } from "react";
import type { CityDataset } from "@/data/city";
const CityContext = createContext<{
  dataset: CityDataset | null;
  setDataset: (data: CityDataset | null) => void;
} | null>(null);
export function CityProvider({ children }: { children: ReactNode }) {
  const [dataset, setDataset] = useState<CityDataset | null>(null);
  return <CityContext.Provider value={{ dataset, setDataset }}>{children}</CityContext.Provider>;
}
export function useCity() {
  const context = useContext(CityContext);
  if (!context) throw new Error("CityProvider is required");
  return context;
}
