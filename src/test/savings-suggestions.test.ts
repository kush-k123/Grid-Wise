import { describe, expect, it } from "vitest";
import {
  createSavingsSuggestions,
  costPerKwhFromRecords,
  DEFAULT_COST_PER_KWH,
  goalEntryFromSuggestion,
} from "@/data/savings-suggestions";
import type { WorkspaceEntry } from "@/data/workspace";

const appliance = (name: string, fields: Record<string, string>): WorkspaceEntry => ({
  id: name.toLowerCase().replace(/\s+/g, "-"),
  kind: "appliance",
  name,
  fields,
});

describe("estimated savings scenarios", () => {
  it("uses a real bill rate when one is available", () => {
    const records: WorkspaceEntry[] = [
      { id: "jan", kind: "usage", name: "January", fields: { consumption: "500", bill: "90" } },
      { id: "feb", kind: "usage", name: "February", fields: { consumption: "400", bill: "80" } },
    ];
    expect(costPerKwhFromRecords(records)).toEqual({
      rate: 0.2,
      source: "your latest bill (February)",
    });
  });

  it("keeps the default electricity rate when no bill can be read", () => {
    expect(costPerKwhFromRecords([])).toEqual({
      rate: DEFAULT_COST_PER_KWH,
      source: `the default $${DEFAULT_COST_PER_KWH.toFixed(2)}/kWh estimate`,
    });
  });

  it("creates quantified estimates only for appliances with a usable monthly estimate", () => {
    const appliances = [
      appliance("Countertop oven", { usage: "30", category: "Cooking" }),
      appliance("Spare appliance", { power: "150" }),
    ];
    const suggestions = createSavingsSuggestions(appliances, 0.2);

    expect(suggestions).toHaveLength(1);
    expect(suggestions[0]).toMatchObject({
      id: "countertop-oven:estimated-reduction",
      applianceName: "Countertop oven",
      monthlyKwhSaved: 3,
      monthlyCostSaved: 0.6,
      electricityRate: 0.2,
    });
    expect(suggestions[0]?.assumption).toContain("10% reduction");
  });

  it("uses saved cycle counts and usage to estimate a direct reduction", () => {
    const [suggestion] = createSavingsSuggestions(
      [
        appliance("Dishwasher", {
          category: "Dishwasher",
          power: "1200",
          usageFrequency: "monthly",
          usageTimesPerPeriod: "8",
          usageHoursPerUse: "0.5",
        }),
      ],
      0.2,
    );
    expect(suggestion?.monthlyKwhSaved).toBeCloseTo(2.6, 1);
    expect(suggestion?.title).toContain("one fewer cycle each week");
  });

  it("saves the scenario estimates and assumptions with a goal", () => {
    const [suggestion] = createSavingsSuggestions(
      [appliance("Countertop oven", { usage: "30", category: "Cooking" })],
      0.2,
    );
    if (!suggestion) throw new Error("Missing generated suggestion");
    const goal = goalEntryFromSuggestion(suggestion, 60, "goal-1");
    expect(goal.kind).toBe("goal");
    expect(goal.name).toBe(suggestion.title);
    expect(goal.fields).toMatchObject({
      suggestionId: suggestion.id,
      monthlyKwh: "3",
      monthlyCost: "0.6",
      target: "5.0",
      status: "Active",
    });
    expect(goal.fields["basis"]).toContain("10% reduction");
  });
});
