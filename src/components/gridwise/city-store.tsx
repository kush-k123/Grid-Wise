import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import type { CityDataset, CityLocation } from "@/data/city";
import { filterEntriesForCity } from "@/data/city-scope";
import { deriveGridScenario, resolveScenario } from "@/data/grid-scenario";
import type { ScenarioSimulationStep } from "@/data/grid-flow";
import type { WorkspaceEntry } from "@/data/workspace";
import {
  browserStorage,
  loadCityContext,
  saveCityContext,
  type StoredCityContext,
} from "@/data/workspace-storage";
import { useWorkspace } from "./workspace-store";

type CityContextValue = {
  dataset: CityDataset | null;
  city: CityLocation | null;
  center: { lat: number; lon: number } | null;
  radius: number | null;
  setDataset: (data: CityDataset | null) => void;
};

const CityContext = createContext<CityContextValue | null>(null);

type SimulationContextValue = ReturnType<typeof deriveGridScenario> & {
  city: CityLocation | null;
  entries: WorkspaceEntry[];
  assets: WorkspaceEntry[];
  connections: WorkspaceEntry[];
  scenarios: WorkspaceEntry[];
  scenario: WorkspaceEntry | null;
  activeScenarioId: string | null;
  setActiveScenarioId: (id: string | null) => void;
  resetScenario: () => void;
  selectedStepIndex: number;
  setSelectedStepIndex: (index: number) => void;
  selectedStep: ScenarioSimulationStep | null;
};

const SimulationContext = createContext<SimulationContextValue | null>(null);

function useDerivedSimulation(): SimulationContextValue {
  const { state, activeScenarioId, setActiveScenarioId, resetScenario } = useWorkspace();
  const { city } = useCity();
  const cityId = city?.id ?? null;

  const scoped = useMemo(() => {
    const entries = filterEntriesForCity(state.entries, cityId);
    return {
      entries,
      assets: entries.filter((entry) => entry.kind === "asset"),
      connections: entries.filter((entry) => entry.kind === "connection"),
      scenarios: entries.filter((entry) => entry.kind === "scenario"),
    };
  }, [state.entries, cityId]);

  const scenario = useMemo(
    () => resolveScenario(scoped.entries, activeScenarioId),
    [scoped.entries, activeScenarioId],
  );

  useEffect(() => {
    if (activeScenarioId && !scenario) setActiveScenarioId(null);
  }, [activeScenarioId, scenario, setActiveScenarioId]);

  const model = useMemo(
    () => deriveGridScenario(scoped.entries, scenario),
    [scoped.entries, scenario],
  );

  const scenarioKey = scenario?.id ?? null;
  const [stepSelection, setStepSelection] = useState<{ scenarioId: string | null; index: number }>({
    scenarioId: null,
    index: 0,
  });
  const stepCount = model.simulation.steps.length;
  const rawIndex = stepSelection.scenarioId === scenarioKey ? stepSelection.index : 0;
  const selectedStepIndex = Math.max(0, Math.min(rawIndex, Math.max(0, stepCount - 1)));
  const setSelectedStepIndex = useCallback(
    (index: number) => {
      const max = Math.max(0, stepCount - 1);
      setStepSelection({ scenarioId: scenarioKey, index: Math.max(0, Math.min(index, max)) });
    },
    [scenarioKey, stepCount],
  );
  const selectedStep = model.simulation.steps[selectedStepIndex] ?? null;

  return {
    ...model,
    city,
    ...scoped,
    scenario,
    activeScenarioId,
    setActiveScenarioId,
    resetScenario,
    selectedStepIndex,
    setSelectedStepIndex,
    selectedStep,
  };
}

export function SimulationProvider({ children }: { children: ReactNode }) {
  const value = useDerivedSimulation();
  return <SimulationContext.Provider value={value}>{children}</SimulationContext.Provider>;
}

export function CityProvider({ children }: { children: ReactNode }) {
  const [context, setContext] = useState<StoredCityContext | null>(null);
  const [dataset, setDatasetState] = useState<CityDataset | null>(null);

  useEffect(() => {
    const storage = browserStorage();
    const stored = storage ? loadCityContext(storage) : null;
    if (stored) setContext((current) => current ?? stored);
  }, []);

  const setDataset = useCallback((data: CityDataset | null) => {
    const next: StoredCityContext | null = data
      ? { city: data.city, center: data.center, radius: data.radius }
      : null;
    setDatasetState(data);
    setContext(next);
    const storage = browserStorage();
    if (storage) saveCityContext(storage, next);
  }, []);

  const city = dataset?.city ?? context?.city ?? null;
  const center = dataset?.center ?? context?.center ?? null;
  const radius = dataset?.radius ?? context?.radius ?? null;

  return (
    <CityContext.Provider value={{ dataset, city, center, radius, setDataset }}>
      {children}
    </CityContext.Provider>
  );
}

export function useCity() {
  const context = useContext(CityContext);
  if (!context) throw new Error("CityProvider is required");
  return context;
}

export function useGridScenario() {
  const context = useContext(SimulationContext);
  const derived = useDerivedSimulation();
  return context ?? derived;
}
