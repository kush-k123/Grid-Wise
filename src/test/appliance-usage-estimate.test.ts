import { describe, expect, it } from "vitest";
import {
  applianceMonthlyKwh,
  applianceNeedsUsage,
  formatKwh,
  monthlyEnergyKwh,
  suggestedUsagePattern,
  usageFieldsFor,
  usesPerMonth,
} from "@/data/appliance-usage-estimate";
import type { WorkspaceEntry } from "@/data/workspace";

const appliance = (fields: Record<string, string>): WorkspaceEntry => ({
  id: "appliance",
  kind: "appliance",
  name: "Appliance",
  fields,
});

describe("Appliance monthly usage estimates", () => {
  it("converts daily, weekly and monthly patterns into uses per month", () => {
    expect(usesPerMonth("daily", 2)).toBeCloseTo(60.8333, 3);
    expect(usesPerMonth("weekly", 3)).toBeCloseTo(13, 3);
    expect(usesPerMonth("monthly", 4)).toBe(4);
    expect(usesPerMonth("daily", 0)).toBe(0);
  });

  it("estimates kWh from rated power, uses and hours", () => {
    expect(monthlyEnergyKwh(1000, "daily", 2, 0.5)).toBeCloseTo(30.4167, 3);
    expect(monthlyEnergyKwh(1500, "weekly", 3, 1)).toBeCloseTo(19.5, 3);
    expect(monthlyEnergyKwh(500, "monthly", 4, 2)).toBe(4);
  });

  it("rejects missing or non-positive inputs", () => {
    expect(monthlyEnergyKwh(0, "daily", 1, 1)).toBe(0);
    expect(monthlyEnergyKwh(1000, "daily", 1, 0)).toBe(0);
    expect(monthlyEnergyKwh(1000, "daily", -1, 1)).toBe(0);
    expect(monthlyEnergyKwh(Number.NaN, "daily", 1, 1)).toBe(0);
  });

  it("formats small and large kWh values for display", () => {
    expect(formatKwh(0)).toBe("0");
    expect(formatKwh(0.3)).toBe("0.30");
    expect(formatKwh(12.34)).toBe("12.3");
    expect(formatKwh(123.4)).toBe("123");
  });

  it("stores a usage pattern and its monthly kWh on the appliance", () => {
    const fields = usageFieldsFor(1000, {
      frequency: "daily",
      timesPerPeriod: 2,
      hoursPerUse: 0.5,
    });
    expect(fields["usage"]).toBe("30.42");
    expect(fields["usageFrequency"]).toBe("daily");
    expect(fields["usageBasis"]).toContain("not measured");
  });

  it("reads a stored monthly value and labels its source", () => {
    expect(applianceMonthlyKwh(appliance({ usage: "30" }))).toMatchObject({
      kwh: 30,
      source: "entered",
    });
    expect(
      applianceMonthlyKwh(
        appliance({ usage: "30", usageBasis: "Annual catalog or photo rating divided by 12" }),
      )?.source,
    ).toBe("catalog-estimate");
    expect(
      applianceMonthlyKwh(
        appliance({
          usage: "30",
          power: "1000",
          usageFrequency: "daily",
          usageTimesPerPeriod: "1",
          usageHoursPerUse: "1",
        }),
      )?.source,
    ).toBe("usage-pattern");
  });

  it("falls back to a stored pattern when the monthly value is missing", () => {
    const energy = applianceMonthlyKwh(
      appliance({
        power: "1000",
        usageFrequency: "daily",
        usageTimesPerPeriod: "1",
        usageHoursPerUse: "1",
      }),
    );
    expect(energy?.kwh).toBeCloseTo(30.4167, 3);
    expect(energy?.source).toBe("usage-pattern");
  });

  it("recalculates a saved usage pattern when the rated wattage changes", () => {
    const energy = applianceMonthlyKwh(
      appliance({
        power: "2000",
        usage: "30.42",
        usageFrequency: "daily",
        usageTimesPerPeriod: "1",
        usageHoursPerUse: "1",
      }),
    );
    expect(energy?.kwh).toBeCloseTo(60.8333, 3);
    expect(energy?.source).toBe("usage-pattern");
  });

  it("needs a usage pattern until the user has saved one", () => {
    expect(applianceNeedsUsage(appliance({ power: "1000" }))).toBe(true);
    expect(applianceNeedsUsage(appliance({ power: "1000", usage: "10" }))).toBe(false);
    expect(
      applianceNeedsUsage(
        appliance({ power: "1000", usage: "10", usageBasis: "Annual catalog or photo rating" }),
      ),
    ).toBe(true);
    expect(applianceNeedsUsage(appliance({}))).toBe(true);
  });

  it("suggests a full-day pattern for always-on appliances", () => {
    expect(suggestedUsagePattern({ ...appliance({}), name: "Refrigerator" })).toEqual({
      frequency: "daily",
      timesPerPeriod: 1,
      hoursPerUse: 24,
    });
    expect(suggestedUsagePattern({ ...appliance({}), name: "Desk lamp" })).toEqual({
      frequency: "daily",
      timesPerPeriod: 1,
      hoursPerUse: 1,
    });
  });
});
