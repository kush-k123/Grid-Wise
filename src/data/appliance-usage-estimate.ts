import type { WorkspaceEntry } from "./workspace";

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
  source: "usage-pattern" | "catalog-estimate" | "entered";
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
  const stored = positiveNumber(entry.fields["usage"]);
  if (stored !== null) {
    const basis = entry.fields["usageBasis"]?.trim() ?? "";
    const source = usagePatternFromFields(entry.fields)
      ? "usage-pattern"
      : /catalog|photo|rating/i.test(basis)
        ? "catalog-estimate"
        : "entered";
    return { kwh: stored, basis: basis || "Monthly value you entered", source };
  }

  const pattern = usagePatternFromFields(entry.fields);
  const watts = positiveNumber(entry.fields["power"]);
  if (!pattern || watts === null) return null;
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

export function energySourceLabel(source: ApplianceEnergy["source"]): string {
  if (source === "usage-pattern") return "From your usage pattern";
  if (source === "catalog-estimate") return "Catalog or photo estimate";
  return "Monthly value you entered";
}

export function totalMonthlyKwh(entries: WorkspaceEntry[]): number {
  return entries.reduce((total, entry) => {
    const energy = applianceMonthlyKwh(entry);
    return energy ? total + energy.kwh : total;
  }, 0);
}

/**
 * True when an appliance has power but still needs a usage pattern from the
 * user. A catalog or photo estimate does not count: the check-in asks for the
 * household's own pattern and replaces it.
 */
export function applianceNeedsUsage(entry: WorkspaceEntry): boolean {
  if (entry.kind !== "appliance") return false;
  if (positiveNumber(entry.fields["power"]) === null) return false;
  const energy = applianceMonthlyKwh(entry);
  return energy === null || energy.source === "catalog-estimate";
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
