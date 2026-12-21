import type { WorkspaceEntry } from "./workspace";
import { ratedWatts } from "./appliance-usage";
import {
  operatingAssumption,
  type OperatingAssumption,
  type OperatingAssumptionSource,
} from "./appliance-assumptions";

export type UsageFrequency = "daily" | "weekly" | "monthly";
export type DurationUnit = "hours" | "minutes" | "seconds";
export type UsageMode = "runtime" | "cycle";

export const usageFrequencies: UsageFrequency[] = ["daily", "weekly", "monthly"];
export const durationUnits: DurationUnit[] = ["hours", "minutes", "seconds"];
export const usageModes: UsageMode[] = ["runtime", "cycle"];

export const MAX_HOURS_PER_PERIOD: Record<UsageFrequency, number> = {
  daily: 24,
  weekly: 168,
  monthly: 744,
};
export const MAX_USES_PER_PERIOD: Record<UsageFrequency, number> = {
  daily: 1000,
  weekly: 7000,
  monthly: 31_000,
};
export const MAX_HOURS_PER_USE = 744;
export const MAX_ENERGY_PER_CYCLE_KWH = 100;
export const MAX_MONTHLY_USAGE_KWH = 50_000;

const DAYS_PER_MONTH = 365 / 12;
const WEEKS_PER_MONTH = 52 / 12;

export type UsagePattern = {
  frequency: UsageFrequency;
  timesPerPeriod: number;
  hoursPerUse: number;
};

export type UsageSchedule = {
  mode: UsageMode;
  frequency: UsageFrequency;
  timesPerPeriod: number;
  hoursPerUse: number | null;
  energyPerCycleKwh: number | null;
  durationUnit: DurationUnit;
};

export type ApplianceEnergy = {
  kwh: number;
  basis: string;
  source: "usage-pattern" | "catalog-estimate" | "model-estimate" | "entered";
  ratedWatts: number | null;
  averageWatts: number | null;
  dutyCyclePercent: number | null;
  assumptionSource: OperatingAssumptionSource | null;
};

export function isUsageFrequency(value: unknown): value is UsageFrequency {
  return value === "daily" || value === "weekly" || value === "monthly";
}

export function isDurationUnit(value: unknown): value is DurationUnit {
  return value === "hours" || value === "minutes" || value === "seconds";
}

export function isUsageMode(value: unknown): value is UsageMode {
  return value === "runtime" || value === "cycle";
}

