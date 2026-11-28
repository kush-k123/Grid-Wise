import type { WorkspaceEntry } from "./workspace";
import { applianceMonthlyKwh, formatKwh, positiveNumber } from "./appliance-usage-estimate";

export const DEFAULT_COST_PER_KWH = 0.17;

export type SavingsDifficulty = "Easy" | "Moderate" | "Advanced";

export type SavingsSuggestion = {
  id: string;
  title: string;
  detail: string;
  difficulty: SavingsDifficulty;
  applianceId: string;
  applianceName: string;
  monthlyKwhSaved: number;
  monthlyCostSaved: number;
  basis: string;
};

type SuggestionRule = {
  key: string;
  matches: RegExp;
  fraction: number;
  title: string;
  detail: string;
  difficulty: SavingsDifficulty;
};

/**
 * Simple, explainable household rules. Each one reduces a share of an
 * appliance's estimated monthly kWh; none of them are measured savings.
 */
const rules: SuggestionRule[] = [
  {
    key: "dryer",
    matches: /dryer/i,
    fraction: 0.5,
    title: "Air-dry half your laundry",
    detail: "Hang or rack-dry half of each load instead of running the dryer for the whole cycle.",
    difficulty: "Easy",
  },
  {
    key: "washer",
    matches: /washing machine|clothes washer|\bwasher\b/i,
    fraction: 0.3,
    title: "Wash laundry in cold water",
    detail: "Most of a warm wash's energy heats the water, so a cold cycle cuts that use.",
    difficulty: "Easy",
  },
  {
    key: "dishwasher",
    matches: /dishwasher/i,
    fraction: 0.15,
    title: "Run full loads and skip heated drying",
    detail: "Wait for a full dishwasher and turn off the heated dry setting.",
    difficulty: "Easy",
  },
  {
    key: "refrigerator",
    matches: /refrigerator|fridge/i,
    fraction: 0.1,
    title: "Dial in the refrigerator temperature",
    detail: "Keep the fridge near 37°F (3°C), the freezer near 0°F (-18°C), and clean the coils.",
    difficulty: "Easy",
  },
  {
    key: "freezer",
    matches: /freezer/i,
    fraction: 0.1,
    title: "Keep the freezer full and frost-free",
    detail: "A full, defrosted freezer holds its temperature with less compressor run time.",
    difficulty: "Easy",
  },
  {
    key: "water-heater",
    matches: /water heater/i,
    fraction: 0.1,
    title: "Lower the water heater to 120°F",
    detail: "A lower tank temperature reduces standing heat loss and hot-water energy.",
    difficulty: "Moderate",
  },
  {
    key: "blanket",
    matches: /electric blanket|heated blanket/i,
    fraction: 0.5,
    title: "Preheat the bed, then switch off",
    detail: "Warm the bed before you get in and turn the blanket off for the night.",
    difficulty: "Easy",
  },
  {
    key: "fan",
    matches: /ceiling fan|portable fan|\bfan\b/i,
    fraction: 0.25,
    title: "Turn off fans in empty rooms",
    detail: "Fans cool people, not rooms, so switch them off when nobody is in the room.",
    difficulty: "Easy",
  },
  {
    key: "cooling",
    matches: /air conditioner|heat pump|\bac\b|window ac|portable ac/i,
    fraction: 0.08,
    title: "Nudge the cooling setpoint",
    detail: "Raise the thermostat about 2°F (1°C) while you are home and more when you are away.",
    difficulty: "Easy",
  },
  {
    key: "heating",
    matches: /\bheater\b|space heater|baseboard heater|electric furnace|\bfurnace\b/i,
    fraction: 0.12,
    title: "Heat only the rooms you use",
    detail: "Close doors and lower the heat in unused rooms instead of warming the whole home.",
    difficulty: "Moderate",
  },
  {
    key: "lighting",
    matches: /bulb|lamp|light|floodlight|string lights/i,
    fraction: 0.6,
    title: "Switch the remaining bulbs to LED",
    detail: "LEDs use a fraction of the power of incandescent or halogen bulbs for the same light.",
    difficulty: "Easy",
  },
  {
    key: "television",
    matches: /television|\btv\b/i,
    fraction: 0.2,
    title: "Turn on automatic brightness",
    detail: "Automatic brightness lowers television power use in darker rooms.",
    difficulty: "Easy",
  },
  {
    key: "electronics",
    matches: /console|computer|laptop|monitor|streaming|router|speaker|soundbar|printer|clock/i,
    fraction: 0.15,
    title: "Cut standby power on electronics",
    detail: "Group devices on a smart power strip and switch the strip off when they are idle.",
    difficulty: "Easy",
  },
  {
    key: "kitchen-small",
    matches:
      /kettle|coffee|espresso|toaster|microwave|air fryer|rice cooker|slow cooker|pressure cooker|blender|mixer|food processor/i,
    fraction: 0.15,
    title: "Use only the energy you need",
    detail: "Boil only the water you need and match pan size to the burner or cooking surface.",
    difficulty: "Easy",
  },
  {
    key: "cooking",
    matches: /\boven\b|\bcooktop\b|electric range|gas range/i,
    fraction: 0.1,
    title: "Cook with residual heat",
    detail:
      "Turn the oven or cooktop off a few minutes early and let residual heat finish cooking.",
    difficulty: "Easy",
  },
  {
    key: "moisture",
    matches: /dehumidifier|humidifier/i,
    fraction: 0.1,
    title: "Run moisture control only when needed",
    detail: "Use a target humidity setting and switch the unit off once the room reaches it.",
    difficulty: "Easy",
  },
  {
    key: "idle",
    matches: /./,
    fraction: 0.05,
    title: "Avoid idle and standby time",
    detail: "Switch this appliance off or unplug it when it is not in use.",
    difficulty: "Easy",
  },
];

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

