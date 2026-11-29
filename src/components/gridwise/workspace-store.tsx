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
  createWorkspaceState,
  workspaceReducer,
  type WorkspaceAction,
  type WorkspaceEntry,
  type WorkspaceState,
  MAX_NEW_GOALS_PER_DAY,
} from "@/data/workspace";
import { browserStorage, loadEngineerEntries, saveEngineerEntries } from "@/data/workspace-storage";

const APPLIANCES_KEY = "gridwise:appliances:v1";
const GOALS_KEY = "gridwise:goals:v1";
const GOAL_CREATION_LOG_KEY = "gridwise:goal-creations:v1";

type GoalCreationLog = { day: string; count: number };

function localDayKey(date = new Date()): string {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
}

function readGoalCreationLog(): GoalCreationLog {
  const today = localDayKey();
  const raw = window.localStorage.getItem(GOAL_CREATION_LOG_KEY);
  if (!raw) return { day: today, count: 0 };
  try {
    const parsed: unknown = JSON.parse(raw);
    if (
      parsed &&
      typeof parsed === "object" &&
      "day" in parsed &&
      parsed.day === today &&
      "count" in parsed &&
      typeof parsed.count === "number" &&
      Number.isInteger(parsed.count) &&
      parsed.count >= 0
    ) {
      return { day: today, count: parsed.count };
    }
    return { day: today, count: 0 };
  } catch {
    throw new Error("The daily goal limit could not be checked in this browser.");
  }
}

function readLocalAppliances(): WorkspaceEntry[] {
  try {
    const raw = window.localStorage.getItem(APPLIANCES_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (entry): entry is WorkspaceEntry =>
        Boolean(entry) &&
        typeof entry === "object" &&
        entry.kind === "appliance" &&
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
      const isNewGoal = !entries.some((candidate) => candidate.id === saved.id);
      const updated = !isNewGoal
        ? entries.map((candidate) => (candidate.id === saved.id ? saved : candidate))
        : [...entries, saved];

      let previousCreationLog: string | null = null;
      try {
        if (isNewGoal) {
          previousCreationLog = window.localStorage.getItem(GOAL_CREATION_LOG_KEY);
          const log = readGoalCreationLog();
          if (log.count >= MAX_NEW_GOALS_PER_DAY) {
            throw new Error(
              `You reached the limit of ${MAX_NEW_GOALS_PER_DAY} new goals in this browser today. Edits and progress updates are still available.`,
            );
          }
          window.localStorage.setItem(
            GOAL_CREATION_LOG_KEY,
            JSON.stringify({ day: log.day, count: log.count + 1 }),
          );
        }
        writeLocalGoals(updated);
      } catch (error) {
        if (isNewGoal) {
          try {
            if (previousCreationLog === null) window.localStorage.removeItem(GOAL_CREATION_LOG_KEY);
            else window.localStorage.setItem(GOAL_CREATION_LOG_KEY, previousCreationLog);
          } catch {
            // Keep the original save error if local rollback is unavailable.
          }
        }
        if (error instanceof Error && error.message.startsWith("You reached the limit"))
          throw error;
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
      const saved = { ...entry, name: entry.name.trim() };
      const updated = entries.some((candidate) => candidate.id === saved.id)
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
