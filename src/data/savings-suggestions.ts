import type { WorkspaceEntry } from "./workspace";
import { applianceRatedPowerSource } from "./appliance-rated-power";
import { operatingAssumption, type OperatingAssumptionSource } from "./appliance-assumptions";
import { compareApplianceUsage } from "./appliance-usage-history";
import {
  applianceMonthlyKwh,
  formatKwh,
  usageScheduleFromFields,
  usesPerMonth,
  type UsageSchedule,
} from "./appliance-usage-estimate";

export const DEFAULT_COST_PER_KWH = 0.17;
export const MAX_COST_PER_KWH = 10;
export const PLANNING_REDUCTION_FRACTION = 0.1;
export const USAGE_REDUCTION_FRACTION = 0.25;
const EFFECTIVE_USAGE_REDUCTION_FRACTION = Math.min(1, Math.max(0, USAGE_REDUCTION_FRACTION));
export const MAX_SAVINGS_SUGGESTIONS = 5;
export const MIN_MEANINGFUL_MONTHLY_COST = 0.25;
export const MIN_MEANINGFUL_MONTHLY_KWH = 1.0;

const DAYS_PER_MONTH = 365 / 12;
const WEEKS_PER_MONTH = 52 / 12;

export type GoalEffort = "Low" | "Medium" | "High";
export type GoalImpact = "Low" | "Medium" | "High";
export type RateSourceKind = "bill" | "manual" | "default";

export function parseElectricityRate(value: unknown): number | null {
  if (value === null || value === undefined) return null;
  if (typeof value === "string" && !value.trim()) return null;
  const parsed = typeof value === "number" ? value : Number(value);
  return Number.isFinite(parsed) && parsed > 0 && parsed <= MAX_COST_PER_KWH ? parsed : null;
}

export function rateSourceLabel(kind: RateSourceKind): string {
  if (kind === "bill") return "your bill";
  if (kind === "manual") return "your rate";
  return "default estimate";
}

export type SavingsSuggestion = {
  id: string;
  applianceId: string;
  applianceName: string;
  title: string;
  detail: string;
  difficulty: "Easy" | "Moderate";
  effort: GoalEffort;
  impact: GoalImpact;
  rationale: string;
  monthlyKwhSaved: number;
  monthlyCostSaved: number;
  annualCostSaved: number;
  electricityRate: number;
  rateSource: RateSourceKind;
  confidence: "Pattern-based" | "Entered estimate";
  priorityScore: number;
  actionKey: string;
  assumption: string;
  timeSavedPerUseHours: number | null;
  dailyTimeSavedHours: number | null;
  weeklyTimeSavedHours: number | null;
  monthlyTimeSavedHours: number | null;
  timeSavedPeriod: "day" | "week" | "month" | null;
  timeSavedPerPeriodHours: number | null;
};

export type SavingsSuggestionOptions = {
  rateSource?: RateSourceKind;
  maxResults?: number;
  includeLowValue?: boolean;
};

export type ElectricityRateDetails = {
  rate: number;
  source: string;
  sourceKind: RateSourceKind;
  billLabel?: string;
};

function stripUnsafeGoalCharacters(value: string): string {
  let cleaned = "";
  for (const character of value) {
    const code = character.codePointAt(0) ?? 0;
    const isControl = code <= 0x1f || code === 0x7f;
    const isInvisibleOrBidi =
      (code >= 0x200b && code <= 0x200f) ||
      (code >= 0x202a && code <= 0x202e) ||
      (code >= 0x2066 && code <= 0x2069);
    cleaned += isControl || isInvisibleOrBidi ? " " : character;
  }
  return cleaned;
}

export function sanitizeGoalText(value: string, maxLength: number): string {
  return stripUnsafeGoalCharacters(value)
    .replace(/[<>]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLength);
}

export function hasUnsupportedSavingsClaim(text: string): boolean {
  if (
    /(?:[$€£]\s*\d|\b\d+(?:[.,]\d+)?\s*(?:%|percent(?:age)?|kwh|wh|mwh|kilowatt[- ]?hours?|watt[- ]?hours?|watts?|kw|kilowatts?|volts?|amps?|amperes?|dollars?|cents?|bucks?|usd|(?:milli)?seconds?|secs?|minutes?|mins?|hours?|hrs?|days?|weeks?|months?|years?|cycles?|loads?|runs?|times|uses?|sessions?)\b|\b\d+(?:[.,]\d+)?\s*(?:fewer|less|more|shorter|longer|earlier)\b)/i.test(
      text,
    )
  ) {
    return true;
  }
  if (
    /\b(?:one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|dozen)\s+(?:%|percent|seconds?|minutes?|hours?|days?|weeks?|months?|kwh|watts?|dollars?|cycles?|loads?|runs?|times|uses?)\b/i.test(
      text,
    )
  ) {
    return true;
  }
  if (
    /\b(?:halve|halved|halving|cut\s+in\s+half|reduce\s+(?:it\s+|use\s+)?(?:by\s+)?half|double\s+(?:the\s+)?(?:savings|runtime|use)|eliminate\s+(?:all\s+)?(?:runtime|use|usage|energy)|zero\s+(?:runtime|use|usage)|a\s+third|a\s+quarter|one[- ]third|one[- ]quarter|every\s+other|every\s+second|alternate\s+(?:days?|weeks?|cycles?|loads?|runs?|uses?))\b/i.test(
      text,
    )
  ) {
    return true;
  }
  if (
    /\b(?:few|several|couple(?:\s+of)?|many)\s+(?:seconds?|minutes?|hours?|days?|weeks?|months?|percent|cycles?|loads?|runs?|times|uses?)\b/i.test(
      text,
    )
  ) {
    return true;
  }
  return /\b(?:save|saving|saves|cut|cuts|reduce|reduces|trim|trims|shave|shaves|lower|lowers|drop|drops)\b[^.!?]{0,50}\b(?:seconds?|minutes?|hours?|days?|weeks?|months?|percent(?:age)?|dollars?|kwh|watts?)\b/i.test(
    text,
  );
}

