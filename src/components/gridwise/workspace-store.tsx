import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useReducer,
  useState,
  type Dispatch,
  type ReactNode,
} from "react";
import { usageReducer, type UsageAction, type UsageState } from "@/data/appliance-usage";
import {
  normalizeStoredApplianceFields,
  recordApplianceUsageChange,
} from "@/data/appliance-usage-history";
import {
  createWorkspaceState,
  workspaceReducer,
  type WorkspaceAction,
  type WorkspaceEntry,
  type WorkspaceState,
} from "@/data/workspace";
import { browserStorage, loadEngineerEntries, saveEngineerEntries } from "@/data/workspace-storage";
import type { GoalSuggestionHistory } from "@/lib/goal-suggestion.functions";

const APPLIANCES_KEY = "gridwise:appliances:v1";
const GOALS_KEY = "gridwise:goals:v1";
function stringApplianceFields(fields: Record<string, unknown>): Record<string, string> {
  return Object.fromEntries(
    Object.entries(fields).filter(
      (entry): entry is [string, string] => typeof entry[1] === "string",
    ),
  );
}

function readLocalAppliances(): WorkspaceEntry[] {
  try {
    const raw = window.localStorage.getItem(APPLIANCES_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (entry): entry is WorkspaceEntry =>
          Boolean(entry) &&
          typeof entry === "object" &&
          entry.kind === "appliance" &&
          typeof entry.id === "string" &&
          typeof entry.name === "string" &&
          Boolean(entry.fields) &&
          typeof entry.fields === "object" &&
          !Array.isArray(entry.fields),
      )
      .map((entry) => ({
        ...entry,
        fields: normalizeStoredApplianceFields(stringApplianceFields(entry.fields)),
      }));
  } catch {
    return [];
  }
}

function writeLocalAppliances(entries: WorkspaceEntry[]) {
  window.localStorage.setItem(APPLIANCES_KEY, JSON.stringify(entries));
}

function readLocalGoals(): WorkspaceEntry[] {
  try {
    const raw = window.localStorage.getItem(GOALS_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (entry): entry is WorkspaceEntry =>
        Boolean(entry) &&
        typeof entry === "object" &&
        entry.kind === "goal" &&
        typeof entry.id === "string" &&
        typeof entry.name === "string" &&
        Boolean(entry.fields) &&
        typeof entry.fields === "object" &&
        !Array.isArray(entry.fields),
    );
  } catch {
    return [];
  }
}

function writeLocalGoals(entries: WorkspaceEntry[]) {
  window.localStorage.setItem(GOALS_KEY, JSON.stringify(entries));
}

type WorkspaceContextValue = {
  state: WorkspaceState;
  dispatch: Dispatch<WorkspaceAction>;
  saveEntry: (entry: WorkspaceEntry) => Promise<void>;
  removeEntry: (id: string) => Promise<void>;
  appliancesLoading: boolean;
  applianceSaving: boolean;
  applianceSyncError: string;
  retryAppliances: () => void;
  usageState: UsageState;
  usageDispatch: Dispatch<UsageAction>;
  activeScenarioId: string | null;
  setActiveScenarioId: (id: string | null) => void;
  resetScenario: () => void;
  recentAiGoalSuggestions: GoalSuggestionHistory[];
  recordAiGoalSuggestion: (suggestion: GoalSuggestionHistory) => void;
} | null;

// Reuse one context across hot reloads so live edits don't detach pages from the provider.
const contextStore = globalThis as typeof globalThis & {
  __gridwiseWorkspaceContext?: ReturnType<typeof createContext<WorkspaceContextValue>>;
};
const WorkspaceContext = (contextStore.__gridwiseWorkspaceContext ??=
  createContext<WorkspaceContextValue>(null));

