import type { WorkspaceEntry } from "./workspace";
import { applianceMonthlyKwh, positiveNumber } from "./appliance-usage-estimate";

export const DEFAULT_COST_PER_KWH = 0.17;

export type SavingsDifficulty = "Easy" | "Moderate" | "Advanced";

export type GeneratedSavingsAdvice = {
  applianceId: string;
  title: string;
  detail: string;
  difficulty: SavingsDifficulty;
};

export type SavingsSuggestion = GeneratedSavingsAdvice & {
  id: string;
  applianceName: string;
};

export function costPerKwhFromRecords(records: WorkspaceEntry[]): {
  rate: number;
  source: string;
} {
  const latest = [...records].reverse().find((entry) => {
    if (entry.kind !== "usage") return false;
    return (
      positiveNumber(entry.fields["consumption"]) !== null &&
      positiveNumber(entry.fields["bill"]) !== null
    );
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

/** Only turns generated advice into suggestions for appliances with a monthly energy estimate. */
export function createSavingsSuggestions(
  appliances: WorkspaceEntry[],
  advice: GeneratedSavingsAdvice[],
): SavingsSuggestion[] {
  const eligible = new Map(
    appliances
      .filter((appliance) => appliance.kind === "appliance" && applianceMonthlyKwh(appliance))
      .map((appliance) => [appliance.id, appliance]),
  );
  return advice.flatMap((item) => {
    const appliance = eligible.get(item.applianceId);
    if (!appliance) return [];
    return [{ ...item, id: `${appliance.id}:ai`, applianceName: appliance.name }];
  });
}

/** Turns an AI suggestion into a goal without inventing a savings target. */
export function goalEntryFromSuggestion(
  suggestion: SavingsSuggestion,
  _totalMonthlyKwh: number,
  id: string,
): WorkspaceEntry {
  return {
    id,
    kind: "goal",
    name: suggestion.title,
    fields: {
      suggestionId: suggestion.id,
      applianceId: suggestion.applianceId,
      applianceName: suggestion.applianceName,
      monthlyKwh: "",
      monthlyCost: "",
      difficulty: suggestion.difficulty,
      basis: "No reliable action-specific savings estimate is available.",
      target: "",
      status: "Active",
      notes: `${suggestion.detail} (${suggestion.applianceName})`,
    },
  };
}
