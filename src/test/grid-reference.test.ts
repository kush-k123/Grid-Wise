import { describe, expect, it } from "vitest";
import { solveFlow } from "@/data/grid-flow";
import type { WorkspaceEntry } from "@/data/workspace";

const asset = (id: string, type: string, fields: Record<string, string> = {}): WorkspaceEntry => ({
  id,
  kind: "asset",
  name: id,
  fields: { type, ...fields },
});
const line = (id: string, from: string, to: string, lengthKm: number): WorkspaceEntry => ({
  id,
  kind: "connection",
  name: id,
  fields: { from, to, lengthKm: String(lengthKm), ratingMw: "100" },
});

describe("independent analytical DC reference cases", () => {
  it("matches the hand solution for parallel paths with 1:4 susceptance", () => {
    // Direct path X=1 and alternate path X=2+2=4 share 6 MW in proportion to 1/X.
    const result = solveFlow([
      asset("g", "Generation", { capacityMw: "20" }),
      asset("j", "Substation"),
      asset("l", "Residential", { loadMw: "6" }),
      line("direct", "g", "l", 1),
      line("upper", "g", "j", 2),
      line("lower", "j", "l", 2),
    ]);
    const flow = (id: string) => result.branches.find((branch) => branch.id === id)?.flowMw;
    expect(flow("direct")).toBeCloseTo(4.8, 9);
    expect(flow("upper")).toBeCloseTo(1.2, 9);
    expect(flow("lower")).toBeCloseTo(1.2, 9);
    expect(result.balanceResidualMw).toBeCloseTo(0, 12);
    expect(result.converged).toBe(true);
  });

  it("enforces battery power, usable energy, SOC floor and discharge efficiency", () => {
    // 10 MWh at 50% SOC with a 20% floor has 3 MWh stored; at 80% efficiency
    // it can deliver 2.4 MWh (2.4 MW for this one-hour snapshot).
    const result = solveFlow([
      asset("battery", "Battery", {
        capacityMw: "10",
        energyCapacityMwh: "10",
        socPct: "50",
        minSocPct: "20",
        dischargeEfficiencyPct: "80",
        chargeEfficiencyPct: "80",
        maxDischargeMw: "2",
      }),
      asset("load", "Residential", { loadMw: "6" }),
      line("feed", "battery", "load", 1),
    ]);
    expect(result.batteryDischargeMw).toBeCloseTo(2, 9);
    expect(result.batteries[0]?.finalEnergyMwh).toBeCloseTo(2.5, 9);
    expect(result.batteries[0]?.finalSocPct).toBeCloseTo(25, 9);
    expect(result.unservedLoadMw).toBeCloseTo(4, 9);
    expect(result.converged).toBe(true);
  });

  it("isolates disconnected islands and calculates each island's load shed", () => {
    const result = solveFlow([
      asset("g1", "Generation", { capacityMw: "3" }),
      asset("d1", "Commercial", { loadMw: "5" }),
      line("a", "g1", "d1", 1),
      asset("g2", "Generation", { capacityMw: "9" }),
      asset("d2", "Residential", { loadMw: "4" }),
      line("b", "g2", "d2", 1),
    ]);
    expect(result.servedLoadMw).toBeCloseTo(7, 9);
    expect(result.unservedLoadMw).toBeCloseTo(2, 9);
    expect(result.unservedLoadIds).toEqual(["d1"]);
    expect(result.branches.map((branch) => branch.flowMw)).toEqual([3, 4]);
    expect(result.converged).toBe(true);
  });
});