const GENERIC_ADVICE_PATTERNS: RegExp[] = [
  /^(?:save|reduce|cut|lower|decrease|minimize|limit)\s+(?:your\s+|the\s+)?(?:energy|electricity|power|bill|usage|consumption)\b(?!.*\b(?:cycle|load|air[- ]dry|batch|preheat|timer|sleep|unoccupied|shorter|fewer|minute|hour|setpoint|residual)\b)/i,
  /\b(?:unplug|turn off|switch off|power down)\s+(?:your\s+)?(?:appliances?|devices?|electronics?|chargers?|lights?)\s+(?:when\s+not\s+in\s+use|when\s+leaving|overnight)\b/i,
  /\b(?:be\s+(?:more\s+)?mindful|pay\s+(?:more\s+)?attention|try\s+to\s+use\s+less|use\s+(?:it\s+|them\s+|your\s+appliances?\s+)?(?:more\s+)?efficiently|practice\s+energy[- ]sav(?:ing|ings)|adopt\s+better\s+habits|small\s+changes\s+add\s+up)\b/i,
  /\b(?:consider\s+(?:buying|upgrading|replacing|switching\s+to)|upgrade\s+to|invest\s+in)\s+(?:an?\s+)?(?:energy\s+star|newer|more\s+efficient|smart|led|modern)\b/i,
  /\b(?:check\s+your\s+bill|monitor\s+your\s+(?:usage|consumption)|track\s+your\s+energy|set\s+an\s+energy\s+goal|reduce\s+overall\s+consumption)\b/i,
  /\b(?:phantom\s+loads?|vampire\s+(?:power|draw|loads?)|standby\s+power)\b/i,
  /\b(?:saving\s+energy\s+helps|good\s+for\s+the\s+(?:planet|environment)|lower\s+your\s+carbon\s+footprint)\b/i,
];

const STOP_WORDS = new Set([
  "a",
  "an",
  "and",
  "the",
  "to",
  "of",
  "for",
  "in",
  "on",
  "at",
  "by",
  "with",
  "your",
  "this",
  "that",
  "it",
  "or",
  "is",
  "be",
  "as",
  "use",
  "using",
  "energy",
  "electricity",
  "power",
  "save",
  "saving",
  "less",
  "more",
]);

function meaningfulWordCount(text: string, applianceName?: string): number {
  let cleaned = text.toLowerCase();
  if (applianceName?.trim()) {
    const escaped = applianceName.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    cleaned = cleaned.replace(new RegExp(escaped, "gi"), " ");
  }
  return cleaned
    .replace(/[^a-z0-9\s]+/g, " ")
    .split(/\s+/)
    .filter((word) => word.length > 2 && !STOP_WORDS.has(word)).length;
}

/**
 * Rejects generic, obvious, or hardware-upgrade filler advice that provides
 * no concrete, data-backed action for the user's appliance.
 */
export function isGenericGoalAdvice(
  title: string,
  description: string,
  applianceName?: string,
): boolean {
  const combined = `${title}. ${description}`.trim();
  if (!combined) return true;
  if (GENERIC_ADVICE_PATTERNS.some((pattern) => pattern.test(title.trim()))) return true;
  if (GENERIC_ADVICE_PATTERNS.some((pattern) => pattern.test(description.trim()))) return true;
  if (meaningfulWordCount(title, applianceName) < 2) return true;
  if (meaningfulWordCount(description, applianceName) < 4) return true;
  return false;
}

export function electricityRateDetails(
  records: WorkspaceEntry[],
  manualRate?: number | null,
): ElectricityRateDetails {
  const enteredRate = parseElectricityRate(manualRate);
  if (enteredRate !== null) {
    return {
      rate: enteredRate,
      source: "the rate you entered",
      sourceKind: "manual",
    };
  }
  const latest = [...records].reverse().find((entry) => {
    if (entry.kind !== "usage") return false;
    const consumption = Number(entry.fields["consumption"]);
    const bill = Number(entry.fields["bill"]);
    return Number.isFinite(consumption) && consumption > 0 && Number.isFinite(bill) && bill > 0;
  });
  if (latest) {
    const rate = Number(latest.fields["bill"]) / Number(latest.fields["consumption"]);
    if (Number.isFinite(rate) && rate > 0 && rate < 10) {
      const billLabel = sanitizeGoalText(latest.name, 60);
      return {
        rate,
        source: `your latest bill (${billLabel})`,
        sourceKind: "bill",
        billLabel,
      };
    }
  }
  return {
    rate: DEFAULT_COST_PER_KWH,
    source: `the default $${DEFAULT_COST_PER_KWH.toFixed(2)}/kWh estimate`,
    sourceKind: "default",
  };
}

export function costPerKwhFromRecords(
  records: WorkspaceEntry[],
  manualRate?: number | null,
): {
  rate: number;
  source: string;
} {
  const details = electricityRateDetails(records, manualRate);
  return { rate: details.rate, source: details.source };
}

export function hasUsableSavingsEstimate(appliance: WorkspaceEntry): boolean {
  const energy = applianceMonthlyKwh(appliance);
  return energy !== null && (energy.source === "usage-pattern" || energy.source === "entered");
}

