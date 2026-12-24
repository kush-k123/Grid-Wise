import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useReducer,
  useRef,
  useState,
  type Dispatch,
  type ReactNode,
} from "react";
import {
  allocateApplianceColors,
  isValidApplianceColor,
  resolveApplianceColors,
} from "@/data/appliance-colors";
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
import { parseElectricityRate } from "@/data/savings-suggestions";
import {
  browserStorage,
  loadEngineerEntries,
  loadStoredElectricityRate,
  saveEngineerEntries,
  saveStoredElectricityRate,
} from "@/data/workspace-storage";
import { deleteMyAppliance, listMyAppliances, saveMyAppliance } from "@/lib/account.functions";
import type { GoalSuggestionHistory } from "@/lib/goal-suggestion.functions";
import { useOptionalAuth } from "./auth-store";

const APPLIANCES_KEY = "gridwise:appliances:v1";
const GOALS_KEY = "gridwise:goals:v1";
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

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

function clearLocalAppliances() {
  window.localStorage.removeItem(APPLIANCES_KEY);
}

function createApplianceUuid(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (char) => {
    const rand = (Math.random() * 16) | 0;
    return (char === "x" ? rand : (rand & 0x3) | 0x8).toString(16);
  });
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

function visibleGoals(entries: WorkspaceEntry[], userId: string | null) {
  return entries.filter(
    (entry) =>
      entry.kind === "goal" &&
      (userId
        ? !entry.fields["ownerId"] || entry.fields["ownerId"] === userId
        : !entry.fields["ownerId"]),
  );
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
  guestApplianceCount: number;
  accountApplianceCount: number;
  accountAppliancesLoaded: boolean;
  useAccountOnly: () => void;
  importingGuestAppliances: boolean;
  importGuestAppliances: () => Promise<number>;
  dismissGuestImport: () => void;
  usageState: UsageState;
  usageDispatch: Dispatch<UsageAction>;
  activeScenarioId: string | null;
  setActiveScenarioId: (id: string | null) => void;
  resetScenario: () => void;
  recentAiGoalSuggestions: GoalSuggestionHistory[];
  recordAiGoalSuggestion: (suggestion: GoalSuggestionHistory) => void;
  manualElectricityRate: number | null;
  saveElectricityRate: (rate: number | null) => void;
} | null;

// Reuse one context across hot reloads so live edits don't detach pages from the provider.
const contextStore = globalThis as typeof globalThis & {
  __gridwiseWorkspaceContext?: ReturnType<typeof createContext<WorkspaceContextValue>>;
};
const WorkspaceContext = (contextStore.__gridwiseWorkspaceContext ??=
  createContext<WorkspaceContextValue>(null));

