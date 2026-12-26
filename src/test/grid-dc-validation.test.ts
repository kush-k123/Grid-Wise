import { describe, expect, it } from "vitest";
import { applyScenario, simulateScenario, solveFlow } from "@/data/grid-flow";
import type { WorkspaceEntry } from "@/data/workspace";

const asset = (id: string, type: string, fields: Record<string, string>): WorkspaceEntry => ({
  id,
  kind: "asset",
  name: id,
  fields: { type, ...fields },
});
const line = (id: string, from: string, to: string, lengthKm: number): WorkspaceEntry => ({
  id,
  kind: "connection",
  name: id,
  fields: { from, to, lengthKm: String(lengthKm), ratingMw: "10" },
});
const scenario = (type: string, intensity: string, duration = "1"): WorkspaceEntry => ({
  id: "scenario",
  kind: "scenario",
  name: type,
  fields: { type, intensity, duration },
});

describe("independent DC and energy reference calculations", () => {
  it("splits a 12 MW transfer across a 2 km direct line and a 6 km alternate path", () => {
    // Equal reactance per km gives 1/2 and 1/6 conductance weights, hence 9 and 3 MW.
    const result = solveFlow([
      asset("g", "Generation", { capacityMw: "12" }),
      asset("j", "Substation", {}),
      asset("d", "Industrial", { loadMw: "12" }),
      line("direct", "g", "d", 2),
      line("g-j", "g", "j", 3),
      line("j-d", "j", "d", 3),
    ]);
    const flow = (id: string) => result.branches.find((branch) => branch.id === id);
    expect(flow("direct")?.flowMw).toBeCloseTo(9, 9);
    expect(flow("g-j")?.flowMw).toBeCloseTo(3, 9);
    expect(flow("j-d")?.flowMw).toBeCloseTo(3, 9);
    expect(flow("direct")?.loadingPct).toBeCloseTo(90, 9);
    expect(result.balanceResidualMw).toBeCloseTo(0, 9);
    expect(result.converged).toBe(true);
  });

  it("integrates battery discharge over multiple steps with efficiency and an SOC floor", () => {
    // (6 - 2) MWh usable at 75% efficiency delivers 3 MWh in total.
    const grid = [
      asset("b", "Battery", {
        capacityMw: "2",
        energyCapacityMwh: "10",
        socPct: "60",
        minSocPct: "20",
        dischargeEfficiencyPct: "75",
        chargeEfficiencyPct: "80",
      }),
      asset("d", "Commercial", { loadMw: "4" }),
      line("feed", "b", "d", 1),
    ];
    const result = simulateScenario(grid, scenario("Demand surge", "0", "2"));
    expect(result.totals.batteryDischargeMwh).toBeCloseTo(3, 9);
    expect(result.totals.unservedMwh).toBeCloseTo(5, 9);
    expect(result.finalSocPct["b"]).toBeCloseTo(20, 9);
    expect(result.converged).toBe(true);
  });

  it("leaves the grid unchanged for zero intensity", () => {
    const grid = [asset("d", "Residential", { loadMw: "10" })];
    const applied = applyScenario(grid, scenario("Heat wave", "0"));
    expect(applied.entries).toEqual(grid);
    expect(applied.changed).toBe(false);
    expect(applied.intensityPct).toBe(0);
  });

  it("retains the remaining battery capacity and energy during a partial outage", () => {
    const battery = asset("b", "Battery", {
      capacityMw: "8",
      energyCapacityMwh: "16",
      maxChargeMw: "4",
      maxDischargeMw: "6",
      socPct: "50",
    });
    const applied = applyScenario([battery], scenario("Battery outage", "25"));
    expect(applied.entries[0]?.fields).toMatchObject({
      capacityMw: "6",
      energyCapacityMwh: "12",
      maxChargeMw: "3",
      maxDischargeMw: "4.5",
      socPct: "50",
    });
    expect(battery.fields["energyCapacityMwh"]).toBe("16");
  });
});
