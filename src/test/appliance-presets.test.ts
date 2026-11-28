import { describe, expect, it } from "vitest";
import {
  applianceCategories,
  getAppliancePreset,
  getAppliancePresets,
} from "@/data/appliance-presets";

describe("Appliance presets", () => {
  it("shows only kitchen devices after the kitchen category is selected", () => {
    const names = getAppliancePresets("Kitchen").map((preset) => preset.name);
    expect(names).toContain("Toaster");
    expect(names).not.toContain("Phone charger");
    expect(names).not.toContain("Space heater");
  });

  it("includes common electronics with typical wattages", () => {
    expect(getAppliancePreset("Electronics", "phone-charger")?.watts).toBe(10);
    expect(getAppliancePreset("Electronics", "clock")?.watts).toBe(3);
  });

  it("includes common heating and cooling devices", () => {
    expect(getAppliancePreset("Heating & cooling", "space-heater")?.watts).toBe(1500);
    expect(getAppliancePresets("Heating & cooling").map((preset) => preset.name)).toContain(
      "Ceiling fan",
    );
  });

  it("returns no device presets before a valid category is chosen", () => {
    expect(getAppliancePresets("")).toEqual([]);
    expect(getAppliancePresets("Unknown category")).toEqual([]);
  });

  it("keeps preset IDs unique and wattages positive within every category", () => {
    for (const category of applianceCategories) {
      const presets = getAppliancePresets(category);
      expect(new Set(presets.map((preset) => preset.id)).size).toBe(presets.length);
      for (const preset of presets) expect(preset.watts).toBeGreaterThan(0);
    }
  });
});
