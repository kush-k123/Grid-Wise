import type { WorkspaceEntry } from "./workspace";
import { operatingAssumption } from "./appliance-assumptions";
import { compareApplianceUsage } from "./appliance-usage-history";
import {
  applianceMonthlyKwh,
  usagePatternFromFields,
  usesPerMonth,
} from "./appliance-usage-estimate";

export const DEFAULT_COST_PER_KWH = 0.17;
export const PLANNING_REDUCTION_FRACTION = 0.1;
const WEEKS_PER_MONTH = 52 / 12;

export type SavingsSuggestion = {
  id: string;
  applianceId: string;
  applianceName: string;
  title: string;
  detail: string;
  difficulty: "Easy" | "Moderate";
  monthlyKwhSaved: number;
  monthlyCostSaved: number;
  electricityRate: number;
  assumption: string;
};

export function costPerKwhFromRecords(records: WorkspaceEntry[]): {
  rate: number;
  source: string;
} {
  const latest = [...records].reverse().find((entry) => {
    if (entry.kind !== "usage") return false;
    const consumption = Number(entry.fields["consumption"]);
    const bill = Number(entry.fields["bill"]);
    return Number.isFinite(consumption) && consumption > 0 && Number.isFinite(bill) && bill > 0;
  });
  if (latest) {
    const rate = Number(latest.fields["bill"]) / Number(latest.fields["consumption"]);
    if (Number.isFinite(rate) && rate > 0 && rate < 10) {
      return { rate, source: `your latest bill (${latest.name})` };
    }
  }
  return {
    rate: DEFAULT_COST_PER_KWH,
    source: `the default $${DEFAULT_COST_PER_KWH.toFixed(2)}/kWh estimate`,
  };
}

export function hasUsableSavingsEstimate(appliance: WorkspaceEntry): boolean {
  const energy = applianceMonthlyKwh(appliance);
  return energy !== null && (energy.source === "usage-pattern" || energy.source === "entered");
}

/**
 * Creates only deterministic savings scenarios. Recorded use patterns support
 * duration or cycle reductions; other usable monthly estimates use an explicit
 * 10% planning scenario. Catalog ratings and unverified model-recall energy are
 * excluded unless an explicit household usage pattern is available.
 */
export function createSavingsSuggestions(
  appliances: WorkspaceEntry[],
  electricityRate: number,
): SavingsSuggestion[] {
  if (!Number.isFinite(electricityRate) || electricityRate <= 0) return [];

  return appliances.flatMap((appliance) => {
    if (appliance.kind !== "appliance") return [];
    const energy = applianceMonthlyKwh(appliance);
    if (!energy || (energy.source !== "usage-pattern" && energy.source !== "entered")) return [];

    if (
      /refrigerator|freezer|water heater|router|modem|thermostat|security|medical|aquarium/i.test(
        `${appliance.fields["category"] ?? ""} ${appliance.name}`,
      )
    ) {
      return [];
    }

    const pattern = usagePatternFromFields(appliance.fields);
    const monthlyUses = pattern ? usesPerMonth(pattern.frequency, pattern.timesPerPeriod) : 0;
    const isCycleAppliance = /dishwasher|washing machine|clothes washer|washer|dryer/i.test(
      `${appliance.fields["category"] ?? ""} ${appliance.name}`,
    );
    const powerAssumption = operatingAssumption(appliance);
    const comparison = compareApplianceUsage(appliance);
    const powerContext =
      powerAssumption && energy.source === "usage-pattern"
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

    let monthlyKwhSaved: number;
    let title: string;
    let detail: string;
    let assumption: string;
    let difficulty: SavingsSuggestion["difficulty"] = "Easy";

    if (pattern && monthlyUses >= WEEKS_PER_MONTH && isCycleAppliance) {
      const cyclesSaved = WEEKS_PER_MONTH;
      monthlyKwhSaved = Math.min(energy.kwh, (energy.kwh / monthlyUses) * cyclesSaved);
      const cadence = "one fewer cycle each week";
      title = `Run ${appliance.name} ${cadence}`;
      detail = `Reducing the saved cycle frequency directly reduces electricity use for this appliance.`;
      assumption = `Estimate uses your saved pattern of ${monthlyUses.toFixed(1)} cycles per month and assumes ${cadence}.`;
      difficulty = "Moderate";
    } else if (pattern && monthlyUses > 0) {
      monthlyKwhSaved = energy.kwh * 0.25;
      title = `Reduce ${appliance.name} run time by 25%`;
      detail = `Shortening each recorded use directly reduces the appliance's estimated electricity use.`;
      assumption = `Estimate assumes each use is 25% shorter than the saved ${pattern.hoursPerUse} hour duration.`;
    } else {
      monthlyKwhSaved = energy.kwh * PLANNING_REDUCTION_FRACTION;
      title = `Reduce ${appliance.name} monthly use by 10%`;
      detail = `Use the appliance less often or for less time to bring its estimated monthly electricity use down by 10%.`;
      assumption = `Planning estimate assumes a 10% reduction from the saved ${energy.kwh.toFixed(2)} kWh monthly estimate; it is not a measured or guaranteed saving.`;
    }

    if (!Number.isFinite(monthlyKwhSaved) || monthlyKwhSaved <= 0) return [];
    assumption = `${assumption}${powerContext}${historyContext}`.slice(0, 500);
    const monthlyCostSaved = monthlyKwhSaved * electricityRate;

    return [
      {
        id: `${appliance.id}:estimated-reduction`,
        applianceId: appliance.id,
        applianceName: appliance.name,
        title,
        detail,
        difficulty,
        monthlyKwhSaved,
        monthlyCostSaved,
        electricityRate,
        assumption,
      },
    ];
  });
}

/** Store the scenario estimates alongside the saved goal for transparent tracking. */
export function goalEntryFromSuggestion(
  suggestion: SavingsSuggestion,
  totalMonthlyKwh: number,
  id: string,
): WorkspaceEntry {
  const share = totalMonthlyKwh > 0 ? (suggestion.monthlyKwhSaved / totalMonthlyKwh) * 100 : 0;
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
      difficulty: suggestion.difficulty,
      basis: `${suggestion.assumption} Cost estimate uses $${suggestion.electricityRate.toFixed(3)}/kWh.`,
      target: share > 0 ? share.toFixed(1) : "",
      status: "Active",
      notes: suggestion.detail,
    },
  };
}
