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
} from "@/data/workspace";
import {
  deleteMyAppliance,
  listMyAppliances,
  saveMyAppliance,
} from "@/lib/account.functions";
import { useAuth } from "./auth-store";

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
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const [state, dispatch] = useReducer(workspaceReducer, undefined, createWorkspaceState);
  const [activeScenarioId, setActiveScenarioId] = useState<string | null>(null);
  const [usageState, usageDispatch] = useReducer(usageReducer, { timers: [], history: [] });
  const [appliancesLoading, setAppliancesLoading] = useState(false);
  const [applianceSaving, setApplianceSaving] = useState(false);
  const [applianceSyncError, setApplianceSyncError] = useState("");
  const [reloadIndex, setReloadIndex] = useState(0);

  useEffect(() => {
    let active = true;
    dispatch({ type: "replaceAppliances", entries: [] });
    setApplianceSyncError("");
    if (!userId) {
      setAppliancesLoading(false);
      return () => {
        active = false;
      };
    }

    setAppliancesLoading(true);
    void listMyAppliances()
      .then((entries) => {
        if (active) dispatch({ type: "replaceAppliances", entries });
      })
      .catch(() => {
        if (active) setApplianceSyncError("Your saved appliances could not be loaded.");
      })
      .finally(() => {
        if (active) setAppliancesLoading(false);
      });
    return () => {
      active = false;
    };
  }, [userId, reloadIndex]);

  const saveEntry = useCallback(async (entry: WorkspaceEntry) => {
    if (entry.kind !== "appliance") {
      dispatch({ type: "save", entry });
      return;
    }
    setApplianceSaving(true);
    setApplianceSyncError("");
    try {
      const saved = await saveMyAppliance({
        data: { id: entry.id, name: entry.name, fields: entry.fields },
      });
      dispatch({ type: "save", entry: saved });
    } catch (error) {
      setApplianceSyncError("This appliance could not be saved to your account.");
      throw error;
    } finally {
      setApplianceSaving(false);
    }
  }, []);

  const removeEntry = useCallback(async (id: string) => {
    const entry = state.entries.find((candidate) => candidate.id === id);
    if (entry?.kind === "appliance") {
      setApplianceSaving(true);
      setApplianceSyncError("");
      try {
        await deleteMyAppliance({ data: { id } });
      } catch (error) {
        setApplianceSyncError("This appliance could not be deleted from your account.");
        throw error;
      } finally {
        setApplianceSaving(false);
      }
    }
    dispatch({ type: "remove", id });
    setActiveScenarioId((current) => (current === id ? null : current));
  }, [state.entries]);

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
