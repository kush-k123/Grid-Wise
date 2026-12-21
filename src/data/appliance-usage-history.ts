import type { WorkspaceEntry } from "./workspace";
import { normalizeApplianceFields } from "./workspace";
import { resolveRatedPowerFields } from "./appliance-rated-power";
import {
  operatingAssumption,
  parseAveragePowerW,
  parseDutyCyclePercent,
  type OperatingAssumptionSource,
} from "./appliance-assumptions";
import {
  applianceMonthlyKwh,
  isUsageFrequency,
  usageScheduleFieldsFor,
  usageScheduleFromFields,
  type ApplianceEnergy,
  type UsageFrequency,
} from "./appliance-usage-estimate";

export const MAX_USAGE_HISTORY = 10;
export const MAX_USAGE_HISTORY_CHARS = 1800;

export type ApplianceUsageSnapshot = {
  recordedAt: number;
  kwh: number | null;
  ratedWatts: number | null;
  averageWatts: number | null;
  dutyCyclePercent: number | null;
  frequency: UsageFrequency | null;
  timesPerPeriod: number | null;
  hoursPerUse: number | null;
  source: ApplianceEnergy["source"] | null;
  assumptionSource: OperatingAssumptionSource | null;
};

type StoredSnapshot = {
  at: number;
  kwh: number | null;
  rated?: number | null;
  avg?: number | null;
  duty?: number | null;
  freq?: UsageFrequency;
  times?: number;
  hours?: number;
  src?: ApplianceEnergy["source"];
  as?: OperatingAssumptionSource;
};

const energySources: ApplianceEnergy["source"][] = [
  "usage-pattern",
  "catalog-estimate",
  "model-estimate",
  "entered",
];
const assumptionSources: OperatingAssumptionSource[] = [
  "user-average-power",
  "user-duty-cycle",
  "default-duty-cycle",
  "rated",
];

function finiteOrNull(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function positiveOrNull(value: unknown): number | null {
  const parsed = finiteOrNull(value);
  return parsed !== null && parsed > 0 ? parsed : null;
}

function decodeSnapshot(value: unknown): ApplianceUsageSnapshot | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const item = value as Record<string, unknown>;
  const recordedAt = finiteOrNull(item["at"]);
  if (recordedAt === null || recordedAt < 0) return null;
  const kwh = item["kwh"] === null || item["kwh"] === undefined ? null : finiteOrNull(item["kwh"]);
  if (item["kwh"] !== null && item["kwh"] !== undefined && kwh === null) return null;
  let frequency: UsageFrequency | null = null;
  if (item["freq"] !== undefined) {
    if (!isUsageFrequency(item["freq"])) return null;
    frequency = item["freq"] as UsageFrequency;
  }
  let source: ApplianceEnergy["source"] | null = null;
  if (item["src"] !== undefined) {
    if (!energySources.includes(item["src"] as ApplianceEnergy["source"])) return null;
    source = item["src"] as ApplianceEnergy["source"];
  }
  let assumptionSource: OperatingAssumptionSource | null = null;
  if (item["as"] !== undefined) {
    if (!assumptionSources.includes(item["as"] as OperatingAssumptionSource)) return null;
    assumptionSource = item["as"] as OperatingAssumptionSource;
  }
  return {
    recordedAt,
    kwh: kwh !== null && kwh >= 0 ? kwh : null,
    ratedWatts: positiveOrNull(item["rated"]),
    averageWatts: positiveOrNull(item["avg"]),
    dutyCyclePercent: positiveOrNull(item["duty"]),
    frequency,
    timesPerPeriod: positiveOrNull(item["times"]),
    hoursPerUse: positiveOrNull(item["hours"]),
    source,
    assumptionSource,
  };
}

export function parseUsageHistory(raw: string | null | undefined): ApplianceUsageSnapshot[] {
  const text = raw?.trim() ?? "";
  if (!text) return [];
  try {
    const parsed: unknown = JSON.parse(text);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map(decodeSnapshot)
      .filter((item): item is ApplianceUsageSnapshot => item !== null)
      .slice(-MAX_USAGE_HISTORY);
  } catch {
    return [];
  }
}

export function validateUsageHistoryField(raw: string | null | undefined): string[] {
  const text = raw?.trim() ?? "";
  if (!text) return [];
  if (text.length > MAX_USAGE_HISTORY_CHARS) return ["Usage history is too long."];
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return ["Usage history must be a valid JSON list."];
  }
  if (!Array.isArray(parsed)) return ["Usage history must be a list."];
  if (parsed.length > MAX_USAGE_HISTORY) return ["Usage history has too many entries."];
  if (parsed.some((item) => decodeSnapshot(item) === null)) {
    return ["Usage history contains an invalid entry."];
  }
  return [];
}

