import type { WorkspaceEntry } from "./workspace";
<<<<<<< HEAD
import { categoryRatedPower, parseRatedPowerWatts } from "./appliance-rated-power";
=======
import { operatingAssumption, ratedPowerWatts } from "./appliance-assumptions";
>>>>>>> elder-cape

export type ApplianceTimer = {
  applianceId: string;
  name: string;
  watts: number;
  powerBasis?: string;
  startedAt: number;
  runningSince: number | null;
  elapsedMs: number;
};
export type ApplianceUsage = {
  id: string;
  applianceId: string;
  name: string;
  watts: number;
  powerBasis?: string;
  durationMs: number;
  recordedAt: number;
  source: "timer" | "manual";
};
export type UsageState = { timers: ApplianceTimer[]; history: ApplianceUsage[] };
export type UsageAction =
  | { type: "start"; appliance: WorkspaceEntry; now: number }
  | { type: "pause" | "resume"; applianceId: string; now: number }
  | { type: "finish"; applianceId: string; now: number; id: string }
  | {
      type: "manual";
      appliance: WorkspaceEntry;
      durationMs: number;
      recordedAt: number;
      id: string;
    }
  | { type: "delete"; id: string }
  | { type: "clear" };

export function ratedWatts(appliance: WorkspaceEntry): number | null {
  if (appliance.kind !== "appliance") return null;
  return ratedPowerWatts(appliance.fields);
}
export function elapsedMs(timer: ApplianceTimer, now: number): number {
  return (
    timer.elapsedMs + (timer.runningSince === null ? 0 : Math.max(0, now - timer.runningSince))
  );
}
export function energyKwh(watts: number, durationMs: number): number {
  return (watts * durationMs) / 3_600_000 / 1000;
}
export function formatDuration(ms: number): string {
  const seconds = Math.floor(ms / 1000);
  return [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60]
    .map((value) => String(value).padStart(2, "0"))
    .join(":");
}
export function usageReducer(state: UsageState, action: UsageAction): UsageState {
  if (action.type === "clear") return { ...state, history: [] };
  if (action.type === "delete")
    return { ...state, history: state.history.filter((record) => record.id !== action.id) };
  if (action.type === "start") {
    const assumption = operatingAssumption(action.appliance);
    const watts = assumption?.averageWatts ?? null;
    if (watts === null || state.timers.some((timer) => timer.applianceId === action.appliance.id))
      return state;
    return {
      ...state,
      timers: [
        ...state.timers,
        {
          applianceId: action.appliance.id,
          name: action.appliance.name,
          watts,
          ...(assumption?.note ? { powerBasis: assumption.note } : {}),
          startedAt: action.now,
          runningSince: action.now,
          elapsedMs: 0,
        },
      ],
    };
  }
  if (action.type === "manual") {
    const assumption = operatingAssumption(action.appliance);
    const watts = assumption?.averageWatts ?? null;
    if (
      watts === null ||
      !Number.isFinite(action.durationMs) ||
      action.durationMs <= 0 ||
      !Number.isFinite(action.recordedAt)
    )
      return state;
    return {
      ...state,
      history: [
        ...state.history,
        {
          id: action.id,
          applianceId: action.appliance.id,
          name: action.appliance.name,
          watts,
          ...(assumption?.note ? { powerBasis: assumption.note } : {}),
          durationMs: action.durationMs,
          recordedAt: action.recordedAt,
          source: "manual",
        },
      ],
    };
  }
  const timer = state.timers.find((item) => item.applianceId === action.applianceId);
  if (!timer) return state;
  if (action.type === "finish") {
    const durationMs = elapsedMs(timer, action.now);
    return {
      timers: state.timers.filter((item) => item !== timer),
      history:
        durationMs > 0
          ? [
              ...state.history,
              {
                id: action.id,
                applianceId: timer.applianceId,
                name: timer.name,
                watts: timer.watts,
                ...(timer.powerBasis ? { powerBasis: timer.powerBasis } : {}),
                durationMs,
                recordedAt: action.now,
                source: "timer",
              },
            ]
          : state.history,
    };
  }
  if (
    (action.type === "pause" && timer.runningSince === null) ||
    (action.type === "resume" && timer.runningSince !== null)
  )
    return state;
  return {
    ...state,
    timers: state.timers.map((item) =>
      item !== timer
        ? item
        : {
            ...timer,
            elapsedMs: elapsedMs(timer, action.now),
            runningSince: action.type === "pause" ? null : action.now,
          },
    ),
  };
}
