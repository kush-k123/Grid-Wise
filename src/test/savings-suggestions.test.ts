import { describe, expect, it } from "vitest";
import {
  buildSavingsSuggestions,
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

describe("Savings suggestions", () => {
  it("uses a real bill rate when one is available", () => {
    const records: WorkspaceEntry[] = [
      {
        id: "jan",
        kind: "usage",
        name: "January",
        fields: { consumption: "500", bill: "90" },
      },
      {
        id: "feb",
        kind: "usage",
        name: "February",
        fields: { consumption: "400", bill: "80" },
      },
    ];
    expect(costPerKwhFromRecords(records)).toEqual({
      rate: 0.2,
      source: "your latest bill (February)",
    });
  });

  it("falls back to the default rate when no bill can be read", () => {
    expect(costPerKwhFromRecords([])).toEqual({
      rate: DEFAULT_COST_PER_KWH,
      source: `the default $${DEFAULT_COST_PER_KWH.toFixed(2)}/kWh estimate`,
    });
  });

  it("turns an appliance's monthly estimate into an explainable suggestion", () => {
    const suggestions = buildSavingsSuggestions(
      [appliance("Refrigerator", { usage: "30", category: "Kitchen" })],
      0.17,
    );
    expect(suggestions).toHaveLength(1);
    expect(suggestions[0]).toMatchObject({
      title: "Dial in the refrigerator temperature",
      monthlyKwhSaved: 3,
      monthlyCostSaved: 0.51,
      applianceName: "Refrigerator",
      difficulty: "Easy",
    });
  });

  it("skips appliances without a monthly estimate", () => {
    expect(buildSavingsSuggestions([appliance("Refrigerator", { power: "150" })])).toEqual([]);
  });

  it("sorts the largest estimated savings first", () => {
    const suggestions = buildSavingsSuggestions(
      [
        appliance("Desk lamp", { usage: "10", category: "Lighting" }),
        appliance("Refrigerator", { usage: "30", category: "Kitchen" }),
      ],
      0.17,
    );
    expect(suggestions.map((suggestion) => suggestion.title)).toEqual([
      "Switch the remaining bulbs to LED",
      "Dial in the refrigerator temperature",
    ]);
  });

  it("saves a suggestion as a goal with a share of total estimated use", () => {
    const [suggestion] = buildSavingsSuggestions(
      [appliance("Refrigerator", { usage: "30", category: "Kitchen" })],
      0.17,
    );
    if (!suggestion) throw new Error("Missing suggestion");
    const goal = goalEntryFromSuggestion(suggestion, 60, "goal-1");
    expect(goal.kind).toBe("goal");
    expect(goal.name).toBe(suggestion.title);
    expect(goal.fields).toMatchObject({
      suggestionId: suggestion.id,
      monthlyKwh: "3.00",
      monthlyCost: "0.51",
      target: "5.0",
      status: "Active",
    });
  });
});