export function WorkspaceProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(workspaceReducer, undefined, createWorkspaceState);
  const [activeScenarioId, setActiveScenarioId] = useState<string | null>(null);
  const resetScenario = useCallback(() => setActiveScenarioId(null), []);
  const [recentAiGoalSuggestions, setRecentAiGoalSuggestions] = useState<GoalSuggestionHistory[]>(
    [],
  );
  const [usageState, usageDispatch] = useReducer(usageReducer, { timers: [], history: [] });
  const [appliancesLoading, setAppliancesLoading] = useState(true);
  const [applianceSaving, setApplianceSaving] = useState(false);
  const [applianceSyncError, setApplianceSyncError] = useState("");
  const [reloadIndex, setReloadIndex] = useState(0);
  const [engineerHydrated, setEngineerHydrated] = useState(false);

  useEffect(() => {
    let active = true;
    setApplianceSyncError("");
    setAppliancesLoading(true);
    try {
      dispatch({ type: "replaceAppliances", entries: readLocalAppliances() });
    } catch {
      if (active) setApplianceSyncError("Your saved appliances could not be loaded.");
    } finally {
      if (active) setAppliancesLoading(false);
    }
    return () => {
      active = false;
    };
  }, [reloadIndex]);

  useEffect(() => {
    const storage = browserStorage();
    if (storage) {
      for (const entry of loadEngineerEntries(storage)) {
        dispatch({ type: "save", entry });
      }
    }
    setEngineerHydrated(true);
  }, []);

  useEffect(() => {
    dispatch({ type: "replaceGoals", entries: readLocalGoals() });
  }, []);

  useEffect(() => {
    if (!engineerHydrated) return;
    const storage = browserStorage();
    if (storage) saveEngineerEntries(storage, state.entries);
  }, [engineerHydrated, state.entries]);

  const saveEntry = useCallback(async (entry: WorkspaceEntry) => {
    if (entry.kind === "goal") {
      const entries = readLocalGoals();
      const saved = { ...entry, name: entry.name.trim() };
      const updated = entries.some((candidate) => candidate.id === saved.id)
        ? entries.map((candidate) => (candidate.id === saved.id ? saved : candidate))
        : [...entries, saved];
      try {
        writeLocalGoals(updated);
      } catch (error) {
        throw new Error("This goal could not be saved in this browser.", { cause: error });
      }
      dispatch({ type: "save", entry: saved });
      return;
    }

    if (entry.kind !== "appliance") {
      dispatch({ type: "save", entry });
      return;
    }

    setApplianceSaving(true);
    setApplianceSyncError("");
    try {
      const entries = readLocalAppliances();
      const previous = entries.find((candidate) => candidate.id === entry.id);
      const saved = recordApplianceUsageChange(previous, {
        ...entry,
        name: entry.name.trim(),
        fields: normalizeStoredApplianceFields(entry.fields),
      });
      const updated = previous
        ? entries.map((candidate) => (candidate.id === saved.id ? saved : candidate))
        : [...entries, saved];

      writeLocalAppliances(updated);
      dispatch({ type: "save", entry: saved });
    } catch (error) {
      setApplianceSyncError("This appliance could not be saved in this browser.");
      throw error;
    } finally {
      setApplianceSaving(false);
    }
  }, []);

  const removeEntry = useCallback(
    async (id: string) => {
      const entry = state.entries.find((candidate) => candidate.id === id);
      if (entry?.kind === "appliance") {
        setApplianceSaving(true);
        setApplianceSyncError("");
        try {
          writeLocalAppliances(readLocalAppliances().filter((candidate) => candidate.id !== id));
        } catch (error) {
          setApplianceSyncError("This appliance could not be deleted from this browser.");
          throw error;
        } finally {
          setApplianceSaving(false);
        }
      } else if (entry?.kind === "goal") {
        try {
          writeLocalGoals(readLocalGoals().filter((candidate) => candidate.id !== id));
        } catch (error) {
          throw new Error("This goal could not be removed from this browser.", { cause: error });
        }
      }

      dispatch({ type: "remove", id });
      setActiveScenarioId((current) => (current === id ? null : current));
    },
    [state.entries],
  );

  const retryAppliances = useCallback(() => setReloadIndex((value) => value + 1), []);
  const recordAiGoalSuggestion = useCallback((suggestion: GoalSuggestionHistory) => {
    setRecentAiGoalSuggestions((current) => [...current, suggestion].slice(-20));
  }, []);

  return (
    <WorkspaceContext.Provider
      value={{
        state,
        dispatch,
        saveEntry,
        removeEntry,
        appliancesLoading,
        applianceSaving,
        applianceSyncError,
        retryAppliances,
        usageState,
        usageDispatch,
        activeScenarioId,
        setActiveScenarioId,
        resetScenario,
        recentAiGoalSuggestions,
        recordAiGoalSuggestion,
      }}
    >
      {children}
    </WorkspaceContext.Provider>
  );
}

export function useWorkspace() {
  const context = useContext(WorkspaceContext);
  if (!context) throw new Error("WorkspaceProvider is required");
  return context;
}
