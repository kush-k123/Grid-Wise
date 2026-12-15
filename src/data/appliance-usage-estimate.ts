import type { WorkspaceEntry } from "./workspace";
import { ratedWatts } from "./appliance-usage";

export type UsageFrequency = "daily" | "weekly" | "monthly";

export const usageFrequencies: UsageFrequency[] = ["daily", "weekly", "monthly"];

const DAYS_PER_MONTH = 365 / 12;
const WEEKS_PER_MONTH = 52 / 12;

export type UsagePattern = {
  frequency: UsageFrequency;
  timesPerPeriod: number;
  hoursPerUse: number;
};

export type ApplianceEnergy = {
  kwh: number;
  basis: string;
  source: "usage-pattern" | "catalog-estimate" | "model-estimate" | "entered";
};

export function isUsageFrequency(value: unknown): value is UsageFrequency {
  return value === "daily" || value === "weekly" || value === "monthly";
}

export function positiveNumber(value: unknown): number | null {
  const parsed = typeof value === "number" ? value : Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

export function usesPerMonth(frequency: UsageFrequency, timesPerPeriod: number): number {
  if (!Number.isFinite(timesPerPeriod) || timesPerPeriod <= 0) return 0;
  if (frequency === "daily") return timesPerPeriod * DAYS_PER_MONTH;
  if (frequency === "weekly") return timesPerPeriod * WEEKS_PER_MONTH;
  return timesPerPeriod;
}

/**
 * Monthly energy from rated power and a usage pattern. This is an estimate:
 * rated power × hours per use × uses per month, never a measured reading.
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

export function usageFieldsFor(watts: number, pattern: UsagePattern): Record<string, string> {
  const kwh = monthlyEnergyKwh(
    watts,
    pattern.frequency,
    pattern.timesPerPeriod,
    pattern.hoursPerUse,
  );
  const uses = pattern.timesPerPeriod === 1 ? "use" : "uses";
  return {
    usageFrequency: pattern.frequency,
    usageTimesPerPeriod: String(pattern.timesPerPeriod),
    usageHoursPerUse: String(pattern.hoursPerUse),
    usage: kwh > 0 ? kwh.toFixed(2) : "",
    usageBasis: `Estimated from ${pattern.timesPerPeriod} ${uses} per ${pattern.frequency} at ${pattern.hoursPerUse} h each; not measured`,
  };
}

/**
 * The one monthly kWh value the consumer views use. A stored value wins, then a
 * stored usage pattern, and anything else is treated as not set.
 */
export function applianceMonthlyKwh(entry: WorkspaceEntry): ApplianceEnergy | null {
  if (entry.kind !== "appliance") return null;

  const pattern = usagePatternFromFields(entry.fields);
  if (pattern) {
    const watts = ratedWatts(entry);
    if (watts === null) return null;
    const kwh = monthlyEnergyKwh(
      watts,
      pattern.frequency,
      pattern.timesPerPeriod,
      pattern.hoursPerUse,
    );
    if (kwh <= 0) return null;
    return {
      kwh,
      basis: usageFieldsFor(watts, pattern)["usageBasis"] ?? "",
      source: "usage-pattern",
    };
  }

  const stored = positiveNumber(entry.fields["usage"]);
  if (stored !== null) {
    const basis = entry.fields["usageBasis"]?.trim() ?? "";
    const source = /model recall/i.test(basis)
      ? "model-estimate"
      : /catalog|photo|rating/i.test(basis)
        ? "catalog-estimate"
        : "entered";
    return { kwh: stored, basis: basis || "Monthly value you entered", source };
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
  if (usagePatternFromFields(entry.fields)) return false;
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