export function formatDurationReadable(hours: number): string {
  if (!Number.isFinite(hours) || hours <= 0) return "";
  const totalSeconds = hours * 3600;
  if (totalSeconds < 60) {
    if (totalSeconds < 10) {
      const rounded = Math.round(totalSeconds * 10) / 10;
      if (rounded <= 0) return "<0.1 sec";
      const text = Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
      return `${text} sec`;
    }
    const rounded = Math.round(totalSeconds);
    return rounded >= 60 ? "1 min" : `${rounded} sec`;
  }
  const totalMinutes = totalSeconds / 60;
  if (totalMinutes < 60) {
    if (totalMinutes < 10) {
      const rounded = Math.round(totalMinutes * 10) / 10;
      if (rounded >= 60) return "1 hr";
      const text = Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
      return `${text} min`;
    }
    const rounded = Math.round(totalMinutes);
    return rounded >= 60 ? "1 hr" : `${rounded} min`;
  }
  const roundedHours = Math.round(hours * 10) / 10;
  if (roundedHours <= 0) return "<0.1 hr";
  const text = Number.isInteger(roundedHours) ? String(roundedHours) : roundedHours.toFixed(1);
  return roundedHours === 1 ? "1 hr" : `${text} hrs`;
}

function formatCount(value: number): string {
  if (!Number.isFinite(value)) return "0";
  return String(Math.round(value * 100) / 100);
}

function deriveTimeReductionHours(hoursPerUse: number): number {
  if (!Number.isFinite(hoursPerUse) || hoursPerUse <= 0) return 0;
  // A proportional planning reduction scales with the saved runtime and can
  // never exceed the actual runtime for one use.
  return Math.min(hoursPerUse, hoursPerUse * EFFECTIVE_USAGE_REDUCTION_FRACTION);
}

type TimeSavingsCalculation = {
  timeSavedPerUseHours: number;
  dailyTimeSavedHours: number;
  weeklyTimeSavedHours: number;
  monthlyTimeSavedHours: number;
  timeSavedPeriod: "day" | "week" | "month";
  timeSavedPerPeriodHours: number;
};

function calculateTimeSavings(
  schedule: UsageSchedule,
  savedPerUseHours: number,
): TimeSavingsCalculation | null {
  const monthlyUses = usesPerMonth(schedule.frequency, schedule.timesPerPeriod);
  if (
    !Number.isFinite(monthlyUses) ||
    monthlyUses <= 0 ||
    !Number.isFinite(savedPerUseHours) ||
    savedPerUseHours <= 0 ||
    savedPerUseHours > (schedule.hoursPerUse ?? 0) + 1e-9
  ) {
    return null;
  }
  // Derive each cadence from the saved frequency directly so per-use,
  // daily, weekly and monthly totals stay distinct and consistent.
  const usesPerDay =
    schedule.frequency === "daily"
      ? schedule.timesPerPeriod
      : schedule.frequency === "weekly"
        ? schedule.timesPerPeriod / 7
        : schedule.timesPerPeriod / DAYS_PER_MONTH;
  const usesPerWeek =
    schedule.frequency === "daily"
      ? schedule.timesPerPeriod * 7
      : schedule.frequency === "weekly"
        ? schedule.timesPerPeriod
        : schedule.timesPerPeriod / WEEKS_PER_MONTH;
  const dailyTimeSavedHours = savedPerUseHours * usesPerDay;
  const weeklyTimeSavedHours = savedPerUseHours * usesPerWeek;
  const monthlyTimeSavedHours = savedPerUseHours * monthlyUses;
  if (monthlyTimeSavedHours <= 0) return null;
  const timeSavedPeriod =
    schedule.frequency === "daily" ? "day" : schedule.frequency === "weekly" ? "week" : "month";
  const timeSavedPerPeriodHours =
    timeSavedPeriod === "day"
      ? dailyTimeSavedHours
      : timeSavedPeriod === "week"
        ? weeklyTimeSavedHours
        : monthlyTimeSavedHours;
  return {
    timeSavedPerUseHours: savedPerUseHours,
    dailyTimeSavedHours,
    weeklyTimeSavedHours,
    monthlyTimeSavedHours,
    timeSavedPeriod,
    timeSavedPerPeriodHours,
  };
}

function noTimeSavings(): Pick<
  ActionPlan,
  | "timeSavedPerUseHours"
  | "dailyTimeSavedHours"
  | "weeklyTimeSavedHours"
  | "monthlyTimeSavedHours"
  | "timeSavedPeriod"
  | "timeSavedPerPeriodHours"
> {
  return {
    timeSavedPerUseHours: null,
    dailyTimeSavedHours: null,
    weeklyTimeSavedHours: null,
    monthlyTimeSavedHours: null,
    timeSavedPeriod: null,
    timeSavedPerPeriodHours: null,
  };
}

function classifyImpact(
  monthlyKwhSaved: number,
  annualCostSaved: number,
  sharePercent: number,
): GoalImpact {
  if (monthlyKwhSaved >= 15 || annualCostSaved >= 30 || sharePercent >= 15) return "High";
  if (monthlyKwhSaved >= 4 || annualCostSaved >= 8 || sharePercent >= 6) return "Medium";
  return "Low";
}

function effortToDifficulty(effort: GoalEffort): SavingsSuggestion["difficulty"] {
  return effort === "Low" ? "Easy" : "Moderate";
}

