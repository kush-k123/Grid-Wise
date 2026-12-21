import { categoryRatedPower } from "./appliance-rated-power";
import type { WorkspaceEntry } from "./workspace";

export const MAX_RATED_POWER_W = 30_000;
export const MAX_AVERAGE_POWER_W = 30_000;
export const MAX_DUTY_CYCLE_PERCENT = 100;
export const MAX_MONTHLY_KWH = 1_000_000;
export const MAX_USAGE_TIMES = 100_000;
export const MAX_USAGE_HOURS = 8_760;

export type OperatingAssumptionSource =
  | "user-average-power"
  | "user-duty-cycle"
  | "default-duty-cycle"
  | "rated";

export type OperatingAssumption = {
  /** Estimated average watts used for energy estimates, never a live measurement. */
  averageWatts: number;
  ratedWatts: number | null;
  averagePowerW: number | null;
  dutyCyclePercent: number | null;
  source: OperatingAssumptionSource;
  label: string;
  note: string;
};

function parsedNumber(value: unknown): number | null {
  if (typeof value === "string" && !value.trim()) return null;
  if (value === null || value === undefined) return null;
  const parsed = typeof value === "number" ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

export function parseAveragePowerW(value: unknown): number | null {
  const parsed = parsedNumber(value);
  return parsed !== null && parsed > 0 && parsed <= MAX_AVERAGE_POWER_W ? parsed : null;
}

export function parseDutyCyclePercent(value: unknown): number | null {
  const parsed = parsedNumber(value);
  return parsed !== null && parsed > 0 && parsed <= MAX_DUTY_CYCLE_PERCENT ? parsed : null;
}

export function ratedPowerWatts(fields: Record<string, string>): number | null {
  const value = Number(fields["power"]);
  if (Number.isFinite(value) && value > 0 && value <= MAX_RATED_POWER_W) return value;
  if (fields["ratedPowerSource"] === "user-cleared") return null;
  return categoryRatedPower(fields["category"]);
}

const defaultDutyRules: Array<[RegExp, number]> = [
  [/\b(refrigerator|fridge)\b/i, 0.35],
  [/\b(freezer)\b/i, 0.4],
  [/\b(electric water heater|water heater|hot water heater)\b/i, 0.2],
  [/\b(air conditioner|air conditioning|heat pump|window ac|portable ac)\b/i, 0.35],
  [/\b(dehumidifier)\b/i, 0.4],
  [/\b(humidifier)\b/i, 0.3],
  [/\b(space heater|baseboard heater|electric furnace)\b/i, 0.35],
  [/\b(clothes dryer|tumble dryer|electric dryer|gas dryer)\b/i, 0.5],
  [/\b(electric oven|electric range|electric stove|induction cooktop|electric cooktop)\b/i, 0.65],
  [/\b(iron|clothes steamer|electric blanket)\b/i, 0.5],
  [
    /\b(router|modem|wi-fi|wifi|streaming device|security camera|smart thermostat|thermostat|digital clock)\b/i,
    0.8,
  ],
];

/** Typical cycling/standby duty cycle for appliance types that rarely draw rated power continuously. */
export function defaultDutyCyclePercent(entry: Pick<WorkspaceEntry, "name" | "fields">): number | null {
  const description = `${entry.fields["presetId"] ?? ""} ${entry.name} ${entry.fields["category"] ?? ""}`;
  const match = defaultDutyRules.find(([pattern]) => pattern.test(description));
  return match ? Math.round(match[1] * 100) : null;
}

function roundWatts(value: number): number {
  return Math.round(value * 10) / 10;
}

/**
 * Resolves the average operating watts used for estimates. A user-entered average
 * wins, then a user duty cycle, then a clearly labeled typical cycling estimate,
 * and only then rated power as a continuous assumption.
 */
export function operatingAssumption(
  entry: Pick<WorkspaceEntry, "name" | "fields">,
): OperatingAssumption | null {
  const fields = entry.fields;
  const rated = ratedPowerWatts(fields);
  const average = parseAveragePowerW(fields["averagePowerW"]);
  if (average !== null) {
    return {
      averageWatts: average,
      ratedWatts: rated,
      averagePowerW: average,
      dutyCyclePercent: null,
      source: "user-average-power",
      label: "Average operating power you entered",
      note: rated
        ? `${roundWatts(average)} W average operating power you entered (${rated} W rated)`
        : `${roundWatts(average)} W average operating power you entered`,
    };
  }

  const duty = parseDutyCyclePercent(fields["dutyCyclePercent"]);
  if (duty !== null && rated !== null) {
    const watts = (rated * duty) / 100;
    return {
      averageWatts: watts,
      ratedWatts: rated,
      averagePowerW: null,
      dutyCyclePercent: duty,
      source: "user-duty-cycle",
      label: `Your ${duty}% duty-cycle assumption`,
      note: `${rated} W rated × ${duty}% duty cycle = ${roundWatts(watts)} W average (your assumption)`,
    };
  }

  const defaultDuty = defaultDutyCyclePercent(entry);
  if (defaultDuty !== null && rated !== null) {
    const watts = (rated * defaultDuty) / 100;
    return {
      averageWatts: watts,
      ratedWatts: rated,
      averagePowerW: null,
      dutyCyclePercent: defaultDuty,
      source: "default-duty-cycle",
      label: `Typical ${defaultDuty}% duty-cycle estimate`,
      note: `${rated} W rated × estimated ${defaultDuty}% duty cycle = ${roundWatts(watts)} W average (typical estimate, not measured)`,
    };
  }

  if (rated !== null) {
    return {
      averageWatts: rated,
      ratedWatts: rated,
      averagePowerW: null,
      dutyCyclePercent: null,
      source: "rated",
      label: "Rated power treated as continuous",
      note: `${rated} W rated power treated as continuous; add an average power or duty-cycle assumption if it cycles or idles`,
    };
  }

  return null;
}

export function validateOperatingAssumptionInputs(fields: Record<string, string>): string[] {
  const issues: string[] = [];
  const averageText = fields["averagePowerW"]?.trim() ?? "";
  if (averageText) {
    const average = Number(averageText);
    if (!Number.isFinite(average) || average <= 0 || average > MAX_AVERAGE_POWER_W) {
      issues.push("Average operating power must be greater than 0 and at most 30000 W.");
    }
  }
  const dutyText = fields["dutyCyclePercent"]?.trim() ?? "";
  if (dutyText) {
    const duty = Number(dutyText);
    if (!Number.isFinite(duty) || duty <= 0 || duty > MAX_DUTY_CYCLE_PERCENT) {
      issues.push("Duty cycle must be greater than 0 and at most 100%.");
    }
  }
  return issues;
}

/** Shared validation for appliance numeric and usage fields on the client and server. */
export function validateApplianceNumericFields(fields: Record<string, string>): string[] {
  const issues = validateOperatingAssumptionInputs(fields);
  const powerText = fields["power"]?.trim() ?? "";
  if (powerText) {
    const power = Number(powerText);
    if (!Number.isFinite(power) || power <= 0 || power > MAX_RATED_POWER_W) {
      issues.push("Rated power must be greater than 0 and at most 30000 W.");
    }
  }
  const usageText = fields["usage"]?.trim() ?? "";
  if (usageText) {
    const usage = Number(usageText);
    if (!Number.isFinite(usage) || usage < 0 || usage > MAX_MONTHLY_KWH) {
      issues.push("Monthly consumption must be a valid non-negative number.");
    }
  }
  const frequency = fields["usageFrequency"]?.trim() ?? "";
  if (frequency && !["daily", "weekly", "monthly"].includes(frequency)) {
    issues.push("Usage frequency must be daily, weekly, or monthly.");
  }
  const timesText = fields["usageTimesPerPeriod"]?.trim() ?? "";
  if (timesText) {
    const times = Number(timesText);
    if (!Number.isFinite(times) || times <= 0 || times > MAX_USAGE_TIMES) {
      issues.push("Usage count must be greater than 0.");
    }
  }
  const hoursText = fields["usageHoursPerUse"]?.trim() ?? "";
  if (hoursText) {
    const hours = Number(hoursText);
    if (!Number.isFinite(hours) || hours <= 0 || hours > MAX_USAGE_HOURS) {
      issues.push("Hours per use must be greater than 0.");
    }
  }
  return issues;
}
