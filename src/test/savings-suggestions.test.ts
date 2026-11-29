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

describe("AI savings suggestions", () => {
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

  it("uses generated advice only for appliances with a valid monthly energy estimate", () => {
    const appliances = [
      appliance("Kitchen refrigerator", { usage: "30", category: "Refrigerator" }),
      appliance("Spare appliance", { power: "150" }),
    ];
    const suggestions = createSavingsSuggestions(appliances, [
      {
        applianceId: "kitchen-refrigerator",
        title: "Check the door seal",
        detail: "Inspect the refrigerator door seal so cool air stays inside.",
        difficulty: "Easy",
      },
      {
        applianceId: "spare-appliance",
        title: "Adjust its settings",
        detail: "Use an efficient setting on the appliance.",
        difficulty: "Easy",
      },
    ]);

    expect(suggestions).toHaveLength(1);
    expect(suggestions[0]).toMatchObject({
      id: "kitchen-refrigerator:ai",
      applianceName: "Kitchen refrigerator",
      title: "Check the door seal",
    });
    expect(suggestions[0]).not.toHaveProperty("monthlyKwhSaved");
    expect(suggestions[0]).not.toHaveProperty("monthlyCostSaved");
  });

  it("saves an AI suggestion as an unquantified goal", () => {
    const [suggestion] = createSavingsSuggestions(
      [appliance("Kitchen refrigerator", { usage: "30", category: "Refrigerator" })],
      [
        {
          applianceId: "kitchen-refrigerator",
          title: "Check the door seal",
          detail: "Inspect the refrigerator door seal so cool air stays inside.",
          difficulty: "Easy",
        },
      ],
    );
    if (!suggestion) throw new Error("Missing generated suggestion");
    const goal = goalEntryFromSuggestion(suggestion, 60, "goal-1");
    expect(goal.kind).toBe("goal");
    expect(goal.name).toBe(suggestion.title);
    expect(goal.fields).toMatchObject({
      suggestionId: suggestion.id,
      monthlyKwh: "",
      monthlyCost: "",
      target: "",
      status: "Active",
    });
  });
});