export function positiveNumber(value: unknown): number | null {
  if (typeof value === "string" && !value.trim()) return null;
  const parsed = typeof value === "number" ? value : Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

function roundClean(value: number): number {
  return Number(value.toPrecision(10));
}

export function durationToHours(value: number, unit: DurationUnit): number | null {
  if (!Number.isFinite(value) || value <= 0) return null;
  const hours =
    unit === "hours" ? value : unit === "minutes" ? value / 60 : value / 3600;
  if (!Number.isFinite(hours) || hours <= 0 || hours > MAX_HOURS_PER_USE) return null;
  return roundClean(hours);
}

export function hoursToDuration(hours: number, unit: DurationUnit): number {
  if (!Number.isFinite(hours) || hours <= 0) return 0;
  const converted =
    unit === "hours" ? hours : unit === "minutes" ? hours * 60 : hours * 3600;
  return roundClean(converted);
}

export function runtimePartsToMs(
  hours: number,
  minutes: number,
  seconds: number,
): number | null {
  if (
    !Number.isInteger(hours) ||
    !Number.isInteger(minutes) ||
    !Number.isInteger(seconds) ||
    hours < 0 ||
    hours > MAX_HOURS_PER_USE ||
    minutes < 0 ||
    minutes > 59 ||
    seconds < 0 ||
    seconds > 59
  ) {
    return null;
  }
  const totalSeconds = hours * 3600 + minutes * 60 + seconds;
  return totalSeconds > 0 ? totalSeconds * 1000 : null;
}

export function formatRuntime(hours: number, unit: DurationUnit = "hours"): string {
  const value = hoursToDuration(hours, unit);
  if (value <= 0) return "";
  const label = unit === "hours" ? "h" : unit === "minutes" ? "min" : "s";
  return `${value} ${label}`;
}

export function isCycleBasedAppliance(input: {
  name?: string;
  fields?: Record<string, string>;
}): boolean {
  const category = input.fields?.["category"] ?? "";
  const name = input.name ?? "";
  const text = `${category} ${name}`
    .trim()
    .toLowerCase()
    .replace(/[_/()-]+/g, " ")
    .replace(/\s+/g, " ");
  if (/\bhair dryer\b/.test(text)) return false;
  return /\b(washing machine|clothes washer|washer|clothes dryer|tumble dryer|gas dryer|electric dryer|dryer|dishwasher)\b/.test(
    text,
  );
}

export function usageModeFromFields(
  fields: Record<string, string>,
  fallback: UsageMode = "runtime",
): UsageMode {
  const raw = fields["usageMode"];
  if (isUsageMode(raw)) return raw;
  if (positiveNumber(fields["usageEnergyPerCycleKwh"]) !== null) return "cycle";
  return fallback;
}

export function usesPerMonth(frequency: UsageFrequency, timesPerPeriod: number): number {
  if (!Number.isFinite(timesPerPeriod) || timesPerPeriod <= 0) return 0;
  if (frequency === "daily") return timesPerPeriod * DAYS_PER_MONTH;
  if (frequency === "weekly") return timesPerPeriod * WEEKS_PER_MONTH;
  return timesPerPeriod;
}

/**
 * Monthly energy from operating watts and a usage pattern. This is an estimate,
 * never a measured reading. Pass estimated average operating watts, not rated
 * power, for appliances that cycle or idle.
 */
export function monthlyEnergyKwh(
  watts: number,
  frequency: UsageFrequency,
  timesPerPeriod: number,
  hoursPerUse: number,
): number {
  if (!Number.isFinite(watts) || watts <= 0) return 0;
  if (!Number.isFinite(hoursPerUse) || hoursPerUse <= 0) return 0;
  return (watts * hoursPerUse * usesPerMonth(frequency, timesPerPeriod)) / 1000;
}

export function monthlyCycleEnergyKwh(
  energyPerCycleKwh: number,
  frequency: UsageFrequency,
  cyclesPerPeriod: number,
): number {
  if (!Number.isFinite(energyPerCycleKwh) || energyPerCycleKwh <= 0) return 0;
  return energyPerCycleKwh * usesPerMonth(frequency, cyclesPerPeriod);
}

export function formatKwh(value: number): string {
  if (!Number.isFinite(value) || value <= 0) return "0";
  if (value >= 100) return value.toFixed(0);
  if (value >= 10) return value.toFixed(1);
  return value.toFixed(2);
}

export function usagePatternFromFields(fields: Record<string, string>): UsagePattern | null {
  const frequency = fields["usageFrequency"];
  if (!isUsageFrequency(frequency)) return null;
  const timesPerPeriod = positiveNumber(fields["usageTimesPerPeriod"]);
  const hoursPerUse = positiveNumber(fields["usageHoursPerUse"]);
  if (timesPerPeriod === null || hoursPerUse === null) return null;
  return { frequency, timesPerPeriod, hoursPerUse };
}

<<<<<<< HEAD
export function usageScheduleFromFields(fields: Record<string, string>): UsageSchedule | null {
  const frequency = fields["usageFrequency"];
  if (!isUsageFrequency(frequency)) return null;
  const timesPerPeriod = positiveNumber(fields["usageTimesPerPeriod"]);
  if (timesPerPeriod === null) return null;
  const rawHours = positiveNumber(fields["usageHoursPerUse"]);
  const rawCycleKwh = positiveNumber(fields["usageEnergyPerCycleKwh"]);
  const mode = usageModeFromFields(fields, "runtime");
  const durationUnit: DurationUnit = isDurationUnit(fields["usageDurationUnit"])
    ? fields["usageDurationUnit"]
    : "hours";
  if (mode === "runtime" && rawHours === null) return null;
  return {
    mode,
    frequency,
    timesPerPeriod,
    hoursPerUse: rawHours,
    energyPerCycleKwh: mode === "cycle" ? rawCycleKwh : null,
    durationUnit,
  };
}

export function validateUsageFields(
  fields: Record<string, string>,
): Array<{ field: string; message: string }> {
  const issues: Array<{ field: string; message: string }> = [];
  const rawMode = fields["usageMode"]?.trim() ?? "";
  const rawUnit = fields["usageDurationUnit"]?.trim() ?? "";
  const rawFreq = fields["usageFrequency"]?.trim() ?? "";
  const rawTimes = fields["usageTimesPerPeriod"]?.trim() ?? "";
  const rawHours = fields["usageHoursPerUse"]?.trim() ?? "";
  const rawCycleKwh = fields["usageEnergyPerCycleKwh"]?.trim() ?? "";
  const rawUsage = fields["usage"]?.trim() ?? "";

  if (rawMode && !isUsageMode(rawMode)) {
    issues.push({ field: "usageMode", message: "Invalid usage mode" });
  }
  if (rawUnit && !isDurationUnit(rawUnit)) {
    issues.push({ field: "usageDurationUnit", message: "Invalid duration unit" });
  }
  if (rawFreq && !isUsageFrequency(rawFreq)) {
    issues.push({ field: "usageFrequency", message: "Invalid usage frequency" });
  }

  const freq = isUsageFrequency(rawFreq) ? rawFreq : null;
  const mode = isUsageMode(rawMode) ? rawMode : rawCycleKwh ? "cycle" : "runtime";

  if ((rawFreq && !rawTimes) || (!rawFreq && rawTimes)) {
    issues.push({
      field: rawFreq ? "usageTimesPerPeriod" : "usageFrequency",
      message: "Usage frequency and count per period must both be provided",
    });
  }

  const times = rawTimes ? positiveNumber(rawTimes) : null;
  if (rawTimes) {
    const maxUses = MAX_USES_PER_PERIOD[freq ?? "monthly"];
    if (times === null || times > maxUses) {
      issues.push({
        field: "usageTimesPerPeriod",
        message: `Use count must be between 0 and ${maxUses}`,
      });
    }
  }

  const hours = rawHours ? positiveNumber(rawHours) : null;
  if (rawHours) {
    if (hours === null || hours > MAX_HOURS_PER_USE) {
      issues.push({
        field: "usageHoursPerUse",
        message: `Duration per use must be between 0 and ${MAX_HOURS_PER_USE} hours`,
      });
    }
  }

  if (freq && times !== null && hours !== null) {
    const maxHours = MAX_HOURS_PER_PERIOD[freq];
    if (times * hours > maxHours + 1e-6) {
      issues.push({
        field: "usageHoursPerUse",
        message: `Total runtime cannot exceed ${maxHours} hours per ${freq === "daily" ? "day" : freq === "weekly" ? "week" : "month"}`,
      });
    }
  }

  const cycleKwh = rawCycleKwh ? positiveNumber(rawCycleKwh) : null;
  if (rawCycleKwh) {
    if (cycleKwh === null || cycleKwh > MAX_ENERGY_PER_CYCLE_KWH) {
      issues.push({
        field: "usageEnergyPerCycleKwh",
        message: `Energy per cycle must be between 0 and ${MAX_ENERGY_PER_CYCLE_KWH} kWh`,
      });
    }
    if (rawMode === "runtime") {
      issues.push({
        field: "usageEnergyPerCycleKwh",
        message: "Energy per cycle is only valid for cycle-based usage",
      });
    }
    if (rawHours) {
      issues.push({
        field: "usageEnergyPerCycleKwh",
        message: "Provide either cycle duration or energy per cycle, not both",
      });
    }
  }

  if (mode === "runtime" && freq && times !== null && !rawHours) {
    issues.push({
      field: "usageHoursPerUse",
      message: "Duration per use is required for runtime-based usage",
    });
  }

  if (rawUsage) {
    const usage = positiveNumber(rawUsage);
    if (usage === null || usage > MAX_MONTHLY_USAGE_KWH) {
      issues.push({
        field: "usage",
        message: `Monthly consumption must be between 0 and ${MAX_MONTHLY_USAGE_KWH} kWh`,
      });
    }
  }

  return issues;
}

export function usageFieldsFor(watts: number, pattern: UsagePattern): Record<string, string> {
=======
export function usageFieldsFor(
  watts: number,
  pattern: UsagePattern,
  assumption?: OperatingAssumption | null,
): Record<string, string> {
  const operatingWatts = assumption?.averageWatts ?? watts;
>>>>>>> elder-cape
  const kwh = monthlyEnergyKwh(
    operatingWatts,
    pattern.frequency,
    pattern.timesPerPeriod,
    pattern.hoursPerUse,
  );
  const uses = pattern.timesPerPeriod === 1 ? "use" : "uses";
  const basis = assumption
    ? `Estimated from ${pattern.timesPerPeriod} ${uses} per ${pattern.frequency} at ${pattern.hoursPerUse} h each using ${assumption.note}; not measured`
    : `Estimated from ${pattern.timesPerPeriod} ${uses} per ${pattern.frequency} at ${pattern.hoursPerUse} h each; not measured`;
  return {
    usageFrequency: pattern.frequency,
    usageTimesPerPeriod: String(pattern.timesPerPeriod),
    usageHoursPerUse: String(pattern.hoursPerUse),
    usage: kwh > 0 ? kwh.toFixed(2) : "",
    usageBasis: basis,
  };
}

function assumptionFields(assumption: OperatingAssumption | null) {
  return {
    ratedWatts: assumption?.ratedWatts ?? null,
    averageWatts: assumption?.averageWatts ?? null,
    dutyCyclePercent: assumption?.dutyCyclePercent ?? null,
    assumptionSource: assumption?.source ?? null,
  };
}

export function usageScheduleFieldsFor(
  watts: number | null,
  schedule: UsageSchedule,
): Record<string, string> {
  const monthlyCount = usesPerMonth(schedule.frequency, schedule.timesPerPeriod);
  const periodWord =
    schedule.frequency === "daily" ? "day" : schedule.frequency === "weekly" ? "week" : "month";
  const countWord =
    schedule.mode === "cycle"
      ? schedule.timesPerPeriod === 1
        ? "cycle"
        : "cycles"
      : schedule.timesPerPeriod === 1
        ? "use"
        : "uses";

  if (schedule.mode === "cycle") {
    const base: Record<string, string> = {
      usageMode: "cycle",
      usageFrequency: schedule.frequency,
      usageTimesPerPeriod: String(schedule.timesPerPeriod),
      usageHoursPerUse: "",
      usageDurationUnit: "",
      usageEnergyPerCycleKwh: "",
    };

    if (schedule.energyPerCycleKwh !== null && schedule.energyPerCycleKwh > 0) {
      const kwh = monthlyCycleEnergyKwh(
        schedule.energyPerCycleKwh,
        schedule.frequency,
        schedule.timesPerPeriod,
      );
      return {
        ...base,
        usageEnergyPerCycleKwh: String(roundClean(schedule.energyPerCycleKwh)),
        usage: kwh > 0 ? kwh.toFixed(2) : "",
        usageBasis: `Estimated from ${schedule.timesPerPeriod} ${countWord} per ${periodWord} (${monthlyCount.toFixed(1)}/month) at ${roundClean(schedule.energyPerCycleKwh)} kWh per cycle; not measured`,
      };
    }

    if (schedule.hoursPerUse !== null && schedule.hoursPerUse > 0) {
      const kwh =
        watts !== null && watts > 0
          ? monthlyEnergyKwh(watts, schedule.frequency, schedule.timesPerPeriod, schedule.hoursPerUse)
          : 0;
      const durationLabel =
        schedule.durationUnit === "hours"
          ? `${roundClean(schedule.hoursPerUse)} h`
          : `${formatRuntime(schedule.hoursPerUse, schedule.durationUnit)} (${roundClean(schedule.hoursPerUse)} h)`;
      return {
        ...base,
        usageHoursPerUse: String(roundClean(schedule.hoursPerUse)),
        usageDurationUnit: schedule.durationUnit,
        usage: kwh > 0 ? kwh.toFixed(2) : "",
        usageBasis:
          watts !== null && watts > 0
            ? `Estimated from ${schedule.timesPerPeriod} ${countWord} per ${periodWord} (${monthlyCount.toFixed(1)}/month) at ${durationLabel} each; not measured`
            : "Cycle schedule saved; add rated power to estimate monthly kWh",
      };
    }

    return {
      ...base,
      usage: "",
      usageBasis: `Cycle schedule saved (${schedule.timesPerPeriod} ${countWord} per ${periodWord}, ${monthlyCount.toFixed(1)}/month); add cycle duration or kWh per cycle to estimate monthly kWh`,
    };
  }

  const normalizedHours = schedule.hoursPerUse ?? 0;
  const kwh =
    watts !== null && watts > 0 && normalizedHours > 0
      ? monthlyEnergyKwh(watts, schedule.frequency, schedule.timesPerPeriod, normalizedHours)
      : 0;
  const durationLabel =
    schedule.durationUnit === "hours"
      ? `${roundClean(normalizedHours)} h`
      : `${formatRuntime(normalizedHours, schedule.durationUnit)} (${roundClean(normalizedHours)} h)`;
  return {
    usageMode: "runtime",
    usageFrequency: schedule.frequency,
    usageTimesPerPeriod: String(schedule.timesPerPeriod),
    usageHoursPerUse: normalizedHours > 0 ? String(roundClean(normalizedHours)) : "",
    usageDurationUnit: schedule.durationUnit,
    usageEnergyPerCycleKwh: "",
    usage: kwh > 0 ? kwh.toFixed(2) : "",
    usageBasis:
      watts !== null && watts > 0
        ? `Estimated from ${schedule.timesPerPeriod} ${countWord} per ${schedule.frequency} at ${durationLabel} each; not measured`
        : "Usage pattern saved; add rated power to estimate monthly kWh",
  };
}

/**
<<<<<<< HEAD
 * The one monthly kWh value the consumer views use. A stored usage schedule
 * wins over a cached total, and cycle schedules without duration or
 * kWh-per-cycle data never fabricate an estimate.
=======
 * The one monthly kWh value the consumer views use. A stored usage pattern wins,
 * then a stored monthly value, and anything else is treated as not set.
>>>>>>> elder-cape
 */
export function applianceMonthlyKwh(entry: WorkspaceEntry): ApplianceEnergy | null {
  if (entry.kind !== "appliance") return null;

<<<<<<< HEAD
  const schedule = usageScheduleFromFields(entry.fields);
  if (schedule) {
    if (schedule.mode === "cycle" && schedule.energyPerCycleKwh !== null) {
      const kwh = monthlyCycleEnergyKwh(
        schedule.energyPerCycleKwh,
        schedule.frequency,
        schedule.timesPerPeriod,
      );
      if (kwh <= 0) return null;
      return {
        kwh,
        basis: usageScheduleFieldsFor(null, schedule)["usageBasis"] ?? "",
        source: "usage-pattern",
      };
    }

    if (schedule.hoursPerUse !== null && schedule.hoursPerUse > 0) {
      const watts = ratedWatts(entry);
      if (watts === null) return null;
      const kwh = monthlyEnergyKwh(
        watts,
        schedule.frequency,
        schedule.timesPerPeriod,
        schedule.hoursPerUse,
      );
      if (kwh <= 0) return null;
      return {
        kwh,
        basis: usageScheduleFieldsFor(watts, schedule)["usageBasis"] ?? "",
        source: "usage-pattern",
      };
    }

    return null;
=======
  const pattern = usagePatternFromFields(entry.fields);
  if (pattern) {
    const assumption = operatingAssumption(entry);
    if (assumption === null) return null;
    const kwh = monthlyEnergyKwh(
      assumption.averageWatts,
      pattern.frequency,
      pattern.timesPerPeriod,
      pattern.hoursPerUse,
    );
    if (kwh <= 0) return null;
    return {
      kwh,
      basis: usageFieldsFor(assumption.averageWatts, pattern, assumption)["usageBasis"] ?? "",
      source: "usage-pattern",
      ...assumptionFields(assumption),
    };
>>>>>>> elder-cape
  }

  const stored = positiveNumber(entry.fields["usage"]);
  if (stored !== null) {
    const basis = entry.fields["usageBasis"]?.trim() ?? "";
    const source = /model recall/i.test(basis)
      ? "model-estimate"
      : /catalog|photo|rating/i.test(basis)
        ? "catalog-estimate"
        : "entered";
    return {
      kwh: stored,
      basis: basis || "Monthly value you entered",
      source,
      ratedWatts: ratedWatts(entry),
      averageWatts: null,
      dutyCyclePercent: null,
      assumptionSource: null,
    };
  }
  return null;
}

export function energySourceLabel(source: ApplianceEnergy["source"]): string {
  if (source === "usage-pattern") return "Estimated from your usage pattern";
  if (source === "catalog-estimate") return "Catalog or photo estimate";
  if (source === "model-estimate") return "AI model recall · unverified";
  return "Monthly value you entered";
}

export function energySourceSummary(entries: WorkspaceEntry[]): string {
  const sources = new Set(
    entries
      .map(applianceMonthlyKwh)
      .filter((energy): energy is ApplianceEnergy => energy !== null)
      .map((energy) => energy.source),
  );
  const labels = [
    sources.has("usage-pattern") ? "your usage patterns" : null,
    sources.has("catalog-estimate") ? "catalog or photo ratings" : null,
    sources.has("model-estimate") ? "unverified AI model recall" : null,
    sources.has("entered") ? "values you entered" : null,
  ].filter((label): label is string => label !== null);
  if (labels.length === 0) return "No monthly estimates yet";
  if (labels.length === 1) return `From ${labels[0]}`;
  return `Includes ${labels.join(", ")}`;
}

export function totalMonthlyKwh(entries: WorkspaceEntry[]): number {
  return entries.reduce((total, entry) => {
    const energy = applianceMonthlyKwh(entry);
    return energy ? total + energy.kwh : total;
  }, 0);
}

/**
 * True when an appliance still needs a household usage pattern. A catalog or
 * model estimate does not count as the user's own pattern.
 */
export function applianceNeedsUsage(entry: WorkspaceEntry): boolean {
  if (entry.kind !== "appliance") return false;
  const energy = applianceMonthlyKwh(entry);
  if (usageScheduleFromFields(entry.fields)) return false;
  return (
    energy === null || energy.source === "catalog-estimate" || energy.source === "model-estimate"
  );
}

/**
 * Always-on appliances read more naturally as one daily use of 24 hours.
 * These are starting points the user can change before saving.
 */
export function suggestedUsagePattern(entry: WorkspaceEntry): UsagePattern {
  const key = `${entry.fields["presetId"] ?? ""} ${entry.name}`.toLowerCase();
  if (/refrigerator|freezer|router|water heater|dehumidifier|humidifier|thermostat/.test(key)) {
    return { frequency: "daily", timesPerPeriod: 1, hoursPerUse: 24 };
  }
  return { frequency: "daily", timesPerPeriod: 1, hoursPerUse: 1 };
}