export function buildSavingsSuggestions(
  appliances: WorkspaceEntry[],
  costPerKwh = DEFAULT_COST_PER_KWH,
): SavingsSuggestion[] {
  const rate = Number.isFinite(costPerKwh) && costPerKwh > 0 ? costPerKwh : DEFAULT_COST_PER_KWH;
  return appliances
    .filter((appliance) => appliance.kind === "appliance")
    .flatMap((appliance) => {
      const energy = applianceMonthlyKwh(appliance);
      if (!energy || energy.kwh <= 0) return [];
      const haystack = `${appliance.name} ${appliance.fields["category"] ?? ""} ${
        appliance.fields["presetId"] ?? ""
      }`;
      const rule = rules.find((candidate) => candidate.matches.test(haystack));
      if (!rule) return [];
      const monthlyKwhSaved = energy.kwh * rule.fraction;
      return [
        {
          id: `${appliance.id}:${rule.key}`,
          title: rule.title,
          detail: rule.detail,
          difficulty: rule.difficulty,
          applianceId: appliance.id,
          applianceName: appliance.name,
          monthlyKwhSaved,
          monthlyCostSaved: monthlyKwhSaved * rate,
          basis: `About ${Math.round(rule.fraction * 100)}% of this appliance's estimated ${formatKwh(
            energy.kwh,
          )} kWh/month`,
        },
      ];
    })
    .sort((a, b) => b.monthlyKwhSaved - a.monthlyKwhSaved);
}

/** Turns a suggestion into a goal entry the Goals page can render and track. */
export function goalEntryFromSuggestion(
  suggestion: SavingsSuggestion,
  totalMonthlyKwh: number,
  id: string,
): WorkspaceEntry {
  const target = totalMonthlyKwh > 0 ? (suggestion.monthlyKwhSaved / totalMonthlyKwh) * 100 : 0;
  return {
    id,
    kind: "goal",
    name: suggestion.title,
    fields: {
      suggestionId: suggestion.id,
      applianceId: suggestion.applianceId,
      applianceName: suggestion.applianceName,
      monthlyKwh: suggestion.monthlyKwhSaved.toFixed(2),
      monthlyCost: suggestion.monthlyCostSaved.toFixed(2),
      difficulty: suggestion.difficulty,
      basis: suggestion.basis,
      target: target > 0 ? target.toFixed(1) : "",
      status: "Active",
      notes: `${suggestion.detail} (${suggestion.applianceName})`,
    },
  };
}