function encodeSnapshot(snapshot: ApplianceUsageSnapshot): StoredSnapshot {
  return {
    at: snapshot.recordedAt,
    kwh: snapshot.kwh,
    ...(snapshot.ratedWatts !== null ? { rated: snapshot.ratedWatts } : {}),
    ...(snapshot.averageWatts !== null ? { avg: snapshot.averageWatts } : {}),
    ...(snapshot.dutyCyclePercent !== null ? { duty: snapshot.dutyCyclePercent } : {}),
    ...(snapshot.frequency ? { freq: snapshot.frequency } : {}),
    ...(snapshot.timesPerPeriod !== null ? { times: snapshot.timesPerPeriod } : {}),
    ...(snapshot.hoursPerUse !== null ? { hours: snapshot.hoursPerUse } : {}),
    ...(snapshot.source ? { src: snapshot.source } : {}),
    ...(snapshot.assumptionSource ? { as: snapshot.assumptionSource } : {}),
  };
}

function serializeHistory(history: ApplianceUsageSnapshot[]): {
  json: string;
  history: ApplianceUsageSnapshot[];
} {
  let kept = history.slice(-MAX_USAGE_HISTORY);
  let json = JSON.stringify(kept.map(encodeSnapshot));
  while (kept.length > 1 && json.length > MAX_USAGE_HISTORY_CHARS) {
    kept = kept.slice(1);
    json = JSON.stringify(kept.map(encodeSnapshot));
  }
  return { json, history: kept };
}

function sameNumber(first: number | null, second: number | null): boolean {
  if (first === null || second === null) return first === second;
  return Math.abs(first - second) < 1e-6;
}

function sameSnapshotContent(
  first: ApplianceUsageSnapshot,
  second: ApplianceUsageSnapshot,
): boolean {
  return (
    sameNumber(first.kwh, second.kwh) &&
    sameNumber(first.ratedWatts, second.ratedWatts) &&
    sameNumber(first.averageWatts, second.averageWatts) &&
    sameNumber(first.dutyCyclePercent, second.dutyCyclePercent) &&
    first.frequency === second.frequency &&
    sameNumber(first.timesPerPeriod, second.timesPerPeriod) &&
    sameNumber(first.hoursPerUse, second.hoursPerUse) &&
    first.source === second.source &&
    first.assumptionSource === second.assumptionSource
  );
}

export function snapshotForEntry(
  entry: Pick<WorkspaceEntry, "name" | "fields"> & Partial<Pick<WorkspaceEntry, "kind">>,
  recordedAt: number,
): ApplianceUsageSnapshot {
  const asEntry: WorkspaceEntry = {
    id: "",
    kind: "appliance",
    name: entry.name,
    fields: entry.fields,
  };
  const energy = applianceMonthlyKwh(asEntry);
  const assumption = operatingAssumption(asEntry);
  const schedule = usageScheduleFromFields(entry.fields);
  const usesCycleEnergy =
    schedule?.mode === "cycle" && schedule.energyPerCycleKwh !== null;
  return {
    recordedAt,
    kwh: energy?.kwh ?? null,
    ratedWatts: assumption?.ratedWatts ?? null,
    averageWatts: usesCycleEnergy ? null : (assumption?.averageWatts ?? null),
    dutyCyclePercent: usesCycleEnergy ? null : (assumption?.dutyCyclePercent ?? null),
    frequency: schedule?.frequency ?? null,
    timesPerPeriod: schedule?.timesPerPeriod ?? null,
    hoursPerUse: schedule?.hoursPerUse ?? null,
    source: energy?.source ?? null,
    assumptionSource: usesCycleEnergy ? null : (assumption?.source ?? null),
  };
}

/**
 * Preserves the current saved fields and appends an estimate snapshot when
 * the appliance's usage or operating assumptions change over time.
 */