export function WorkspaceProvider({ children }: { children: ReactNode }) {
  const auth = useOptionalAuth();
  const userId = auth?.user?.id ?? null;
  const authLoading = auth?.loading ?? false;

  const [state, dispatch] = useReducer(workspaceReducer, undefined, createWorkspaceState);
  const entriesRef = useRef<WorkspaceEntry[]>(state.entries);
  entriesRef.current = state.entries;

  const [activeScenarioId, setActiveScenarioId] = useState<string | null>(null);
  const resetScenario = useCallback(() => setActiveScenarioId(null), []);
  const [recentAiGoalSuggestions, setRecentAiGoalSuggestions] = useState<GoalSuggestionHistory[]>(
    [],
  );
  const [manualElectricityRate, setManualElectricityRate] = useState<number | null>(null);
  const [usageState, usageDispatch] = useReducer(usageReducer, { timers: [], history: [] });
  const [appliancesLoading, setAppliancesLoading] = useState(true);
  const [applianceSaving, setApplianceSaving] = useState(false);
  const [applianceSyncError, setApplianceSyncError] = useState("");
  const [guestApplianceCount, setGuestApplianceCount] = useState(0);
  const [accountApplianceCount, setAccountApplianceCount] = useState(0);
  const [accountAppliancesLoaded, setAccountAppliancesLoaded] = useState(false);
  const [importingGuestAppliances, setImportingGuestAppliances] = useState(false);
  const [reloadIndex, setReloadIndex] = useState(0);
  const [engineerHydrated, setEngineerHydrated] = useState(false);

  useEffect(() => {
    if (authLoading) return;

    let active = true;
    setApplianceSyncError("");
    setAppliancesLoading(true);
    setAccountAppliancesLoaded(false);

    if (!userId) {
      setGuestApplianceCount(0);
      try {
        dispatch({ type: "replaceAppliances", entries: readLocalAppliances() });
        setAccountApplianceCount(0);
      } catch {
        if (active) setApplianceSyncError("Your saved appliances could not be loaded.");
      } finally {
        if (active) setAppliancesLoading(false);
      }
      return () => {
        active = false;
      };
    }

    // Clear the prior account or guest inventory immediately when switching users.
    dispatch({ type: "replaceAppliances", entries: [] });
    setGuestApplianceCount(readLocalAppliances().length);

    void listMyAppliances()
      .then((entries) => {
        if (!active) return;
        dispatch({ type: "replaceAppliances", entries });
        setAccountApplianceCount(entries.filter((entry) => entry.kind === "appliance").length);
        setAccountAppliancesLoaded(true);
      })
      .catch(() => {
        if (!active) return;
        setApplianceSyncError("Your synced appliances could not be loaded.");
      })
      .finally(() => {
        if (active) setAppliancesLoading(false);
      });

    return () => {
      active = false;
    };
  }, [authLoading, userId, reloadIndex]);

  useEffect(() => {
    const storage = browserStorage();
    if (storage) setManualElectricityRate(loadStoredElectricityRate(storage));
  }, []);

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
    dispatch({ type: "replaceGoals", entries: visibleGoals(readLocalGoals(), userId) });
  }, [userId]);

  useEffect(() => {
    if (!engineerHydrated) return;
    const storage = browserStorage();
    if (storage) saveEngineerEntries(storage, state.entries);
  }, [engineerHydrated, state.entries]);

  const saveEntry = useCallback(
    async (entry: WorkspaceEntry) => {
      if (entry.kind === "goal") {
        const entries = readLocalGoals();
        const previous = entries.find((candidate) => candidate.id === entry.id);
        const ownerId = userId ?? previous?.fields["ownerId"];
        const saved = {
          ...entry,
          name: entry.name.trim(),
          fields: {
            ...entry.fields,
            ...(typeof ownerId === "string" && ownerId ? { ownerId } : {}),
          },
        };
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
        if (userId) {
          const previous = entriesRef.current.find(
            (candidate) => candidate.kind === "appliance" && candidate.id === entry.id,
          );
          const candidate = recordApplianceUsageChange(previous, {
            ...entry,
            name: entry.name.trim(),
            fields: normalizeStoredApplianceFields(entry.fields),
          });
          if (!previous && !isValidApplianceColor(candidate.fields?.["color"])) {
            const existingAppliances = entriesRef.current
              .filter((e) => e.kind === "appliance" && e.id !== candidate.id)
              .map((e) => ({ id: e.id, fields: (e.fields ?? {}) as Record<string, string> }));
            const colors = resolveApplianceColors([
              ...existingAppliances,
              { id: candidate.id, fields: candidate.fields ?? {} },
            ]);
            candidate.fields = { ...(candidate.fields ?? {}), color: colors[candidate.id]! };
          }
          const saved = await saveMyAppliance({
            data: {
              id: UUID_PATTERN.test(candidate.id) ? candidate.id : createApplianceUuid(),
              name: candidate.name,
              fields: candidate.fields,
            },
          });
          dispatch({ type: "save", entry: saved });
          return;
        }

        const entries = readLocalAppliances();
        const previous = entries.find((candidate) => candidate.id === entry.id);
        const saved = recordApplianceUsageChange(previous, {
          ...entry,
          name: entry.name.trim(),
          fields: normalizeStoredApplianceFields(entry.fields),
        });
        if (!previous && !isValidApplianceColor(saved.fields?.["color"])) {
          const existingAppliances = entries
            .filter((e) => e.kind === "appliance" && e.id !== saved.id)
            .map((e) => ({ id: e.id, fields: (e.fields ?? {}) as Record<string, string> }));
          const colors = resolveApplianceColors([
            ...existingAppliances,
            { id: saved.id, fields: saved.fields ?? {} },
          ]);
          saved.fields = { ...(saved.fields ?? {}), color: colors[saved.id]! };
        }
        const updated = previous
          ? entries.map((candidate) => (candidate.id === saved.id ? saved : candidate))
          : [...entries, saved];

        writeLocalAppliances(updated);
        dispatch({ type: "save", entry: saved });
      } catch (error) {
        setApplianceSyncError(
          userId
            ? "This appliance could not be saved to your account."
            : "This appliance could not be saved in this browser.",
        );
        throw error;
      } finally {
        setApplianceSaving(false);
      }
    },
    [userId],
  );

  const removeEntry = useCallback(
    async (id: string) => {
      const entry = entriesRef.current.find((candidate) => candidate.id === id);
      if (entry?.kind === "appliance") {
        setApplianceSaving(true);
        setApplianceSyncError("");
        try {
          if (userId) {
            await deleteMyAppliance({ data: { id } });
          } else {
            writeLocalAppliances(readLocalAppliances().filter((candidate) => candidate.id !== id));
          }
        } catch (error) {
          setApplianceSyncError(
            userId
              ? "This appliance could not be deleted from your account."
              : "This appliance could not be deleted from this browser.",
          );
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
    [userId],
  );

  const importGuestAppliances = useCallback(async () => {
    if (!userId) return 0;

    const guestEntries = readLocalAppliances();
    if (guestEntries.length === 0) {
      setGuestApplianceCount(0);
      return 0;
    }

    setImportingGuestAppliances(true);
    setApplianceSyncError("");
    const existingIds = new Set(
      entriesRef.current.filter((entry) => entry.kind === "appliance").map((entry) => entry.id),
    );
    const failed: WorkspaceEntry[] = [];
    let importedCount = 0;

    try {
      for (const guest of guestEntries) {
        if (UUID_PATTERN.test(guest.id) && existingIds.has(guest.id)) {
          continue;
        }
        try {
          const saved = await saveMyAppliance({
            data: {
              id: UUID_PATTERN.test(guest.id) ? guest.id : createApplianceUuid(),
              name: guest.name.trim(),
              fields: normalizeStoredApplianceFields(guest.fields),
            },
          });
          existingIds.add(saved.id);
          dispatch({ type: "save", entry: saved });
          importedCount += 1;
        } catch {
          failed.push(guest);
        }
      }

      if (failed.length === 0) {
        clearLocalAppliances();
        setGuestApplianceCount(0);
      } else {
        writeLocalAppliances(failed);
        setGuestApplianceCount(failed.length);
        const message =
          failed.length === 1
            ? "1 guest appliance could not be imported. Edit or remove it in guest mode, then try again."
            : `${failed.length} guest appliances could not be imported. Check their details and try again.`;
        setApplianceSyncError(message);
        throw new Error(message);
      }

      return importedCount;
    } finally {
      setImportingGuestAppliances(false);
    }
  }, [userId]);

  const dismissGuestImport = useCallback(() => {
    if (userId) {
      const goals = readLocalGoals().map((goal) =>
        !goal.fields["ownerId"] ? { ...goal, fields: { ...goal.fields, ownerId: userId } } : goal,
      );
      writeLocalGoals(goals);
    }
    setGuestApplianceCount(0);
  }, [userId]);

  const useAccountOnly = useCallback(() => {
    if (!userId || !accountAppliancesLoaded) return;
    clearLocalAppliances();
    writeLocalGoals(
      readLocalGoals().filter(
        (goal) => typeof goal.fields["ownerId"] === "string" && goal.fields["ownerId"].length > 0,
      ),
    );
    dispatch({ type: "replaceGoals", entries: visibleGoals(readLocalGoals(), userId) });
    setGuestApplianceCount(0);
  }, [userId, accountAppliancesLoaded]);

  const retryAppliances = useCallback(() => setReloadIndex((value) => value + 1), []);
  const recordAiGoalSuggestion = useCallback((suggestion: GoalSuggestionHistory) => {
    setRecentAiGoalSuggestions((current) => [...current, suggestion].slice(-20));
  }, []);
  const saveElectricityRate = useCallback((rate: number | null) => {
    const normalized = rate === null ? null : parseElectricityRate(rate);
    if (rate !== null && normalized === null) {
      throw new Error("Enter a rate between $0.001 and $10 per kWh.");
    }
    const storage = browserStorage();
    if (storage) saveStoredElectricityRate(storage, normalized);
    setManualElectricityRate(normalized);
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
        guestApplianceCount,
        accountApplianceCount,
        accountAppliancesLoaded,
        useAccountOnly,
        importingGuestAppliances,
        importGuestAppliances,
        dismissGuestImport,
        usageState,
        usageDispatch,
        activeScenarioId,
        setActiveScenarioId,
        resetScenario,
        recentAiGoalSuggestions,
        recordAiGoalSuggestion,
        manualElectricityRate,
        saveElectricityRate,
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