function roundCurrency(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function computePriorityScore(
  monthlyCostSaved: number,
  monthlyKwhSaved: number,
  effort: GoalEffort,
  confidence: SavingsSuggestion["confidence"],
): number {
  const effortWeight = effort === "Low" ? 1.35 : effort === "Medium" ? 1.0 : 0.65;
  const confidenceWeight = confidence === "Pattern-based" ? 1.15 : 0.85;
  return Number(
    ((monthlyCostSaved * 10 + monthlyKwhSaved * 0.5) * effortWeight * confidenceWeight).toFixed(2),
  );
}

function formatShareNote(applianceKwh: number, totalKwh: number): string {
  if (totalKwh <= 0 || applianceKwh <= 0) return "";
  const pct = (applianceKwh / totalKwh) * 100;
  if (pct < 1) return "";
  return ` (${pct.toFixed(0)}% of your tracked estimate)`;
}

type ActionPlan = {
  actionKey: string;
  title: string;
  detail: string;
  effort: GoalEffort;
  monthlyKwhSaved: number;
  assumption: string;
  rationale: string;
  timeSavedPerUseHours: number | null;
  dailyTimeSavedHours: number | null;
  weeklyTimeSavedHours: number | null;
  monthlyTimeSavedHours: number | null;
  timeSavedPeriod: "day" | "week" | "month" | null;
  timeSavedPerPeriodHours: number | null;
};

function buildActionPlan(params: {
  appliance: WorkspaceEntry;
  descriptor: string;
  energyKwh: number;
  energySource: "usage-pattern" | "entered";
  totalTrackedKwh: number;
  schedule: UsageSchedule | null;
  monthlyUses: number;
  operatingWatts: number | null;
  assumptionSource: OperatingAssumptionSource | null;
  dutyCyclePercent: number | null;
  powerIsEstimated: boolean;
}): ActionPlan | null {
  const {
    appliance,
    descriptor,
    energyKwh,
    energySource,
    totalTrackedKwh,
    schedule,
    monthlyUses,
    operatingWatts,
    assumptionSource,
    dutyCyclePercent,
    powerIsEstimated,
  } = params;
  const roundedWatts = operatingWatts !== null ? Math.round(operatingWatts * 10) / 10 : null;
  const shareNote = formatShareNote(energyKwh, totalTrackedKwh);
  const powerLabel =
    roundedWatts === null
      ? ""
      : assumptionSource === "user-average-power"
        ? `${roundedWatts} W average operating power`
        : assumptionSource === "user-duty-cycle"
          ? `${roundedWatts} W avg (${dutyCyclePercent}% duty cycle${powerIsEstimated ? ", category-estimated rated power" : ""})`
          : assumptionSource === "default-duty-cycle"
            ? `${roundedWatts} W avg (estimated ${dutyCyclePercent}% duty cycle${powerIsEstimated ? ", category-estimated rated power" : ""})`
            : `${roundedWatts} W${powerIsEstimated ? " (category estimate)" : ""}`;
  const wattsNote = powerLabel ? ` at ${powerLabel}` : "";
  const reductionPercent = Math.round(EFFECTIVE_USAGE_REDUCTION_FRACTION * 100);
  const planningPercent = Math.round(PLANNING_REDUCTION_FRACTION * 100);
  const usesCycleEnergy =
    schedule?.mode === "cycle" &&
    schedule.energyPerCycleKwh !== null &&
    schedule.energyPerCycleKwh > 0;

  const isSpaceHeater = /\b(space heater|portable heater|electric heater|radiator)\b/i.test(
    descriptor,
  );
  const isCooling = /\b(air conditioner|window ac|portable ac|mini split|cooling|\bac\b)\b/i.test(
    descriptor,
  );
  const isHumidityOrAir = /\b(dehumidifier|humidifier|air purifier)\b/i.test(descriptor);
  const isCooking =
    /\b(oven|range|stove|air fryer|toaster oven|slow cooker|cooking|cooktop)\b/i.test(descriptor);
  const isEntertainment =
    /\b(television|\btv\b|gaming|console|desktop|computer|monitor|media)\b/i.test(descriptor);
  const isLightOrFan = /\b(light|lamp|fan|ceiling fan)\b/i.test(descriptor);
  const isHeavyUtility =
    /\b(pool|hot tub|spa|ev charger|electric vehicle|welder|compressor|pump)\b/i.test(descriptor);
  const isCycleAppliance =
    /\b(dishwasher|washing machine|clothes washer|washer|clothes dryer|tumble dryer|electric dryer|gas dryer|dryer)\b/i.test(
      descriptor,
    );

  // Cycle appliances with at least weekly saved use can target one fewer cycle
  // each week; this scales with the saved monthly energy instead of cutting
  // every cycle's runtime by the default percentage.
  if (
    energySource === "usage-pattern" &&
    schedule &&
    isCycleAppliance &&
    monthlyUses >= WEEKS_PER_MONTH - 1e-9
  ) {
    const cyclesSaved = WEEKS_PER_MONTH;
    const monthlyKwhSaved = Math.min(energyKwh, (energyKwh / monthlyUses) * cyclesSaved);
    if (!Number.isFinite(monthlyKwhSaved) || monthlyKwhSaved <= 0) return null;
    return {
      actionKey: "cycle-appliance-weekly-cycle-reduction",
      title: `Run ${appliance.name} one fewer cycle each week`,
      detail: `Reducing the saved cycle frequency by one cycle each week directly reduces estimated electricity use for ${appliance.name}.`,
      effort: "Medium",
      monthlyKwhSaved,
      assumption: `Estimate uses your saved pattern of ${monthlyUses.toFixed(1)} cycles per month and assumes one fewer cycle each week; not a measured or guaranteed saving.`,
      rationale: `${appliance.name} uses an estimated ${formatKwh(energyKwh)} kWh/mo${shareNote} across ${monthlyUses.toFixed(1)} cycles/mo${wattsNote}. Fewer cycles proportionally reduce estimated cycle energy.`,
      ...noTimeSavings(),
    };
  }

  // Runtime or cycle-duration schedules: derive a per-use time reduction from
  // the saved runtime and convert it to daily, weekly and monthly totals.
  if (
    energySource === "usage-pattern" &&
    !usesCycleEnergy &&
    schedule &&
    monthlyUses > 0 &&
    schedule.hoursPerUse !== null &&
    schedule.hoursPerUse > 0
  ) {
    const hoursPerUse = schedule.hoursPerUse;
    const savedPerUseHours = deriveTimeReductionHours(hoursPerUse);
    const timeSavings = calculateTimeSavings(schedule, savedPerUseHours);
    if (timeSavings && savedPerUseHours > 0) {
      const monthlyKwhSaved = Math.min(
        energyKwh,
        operatingWatts && operatingWatts > 0
          ? (operatingWatts * savedPerUseHours * monthlyUses) / 1000
          : energyKwh * (savedPerUseHours / hoursPerUse),
      );
      if (!Number.isFinite(monthlyKwhSaved) || monthlyKwhSaved <= 0) return null;

      const periodWord =
        schedule.frequency === "daily" ? "day" : schedule.frequency === "weekly" ? "week" : "month";
      const useNoun = schedule.mode === "cycle" ? "cycle" : "use";
      const usePlural = schedule.mode === "cycle" ? "cycles" : "uses";
      const cadenceLabel = `${formatCount(schedule.timesPerPeriod)} ${
        schedule.timesPerPeriod === 1 ? useNoun : usePlural
      } per ${periodWord}`;
      const runtimeDuration = formatDurationReadable(hoursPerUse);
      const savedDuration = formatDurationReadable(savedPerUseHours);
      const cumulativeDuration = formatDurationReadable(timeSavings.timeSavedPerPeriodHours);
      const monthlyTimeDuration = formatDurationReadable(timeSavings.monthlyTimeSavedHours);
      const savedLabel = `by ${savedDuration} per ${useNoun}`;
      const monthlyNote =
        timeSavings.timeSavedPeriod === "month" ? "" : ` (${monthlyTimeDuration}/mo)`;
      const cumulativeNote = `Across your saved ${cadenceLabel} schedule, that saves ${cumulativeDuration} per ${periodWord}${monthlyNote}.`;
      const baseRationale = `${appliance.name} uses an estimated ${formatKwh(energyKwh)} kWh/mo${shareNote} across ${monthlyUses.toFixed(1)} ${usePlural}/mo at ${runtimeDuration} each${wattsNote}.`;
      const energyCalculation =
        operatingWatts && operatingWatts > 0
          ? `${powerLabel || `${roundedWatts} W`} × ${savedDuration} saved per ${useNoun} × ${monthlyUses.toFixed(1)} ${usePlural}/mo`
          : `${formatKwh(energyKwh)} kWh/mo scaled by the ${reductionPercent}% runtime reduction`;
      const baseAssumption = `Estimate assumes each ${useNoun} is ${reductionPercent}% shorter: ${savedDuration} less than your saved ${runtimeDuration} per ${useNoun}, saving ${cumulativeDuration} per ${periodWord}${monthlyNote} across ${monthlyUses.toFixed(1)} ${usePlural}/mo. Energy saved uses ${energyCalculation}; not a measured or guaranteed saving.`;

      const timeFields = {
        timeSavedPerUseHours: timeSavings.timeSavedPerUseHours,
        dailyTimeSavedHours: timeSavings.dailyTimeSavedHours,
        weeklyTimeSavedHours: timeSavings.weeklyTimeSavedHours,
        monthlyTimeSavedHours: timeSavings.monthlyTimeSavedHours,
        timeSavedPeriod: timeSavings.timeSavedPeriod,
        timeSavedPerPeriodHours: timeSavings.timeSavedPerPeriodHours,
      };

      if (isSpaceHeater) {
        return {
          actionKey: "space-heater-shorten-session",
          title: `Cut ${appliance.name} ${savedLabel}`,
          detail: `Shut ${appliance.name} off ${savedDuration} earlier per ${useNoun} or use a timer during the warm-up stretch. ${cumulativeNote}`,
          effort: "Low",
          monthlyKwhSaved,
          assumption: baseAssumption,
          rationale: `${baseRationale} Resistance heating scales linearly with runtime, so trimming each session delivers proportional savings.`,
          ...timeFields,
        };
      }
      if (isCooling) {
        return {
          actionKey: "cooling-shorten-session",
          title: `Trim ${appliance.name} ${savedLabel}`,
          detail: `Stop ${appliance.name} ${savedDuration} earlier per ${useNoun} when the room cools or use a shutoff timer overnight. ${cumulativeNote}`,
          effort: "Low",
          monthlyKwhSaved,
          assumption: baseAssumption,
          rationale: `${baseRationale} Cooling run hours are directly proportional to estimated compressor draw.`,
          ...timeFields,
        };
      }
      if (isHumidityOrAir) {
        return {
          actionKey: "air-humidity-shorten-session",
          title: `Run ${appliance.name} ${savedLabel}`,
          detail: `Put ${appliance.name} on a scheduled block during peak need hours so each ${useNoun} ends ${savedDuration} sooner. ${cumulativeNote}`,
          effort: "Low",
          monthlyKwhSaved,
          assumption: baseAssumption,
          rationale: `${baseRationale} Long continuous run blocks make scheduling a low-effort lever.`,
          ...timeFields,
        };
      }
      if (isCooking) {
        return {
          actionKey: "cooking-batch-shorten",
          title: `Shorten ${appliance.name} ${savedLabel}`,
          detail: `Batch-cook multiple dishes in one session or shut off shortly before the end to finish with residual heat, trimming ${savedDuration} per ${useNoun}. ${cumulativeNote}`,
          effort: "Low",
          monthlyKwhSaved,
          assumption: baseAssumption,
          rationale: `${baseRationale} Fewer separate preheats directly reduce high-power heating time.`,
          ...timeFields,
        };
      }
      if (isEntertainment) {
        return {
          actionKey: "entertainment-shorten-idle",
          title: `Trim ${appliance.name} ${savedLabel}`,
          detail: `Enable auto-sleep or shut off ${appliance.name} when stepping away to shave ${savedDuration} per ${useNoun}. ${cumulativeNote}`,
          effort: "Low",
          monthlyKwhSaved,
          assumption: baseAssumption,
          rationale: `${baseRationale} Long active sessions often include unattended idle time that can be trimmed painlessly.`,
          ...timeFields,
        };
      }
      if (isLightOrFan) {
        return {
          actionKey: "light-fan-unoccupied-trim",
          title: `Cut ${appliance.name} ${savedLabel}`,
          detail: `Switch off ${appliance.name} during unoccupied stretches to reduce active runtime ${savedLabel}. ${cumulativeNote}`,
          effort: "Low",
          monthlyKwhSaved,
          assumption: baseAssumption,
          rationale: `${baseRationale} Turning it off when the room is empty requires no comfort sacrifice.`,
          ...timeFields,
        };
      }
      if (isHeavyUtility) {
        return {
          actionKey: "heavy-utility-tighten-schedule",
          title: `Tighten ${appliance.name} schedule ${savedLabel}`,
          detail: `Review the operating window for ${appliance.name} and trim ${savedDuration} of unneeded runtime per ${useNoun}. ${cumulativeNote}`,
          effort: "Medium",
          monthlyKwhSaved,
          assumption: baseAssumption,
          rationale: `${baseRationale} High-draw equipment gives outsized dollar savings from even modest schedule tightening.`,
          ...timeFields,
        };
      }
      return {
        actionKey: "pattern-shorten-session",
        title: `Trim ${appliance.name} ${savedLabel}`,
        detail: `End each ${appliance.name} ${useNoun} ${savedDuration} earlier by running it only for the active portion of your recorded routine. ${cumulativeNote}`,
        effort: "Low",
        monthlyKwhSaved,
        assumption: baseAssumption,
        rationale: baseRationale,
        ...timeFields,
      };
    }
  }

  // Cycle schedules with only kWh per cycle cannot claim a time reduction
  // because no cycle duration was saved. Reduce cycle count proportionally.
  if (
    energySource === "usage-pattern" &&
    usesCycleEnergy &&
    schedule &&
    monthlyUses > 0 &&
    schedule.energyPerCycleKwh !== null &&
    schedule.energyPerCycleKwh > 0
  ) {
    const monthlyCyclesSaved = monthlyUses * EFFECTIVE_USAGE_REDUCTION_FRACTION;
    const monthlyKwhSaved = Math.min(energyKwh, schedule.energyPerCycleKwh * monthlyCyclesSaved);
    if (!Number.isFinite(monthlyKwhSaved) || monthlyKwhSaved <= 0) return null;
    const periodWord =
      schedule.frequency === "daily" ? "day" : schedule.frequency === "weekly" ? "week" : "month";
    const countWord = schedule.timesPerPeriod === 1 ? "cycle" : "cycles";
    const baseRationale = `${appliance.name} uses an estimated ${formatKwh(energyKwh)} kWh/mo${shareNote} across ${monthlyUses.toFixed(1)} cycles/mo${wattsNote}.`;
    return {
      actionKey: "cycle-count-reduction",
      title: `Run ${appliance.name} ${reductionPercent}% fewer cycles per ${periodWord}`,
      detail: `Based on your saved ${formatCount(schedule.timesPerPeriod)} ${countWord} per ${periodWord} (${monthlyUses.toFixed(1)}/mo), a ${reductionPercent}% reduction means ${formatCount(monthlyCyclesSaved)} fewer cycles per month at ${schedule.energyPerCycleKwh} kWh per cycle. No cycle duration is saved, so time savings are not claimed.`,
      effort: "Low",
      monthlyKwhSaved,
      assumption: `Estimate assumes ${reductionPercent}% fewer cycles than your saved ${monthlyUses.toFixed(1)} cycles/mo at ${schedule.energyPerCycleKwh} kWh per cycle; no cycle duration is saved, so time savings are not estimated. Not a measured or guaranteed saving.`,
      rationale: `${baseRationale} Fewer cycles proportionally reduce estimated cycle energy.`,
      ...noTimeSavings(),
    };
  }

  // Entered monthly kWh only (no usage pattern): honest planning baseline
  const monthlyKwhSaved = energyKwh * PLANNING_REDUCTION_FRACTION;
  const baseRationale = `${appliance.name} is recorded at ${formatKwh(energyKwh)} kWh/mo${shareNote}, with no detailed run schedule yet—add a usage pattern to sharpen this estimate.`;
  const baseAssumption = `Planning estimate assumes a ${planningPercent}% reduction from the saved ${energyKwh.toFixed(2)} kWh monthly estimate; it is not a measured or guaranteed saving.`;
  const planningTimeFields = noTimeSavings();

  if (
    /\b(clothes dryer|tumble dryer|dryer)\b/i.test(descriptor) ||
    /\b(washing machine|clothes washer|washer)\b/i.test(descriptor) ||
    /\bdishwasher\b/i.test(descriptor)
  ) {
    return {
      actionKey: "entered-consolidate-loads",
      title: `Consolidate ${appliance.name} loads to cut ${planningPercent}%`,
      detail: `Combine partial loads into full runs so ${appliance.name} completes fewer monthly cycles—targeting a ${planningPercent}% drop from your saved estimate. No runtime reduction is claimed without a saved schedule.`,
      effort: "Low",
      monthlyKwhSaved,
      assumption: baseAssumption,
      rationale: baseRationale,
      ...planningTimeFields,
    };
  }
  if (isCooking) {
    return {
      actionKey: "entered-batch-cooking",
      title: `Batch-cook to trim ${appliance.name} use by ${planningPercent}%`,
      detail: `Group meals into fewer preheats or use residual heat near the end of cooking to bring ${appliance.name}'s monthly estimate down by ${planningPercent}%. No runtime reduction is claimed without a saved schedule.`,
      effort: "Low",
      monthlyKwhSaved,
      assumption: baseAssumption,
      rationale: baseRationale,
      ...planningTimeFields,
    };
  }
  if (isSpaceHeater || isCooling || isHumidityOrAir) {
    return {
      actionKey: "entered-zone-schedule",
      title: `Schedule ${appliance.name} to cut monthly use by ${planningPercent}%`,
      detail: `Run ${appliance.name} on occupied-hour blocks with a shutoff timer to avoid conditioning empty rooms and trim ${planningPercent}% from your saved estimate. No runtime reduction is claimed without a saved schedule.`,
      effort: "Low",
      monthlyKwhSaved,
      assumption: baseAssumption,
      rationale: baseRationale,
      ...planningTimeFields,
    };
  }

  return {
    actionKey: "entered-planning-reduction",
    title: `Reduce ${appliance.name} monthly use by ${planningPercent}%`,
    detail: `Shorten sessions or drop occasional runs to bring ${appliance.name}'s saved monthly estimate down by ${planningPercent}%. No runtime reduction is claimed without a saved schedule.`,
    effort: "Medium",
    monthlyKwhSaved,
    assumption: baseAssumption,
    rationale: baseRationale,
    ...planningTimeFields,
  };
}

/**
 * Creates prioritized, data-backed savings goals. Filters out essential always-on
 * appliances and negligible filler (<$0.25/mo and <1 kWh/mo), ranks high-dollar
 * and low-effort actions first, and limits output to fewer, higher-quality goals.
 * Catalog ratings and unverified model-recall energy are excluded unless an
 * explicit household usage pattern is available.
 */
export function createSavingsSuggestions(
  appliances: WorkspaceEntry[],
  electricityRate: number,
  options: SavingsSuggestionOptions = {},
): SavingsSuggestion[] {
  if (!Number.isFinite(electricityRate) || electricityRate <= 0) return [];

  const rateSource: RateSourceKind = options.rateSource ?? "default";
  const maxResults = options.maxResults ?? MAX_SAVINGS_SUGGESTIONS;
  const includeLowValue = options.includeLowValue ?? false;

  const seenApplianceIds = new Set<string>();
  const eligible = appliances.flatMap((appliance) => {
    if (appliance.kind !== "appliance") return [];
    if (seenApplianceIds.has(appliance.id)) return [];
    const energy = applianceMonthlyKwh(appliance);
    if (!energy || (energy.source !== "usage-pattern" && energy.source !== "entered")) return [];
    seenApplianceIds.add(appliance.id);
    return [{ appliance, energy }];
  });

  const totalTrackedKwh = eligible.reduce((sum, item) => sum + item.energy.kwh, 0);

  const suggestions = eligible.flatMap(({ appliance, energy }) => {
    const descriptor = `${appliance.fields["category"] ?? ""} ${appliance.name}`;
    if (
      /refrigerator|freezer|water heater|router|modem|thermostat|security|medical|aquarium/i.test(
        descriptor,
      )
    ) {
      return [];
    }

    const schedule = usageScheduleFromFields(appliance.fields);
    const monthlyUses = schedule ? usesPerMonth(schedule.frequency, schedule.timesPerPeriod) : 0;
    const powerAssumption = operatingAssumption(appliance);
    const comparison = compareApplianceUsage(appliance);
    const plan = buildActionPlan({
      appliance,
      descriptor,
      energyKwh: energy.kwh,
      energySource: energy.source === "usage-pattern" ? "usage-pattern" : "entered",
      totalTrackedKwh,
      schedule,
      monthlyUses,
      operatingWatts: powerAssumption?.averageWatts ?? null,
      assumptionSource: powerAssumption?.source ?? null,
      dutyCyclePercent: powerAssumption?.dutyCyclePercent ?? null,
      powerIsEstimated: applianceRatedPowerSource(appliance.fields) === "category-estimate",
    });

    if (!plan || !Number.isFinite(plan.monthlyKwhSaved) || plan.monthlyKwhSaved <= 0) return [];

    const monthlyCostSaved = roundCurrency(plan.monthlyKwhSaved * electricityRate);
    const annualCostSaved = roundCurrency(monthlyCostSaved * 12);

    if (
      !includeLowValue &&
      monthlyCostSaved < MIN_MEANINGFUL_MONTHLY_COST &&
      plan.monthlyKwhSaved < MIN_MEANINGFUL_MONTHLY_KWH
    ) {
      return [];
    }

    const usesCycleEnergy =
      schedule?.mode === "cycle" &&
      schedule.energyPerCycleKwh !== null &&
      schedule.energyPerCycleKwh > 0;
    const powerContext =
      powerAssumption && energy.source === "usage-pattern" && !usesCycleEnergy
        ? ` Operating power: ${powerAssumption.note}.`
        : "";
    const historyContext =
      comparison.previousKwh !== null && comparison.currentKwh !== null
        ? ` Saved history: previous estimate ${comparison.previousKwh.toFixed(2)} kWh/mo${
            comparison.deltaPercent === null
              ? ""
              : `; current is ${comparison.deltaPercent > 0 ? "+" : ""}${comparison.deltaPercent.toFixed(0)}%`
          }.`
        : "";
    const assumption = `${plan.assumption}${powerContext}${historyContext}`.slice(0, 500);

    const sharePercent = totalTrackedKwh > 0 ? (energy.kwh / totalTrackedKwh) * 100 : 0;
    const impact = classifyImpact(plan.monthlyKwhSaved, annualCostSaved, sharePercent);
    const confidence: SavingsSuggestion["confidence"] =
      energy.source === "usage-pattern" ? "Pattern-based" : "Entered estimate";
    const priorityScore = computePriorityScore(
      monthlyCostSaved,
      plan.monthlyKwhSaved,
      plan.effort,
      confidence,
    );

    const suggestion: SavingsSuggestion = {
      id: `${appliance.id}:estimated-reduction`,
      applianceId: appliance.id,
      applianceName: appliance.name,
      title: plan.title,
      detail: plan.detail,
      difficulty: effortToDifficulty(plan.effort),
      effort: plan.effort,
      impact,
      rationale: plan.rationale,
      monthlyKwhSaved: plan.monthlyKwhSaved,
      monthlyCostSaved,
      annualCostSaved,
      electricityRate,
      rateSource,
      confidence,
      priorityScore,
      actionKey: plan.actionKey,
      assumption,
      timeSavedPerUseHours: plan.timeSavedPerUseHours,
      dailyTimeSavedHours: plan.dailyTimeSavedHours,
      weeklyTimeSavedHours: plan.weeklyTimeSavedHours,
      monthlyTimeSavedHours: plan.monthlyTimeSavedHours,
      timeSavedPeriod: plan.timeSavedPeriod,
      timeSavedPerPeriodHours: plan.timeSavedPerPeriodHours,
    };

    return [suggestion];
  });

  suggestions.sort((a, b) => {
    if (b.priorityScore !== a.priorityScore) return b.priorityScore - a.priorityScore;
    if (b.monthlyCostSaved !== a.monthlyCostSaved) return b.monthlyCostSaved - a.monthlyCostSaved;
    return b.monthlyKwhSaved - a.monthlyKwhSaved;
  });

  return maxResults > 0 ? suggestions.slice(0, maxResults) : suggestions;
}

/** Formatted time-savings fields shared by saved and AI-assisted goals. */
export function timeSavingsGoalFields(suggestion: SavingsSuggestion): Record<string, string> {
  const fields: Record<string, string> = {};
  if (suggestion.timeSavedPerUseHours !== null && suggestion.timeSavedPerUseHours > 0) {
    const perUse = formatDurationReadable(suggestion.timeSavedPerUseHours);
    if (perUse) fields["timeSavedPerUse"] = perUse;
  }
  if (suggestion.dailyTimeSavedHours !== null && suggestion.dailyTimeSavedHours > 0) {
    const daily = formatDurationReadable(suggestion.dailyTimeSavedHours);
    if (daily) fields["timeSavedPerDay"] = daily;
  }
  if (suggestion.weeklyTimeSavedHours !== null && suggestion.weeklyTimeSavedHours > 0) {
    const weekly = formatDurationReadable(suggestion.weeklyTimeSavedHours);
    if (weekly) fields["timeSavedPerWeek"] = weekly;
  }
  if (suggestion.monthlyTimeSavedHours !== null && suggestion.monthlyTimeSavedHours > 0) {
    const monthly = formatDurationReadable(suggestion.monthlyTimeSavedHours);
    if (monthly) fields["timeSavedPerMonth"] = monthly;
  }
  if (suggestion.timeSavedPeriod) fields["timeSavedPeriod"] = suggestion.timeSavedPeriod;
  return fields;
}

/** Store the scenario estimates alongside the saved goal for transparent tracking. */
export function goalEntryFromSuggestion(
  suggestion: SavingsSuggestion,
  totalMonthlyKwh: number,
  id: string,
): WorkspaceEntry {
  const share = totalMonthlyKwh > 0 ? (suggestion.monthlyKwhSaved / totalMonthlyKwh) * 100 : 0;
  const rateLabel =
    suggestion.rateSource === "bill"
      ? `$${suggestion.electricityRate.toFixed(3)}/kWh from your latest bill`
      : suggestion.rateSource === "manual"
        ? `$${suggestion.electricityRate.toFixed(3)}/kWh from the rate you entered`
        : `$${suggestion.electricityRate.toFixed(3)}/kWh default planning assumption`;
  return {
    id,
    kind: "goal",
    name: suggestion.title,
    fields: {
      suggestionId: suggestion.id,
      applianceId: suggestion.applianceId,
      applianceName: suggestion.applianceName,
      monthlyKwh: String(Number(suggestion.monthlyKwhSaved.toPrecision(10))),
      monthlyCost: String(Number(suggestion.monthlyCostSaved.toPrecision(10))),
      annualCost: String(Number(suggestion.annualCostSaved.toPrecision(10))),
      difficulty: suggestion.difficulty,
      effort: suggestion.effort,
      impact: suggestion.impact,
      rationale: suggestion.rationale,
      rateSource: suggestion.rateSource,
      basis: sanitizeGoalText(`${suggestion.assumption} Cost estimate uses ${rateLabel}.`, 600),
      target: share > 0 ? share.toFixed(1) : "",
      status: "Active",
      notes: suggestion.detail,
      ...timeSavingsGoalFields(suggestion),
    },
  };
}