export function recordApplianceUsageChange(
  previous: WorkspaceEntry | undefined,
  saved: WorkspaceEntry,
  now = Date.now(),
): WorkspaceEntry {
  if (saved.kind !== "appliance") return saved;
  const fields = { ...saved.fields };
  const schedule = usageScheduleFromFields(fields);
  const assumption = operatingAssumption({ name: saved.name, fields });
  if (schedule) {
    if (schedule.mode === "cycle" && schedule.energyPerCycleKwh !== null) {
      Object.assign(fields, usageScheduleFieldsFor(null, schedule));
    } else {
      Object.assign(
        fields,
        usageScheduleFieldsFor(assumption?.averageWatts ?? null, schedule, assumption),
      );
    }
  }

  const currentEntry: WorkspaceEntry = { ...saved, fields };
  const current = snapshotForEntry(currentEntry, now);
  const baseHistory = parseUsageHistory(
    previous ? previous.fields["usageHistory"] : saved.fields["usageHistory"],
  );
  let history = baseHistory;

  if (!previous) {
    if (history.length === 0 || !sameSnapshotContent(history[history.length - 1]!, current)) {
      history = [...history, current];
    }
  } else {
    const storedAt = Number(previous.fields["usageUpdatedAt"]);
    const previousAt =
      Number.isFinite(storedAt) && storedAt > 0 ? storedAt : Math.max(0, now - 1);
    const previousSnapshot = snapshotForEntry(previous, previousAt);
    if (!sameSnapshotContent(previousSnapshot, current)) {
      if (
        history.length === 0 ||
        !sameSnapshotContent(history[history.length - 1]!, previousSnapshot)
      ) {
        history = [...history, previousSnapshot];
      }
      history = [...history, current];
    } else if (history.length === 0) {
      history = [current];
    }
  }

  const serialized = serializeHistory(history);
  if (serialized.history.length > 0) {
    fields["usageHistory"] = serialized.json;
    fields["usageUpdatedAt"] = String(serialized.history[serialized.history.length - 1]!.recordedAt);
  } else {
    delete fields["usageHistory"];
    delete fields["usageUpdatedAt"];
  }
  return { ...saved, fields };
}

/** Safely loads older or malformed appliance fields without throwing away valid data. */
export function normalizeStoredApplianceFields(
  fields: Record<string, string>,
): Record<string, string> {
  const next = resolveRatedPowerFields(normalizeApplianceFields(fields));
  for (const [key, parser] of [
    ["averagePowerW", parseAveragePowerW],
    ["dutyCyclePercent", parseDutyCyclePercent],
  ] as const) {
    const raw = next[key];
    if (raw === undefined) continue;
    const trimmed = raw.trim();
    if (!trimmed || parser(trimmed) === null) delete next[key];
    else next[key] = trimmed;
  }
  const parsedHistory = parseUsageHistory(next["usageHistory"]);
  if (parsedHistory.length === 0) {
    delete next["usageHistory"];
    delete next["usageUpdatedAt"];
  } else {
    const serialized = serializeHistory(parsedHistory);
    next["usageHistory"] = serialized.json;
    const updatedAt = Number(next["usageUpdatedAt"]);
    if (!Number.isFinite(updatedAt) || updatedAt <= 0) {
      next["usageUpdatedAt"] = String(
        serialized.history[serialized.history.length - 1]!.recordedAt,
      );
    }
  }
  return next;
}

export type UsageComparison = {
  currentKwh: number | null;
  previousKwh: number | null;
  previousAt: number | null;
  deltaKwh: number | null;
  deltaPercent: number | null;
  snapshotCount: number;
};

/** Compares the current saved estimate with the most recent different historical snapshot. */
export function compareApplianceUsage(entry: WorkspaceEntry): UsageComparison {
  const current = snapshotForEntry(entry, Date.now());
  const history = parseUsageHistory(entry.fields["usageHistory"]);
  const previous = [...history]
    .reverse()
    .find((snapshot) => snapshot.kwh !== null && !sameSnapshotContent(snapshot, current));
  const currentKwh = current.kwh;
  const previousKwh = previous?.kwh ?? null;
  const deltaKwh =
    currentKwh !== null && previousKwh !== null ? currentKwh - previousKwh : null;
  const deltaPercent =
    deltaKwh !== null && previousKwh !== null && previousKwh > 0
      ? (deltaKwh / previousKwh) * 100
      : null;
  return {
    currentKwh,
    previousKwh,
    previousAt: previous?.recordedAt ?? null,
    deltaKwh,
    deltaPercent,
    snapshotCount: history.length,
  };
}

export function describeSnapshotAssumption(snapshot: ApplianceUsageSnapshot): string {
  if (snapshot.averageWatts === null) return "—";
  const watts = Math.round(snapshot.averageWatts * 10) / 10;
  if (snapshot.assumptionSource === "user-average-power") {
    return `${watts} W average (you entered)`;
  }
  if (snapshot.assumptionSource === "user-duty-cycle") {
    return `${watts} W avg · your ${snapshot.dutyCyclePercent ?? 0}% duty`;
  }
  if (snapshot.assumptionSource === "default-duty-cycle") {
    return `${watts} W avg · est. ${snapshot.dutyCyclePercent ?? 0}% duty`;
  }
  if (snapshot.assumptionSource === "rated") {
    return `${watts} W average (rated basis)`;
  }
  return `${watts} W average`;
}
