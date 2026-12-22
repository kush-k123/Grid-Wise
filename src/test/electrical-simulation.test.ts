import { describe, expect, it } from "vitest";
import { analyzeGrid } from "@/data/grid-balance";
import { applyScenario, runN1, simulateScenario, solveFlow } from "@/data/grid-flow";
import { validateGridEntries } from "@/data/grid-validation";
import { parseEngineerEntries } from "@/data/workspace-storage";
import type { WorkspaceEntry } from "@/data/workspace";

const asset = (id: string, type: string, fields: Record<string, string> = {}): WorkspaceEntry => ({
  id,
  kind: "asset",
  name: id,
  fields: { type, ...fields },
});
const conn = (
  id: string,
  from: string,
  to: string,
  fields: Record<string, string> = {},
): WorkspaceEntry => ({
  id,
  kind: "connection",
  name: id,
  fields: { from, to, ...fields },
});
const scenario = (
  type: string,
  fields: Record<string, string> = {},
  id = "scenario",
): WorkspaceEntry => ({
  id,
  kind: "scenario",
  name: `Scenario ${type}`,
  fields: { type, ...fields },
});
const codes = (entries: WorkspaceEntry[]) =>
  validateGridEntries(entries).map((issue) => issue.code);

describe("generation, storage and demand accounting", () => {
  it("separates installed, available and dispatched generation and never counts storage as generation", () => {
    const grid = [
      asset("gas", "Generation", { capacityMw: "100", availabilityPct: "60" }),
      asset("solar", "Solar", { capacityMw: "40", availabilityPct: "25" }),
      asset("battery", "Battery", {
        capacityMw: "20",
        energyCapacityMwh: "80",
        socPct: "50",
        minSocPct: "0",
        chargeEfficiencyPct: "100",
        dischargeEfficiencyPct: "100",
      }),
      asset("load", "Residential", { loadMw: "50" }),
      conn("gas-load", "gas", "load", { ratingMw: "100" }),
      conn("solar-load", "solar", "load", { ratingMw: "50" }),
      conn("battery-load", "battery", "load", { ratingMw: "50" }),
    ];
    const balance = analyzeGrid(grid);
    const flow = solveFlow(grid);
    expect(balance.installedGenerationMw).toBeCloseTo(140, 6);
    expect(balance.generationMw).toBeCloseTo(140, 6);
    expect(balance.availableGenerationMw).toBeCloseTo(70, 6);
    expect(balance.solarMw).toBeCloseTo(40, 6);
    expect(balance.solarAvailableMw).toBeCloseTo(10, 6);
    expect(balance.batteryPowerMw).toBeCloseTo(20, 6);
    expect(balance.batteryEnergyMwh).toBeCloseTo(80, 6);
    expect(balance.batteryDischargeMw).toBeCloseTo(0, 6);
    expect(balance.dispatchedGenerationMw).toBeCloseTo(50, 6);
    expect(balance.servedLoadMw).toBeCloseTo(50, 6);
    expect(balance.unservedLoadMw).toBeCloseTo(0, 6);
    expect(balance.issues).toEqual([]);
    expect(flow.installedGenerationMw).toBeCloseTo(140, 6);
    expect(flow.availableGenerationMw).toBeCloseTo(70, 6);
    expect(flow.solarDispatchedMw).toBeCloseTo(10, 6);
    expect(flow.dispatchMw["gas"]).toBeCloseTo(40, 6);
    expect(flow.dispatchMw["solar"]).toBeCloseTo(10, 6);
    expect(flow.dispatchMw["battery"]).toBeUndefined();
    expect(flow.batteryPowerMw).toBeCloseTo(20, 6);
    expect(flow.batteryEnergyCapacityMwh).toBeCloseTo(80, 6);
  });

  it("models solar availability independently and tracks renewable curtailment", () => {
    const grid = [
      asset("solar", "Solar", { capacityMw: "100", availabilityPct: "20" }),
      asset("battery", "Battery", {
        capacityMw: "10",
        energyCapacityMwh: "100",
        socPct: "0",
        minSocPct: "0",
        chargeEfficiencyPct: "100",
        dischargeEfficiencyPct: "100",
      }),
      asset("load", "Residential", { loadMw: "5" }),
      conn("solar-bus", "solar", "load"),
      conn("battery-bus", "battery", "load"),
    ];
    const flow = solveFlow(grid);
    expect(flow.solarInstalledMw).toBeCloseTo(100, 6);
    expect(flow.solarAvailableMw).toBeCloseTo(20, 6);
    expect(flow.solarDispatchedMw).toBeCloseTo(15, 6);
    expect(flow.renewableCurtailmentMw).toBeCloseTo(5, 6);
    expect(flow.servedLoadMw).toBeCloseTo(5, 6);
    expect(flow.batteryChargeMw).toBeCloseTo(10, 6);
    expect(flow.batteryDischargeMw).toBeCloseTo(0, 6);
    expect(flow.batteries[0]?.finalSocPct).toBeCloseTo(10, 6);
    expect(flow.balanceResidualMw).toBeCloseTo(0, 6);
  });

  it("breaks demand down by residential, commercial, industrial and other loads", () => {
    const grid = [
      asset("gen", "Generation", { capacityMw: "12" }),
      asset("res", "Residential", { loadMw: "10" }),
      asset("com", "Commercial", { loadMw: "5" }),
      asset("ind", "Industrial", { loadMw: "3" }),
      asset("oth", "Other", { loadMw: "2" }),
      conn("a", "gen", "res", { ratingMw: "30" }),
      conn("b", "gen", "com", { ratingMw: "30" }),
      conn("c", "gen", "ind", { ratingMw: "30" }),
      conn("d", "gen", "oth", { ratingMw: "30" }),
    ];
    const flow = solveFlow(grid);
    expect(flow.totalLoadMw).toBeCloseTo(20, 6);
    expect(flow.servedLoadMw).toBeCloseTo(12, 6);
    expect(flow.unservedLoadMw).toBeCloseTo(8, 6);
    expect(flow.loadByType).toEqual({
      residentialMw: 10,
      commercialMw: 5,
      industrialMw: 3,
      otherMw: 2,
      totalMw: 20,
    });
    expect(flow.unservedLoadIds).toEqual(["res", "com", "ind", "oth"]);
    expect(flow.branches.find((b) => b.id === "a")?.flowMw).toBeCloseTo(6, 6);
    expect(flow.branches.find((b) => b.id === "b")?.flowMw).toBeCloseTo(3, 6);
  });
});

describe("battery power, energy and SOC constraints", () => {
  it("limits discharge by available energy over the solver step", () => {
    const flow = solveFlow([
      asset("battery", "Battery", {
        capacityMw: "10",
        energyCapacityMwh: "20",
        socPct: "50",
        minSocPct: "0",
        chargeEfficiencyPct: "100",
        dischargeEfficiencyPct: "100",
      }),
      asset("load", "Residential", { loadMw: "15" }),
      conn("line", "battery", "load"),
    ]);
    expect(flow.batteryDischargeMw).toBeCloseTo(10, 6);
    expect(flow.servedLoadMw).toBeCloseTo(10, 6);
    expect(flow.unservedLoadMw).toBeCloseTo(5, 6);
    expect(flow.batteries[0]?.finalEnergyMwh).toBeCloseTo(0, 6);
    expect(flow.batteries[0]?.finalSocPct).toBeCloseTo(0, 6);
  });

  it("limits discharge by power capacity and applies discharge efficiency", () => {
    const powerLimited = solveFlow([
      asset("battery", "Battery", {
        capacityMw: "10",
        energyCapacityMwh: "100",
        socPct: "100",
        minSocPct: "0",
        chargeEfficiencyPct: "100",
        dischargeEfficiencyPct: "100",
      }),
      asset("load", "Residential", { loadMw: "15" }),
      conn("line", "battery", "load"),
    ]);
    expect(powerLimited.servedLoadMw).toBeCloseTo(10, 6);
    expect(powerLimited.unservedLoadMw).toBeCloseTo(5, 6);
    expect(powerLimited.batteries[0]?.finalEnergyMwh).toBeCloseTo(90, 6);

    const efficiencyLimited = solveFlow([
      asset("battery", "Battery", {
        capacityMw: "10",
        energyCapacityMwh: "10",
        socPct: "100",
        minSocPct: "0",
        chargeEfficiencyPct: "100",
        dischargeEfficiencyPct: "80",
      }),
      asset("load", "Residential", { loadMw: "10" }),
      conn("line", "battery", "load"),
    ]);
    expect(efficiencyLimited.servedLoadMw).toBeCloseTo(8, 6);
    expect(efficiencyLimited.unservedLoadMw).toBeCloseTo(2, 6);
    expect(efficiencyLimited.batteries[0]?.finalEnergyMwh).toBeCloseTo(0, 6);
  });

  it("never charges and discharges the same battery at the same time", () => {
    const flow = solveFlow([
      asset("solar", "Solar", { capacityMw: "30", availabilityPct: "100" }),
      asset("battery-a", "Battery", {
        capacityMw: "10",
        energyCapacityMwh: "100",
        socPct: "0",
        minSocPct: "0",
        chargeEfficiencyPct: "100",
        dischargeEfficiencyPct: "100",
      }),
      asset("load-a", "Residential", { loadMw: "5" }),
      conn("sa-la", "solar", "load-a"),
      conn("ba-la", "battery-a", "load-a"),
      asset("battery-b", "Battery", {
        capacityMw: "10",
        energyCapacityMwh: "100",
        socPct: "100",
        minSocPct: "0",
        chargeEfficiencyPct: "100",
        dischargeEfficiencyPct: "100",
      }),
      asset("load-b", "Residential", { loadMw: "12" }),
      conn("bb-lb", "battery-b", "load-b"),
    ]);
    expect(flow.batteryChargeMw).toBeCloseTo(10, 6);
    expect(flow.batteryDischargeMw).toBeCloseTo(10, 6);
    for (const battery of flow.batteries) {
      expect(battery.chargeMw === 0 || battery.dischargeMw === 0).toBe(true);
    }
    expect(flow.renewableCurtailmentMw).toBeCloseTo(15, 6);
    expect(flow.servedLoadMw).toBeCloseTo(15, 6);
    expect(flow.unservedLoadMw).toBeCloseTo(2, 6);
  });

  it("evolves SOC over time and exhausts usable energy", () => {
    const grid = [
      asset("battery", "Battery", {
        capacityMw: "10",
        energyCapacityMwh: "20",
        socPct: "50",
        minSocPct: "0",
        chargeEfficiencyPct: "100",
        dischargeEfficiencyPct: "100",
      }),
      asset("load", "Residential", { loadMw: "5" }),
      conn("line", "battery", "load"),
    ];
    const simulation = simulateScenario(grid, null, { durationHours: 3, timeStepHours: 1 });
    expect(simulation.steps).toHaveLength(3);
    expect(simulation.steps.map((step) => step.flow.servedLoadMw)).toEqual([5, 5, 0]);
    expect(simulation.steps.map((step) => step.flow.unservedLoadMw)).toEqual([0, 0, 5]);
    expect(simulation.steps[0]?.batterySocPct["battery"]).toBeCloseTo(25, 6);
    expect(simulation.steps[1]?.batterySocPct["battery"]).toBeCloseTo(0, 6);
    expect(simulation.totals.servedMwh).toBeCloseTo(10, 6);
    expect(simulation.totals.unservedMwh).toBeCloseTo(5, 6);
    expect(simulation.minSocPct["battery"]).toBeCloseTo(0, 6);
    expect(simulation.finalSocPct["battery"]).toBeCloseTo(0, 6);
    expect(simulation.maxUnservedMw).toBeCloseTo(5, 6);
  });

  it("applies charging efficiency to stored energy", () => {
    const flow = solveFlow([
      asset("solar", "Solar", { capacityMw: "20", availabilityPct: "100" }),
      asset("battery", "Battery", {
        capacityMw: "10",
        energyCapacityMwh: "100",
        socPct: "0",
        minSocPct: "0",
        chargeEfficiencyPct: "50",
        dischargeEfficiencyPct: "50",
      }),
      asset("load", "Residential", { loadMw: "5" }),
      conn("a", "solar", "load"),
      conn("b", "battery", "load"),
    ]);
    expect(flow.batteryChargeMw).toBeCloseTo(10, 6);
    expect(flow.batteries[0]?.finalEnergyMwh).toBeCloseTo(5, 6);
    expect(flow.batteries[0]?.finalSocPct).toBeCloseTo(5, 6);
    expect(flow.balanceResidualMw).toBeCloseTo(0, 6);
  });
});

describe("power conservation, islands and overloads", () => {
  it("conserves power with generation, discharging, charging and served demand", () => {
    const grid = [
      asset("solar", "Solar", { capacityMw: "30", availabilityPct: "100" }),
      asset("battery-a", "Battery", {
        capacityMw: "10",
        energyCapacityMwh: "100",
        socPct: "0",
        minSocPct: "0",
        chargeEfficiencyPct: "100",
        dischargeEfficiencyPct: "100",
      }),
      asset("load-a", "Residential", { loadMw: "5" }),
      conn("sa-la", "solar", "load-a"),
      conn("ba-la", "battery-a", "load-a"),
      asset("battery-b", "Battery", {
        capacityMw: "10",
        energyCapacityMwh: "100",
        socPct: "100",
        minSocPct: "0",
        chargeEfficiencyPct: "100",
        dischargeEfficiencyPct: "100",
      }),
      asset("load-b", "Residential", { loadMw: "12" }),
      conn("bb-lb", "battery-b", "load-b"),
    ];
    const flow = solveFlow(grid);
    expect(flow.lossesMw).toBe(0);
    expect(flow.converged).toBe(true);
    expect(flow.numericalIssues).toEqual([]);
    expect(flow.balanceResidualMw).toBeCloseTo(0, 6);
    expect(flow.dispatchedGenerationMw + flow.batteryDischargeMw).toBeCloseTo(
      flow.servedLoadMw + flow.batteryChargeMw + flow.lossesMw,
      6,
    );
    expect(Math.abs(flow.balanceResidualMw)).toBeLessThanOrEqual(flow.toleranceMw);
  });

  it("solves separate network islands independently", () => {
    const grid = [
      asset("gen", "Generation", { capacityMw: "20" }),
      asset("load1", "Residential", { loadMw: "10" }),
      conn("line1", "gen", "load1", { ratingMw: "30" }),
      asset("load2", "Commercial", { loadMw: "15" }),
    ];
    const flow = solveFlow(grid);
    expect(flow.servedLoadMw).toBeCloseTo(10, 6);
    expect(flow.unservedLoadMw).toBeCloseTo(15, 6);
    expect(flow.unservedLoadIds).toEqual(["load2"]);
    expect(flow.branches).toHaveLength(1);
    expect(flow.branches[0]?.flowMw).toBeCloseTo(10, 6);
    expect(flow.converged).toBe(true);
  });

  it("detects line overloads from branch loading", () => {
    const flow = solveFlow([
      asset("gen", "Generation", { capacityMw: "10" }),
      asset("load", "Residential", { loadMw: "9" }),
      conn("line", "gen", "load", { ratingMw: "8" }),
    ]);
    const line = flow.branches[0];
    expect(line?.flowMw).toBeCloseTo(9, 6);
    expect(line?.loadingPct).toBeCloseTo(112.5, 6);
    expect(line?.status).toBe("overload");
    expect(flow.overloadCount).toBe(1);
  });

  it("sheds load proportionally and reports unserved loads", () => {
    const flow = solveFlow([
      asset("gen", "Generation", { capacityMw: "5" }),
      asset("load", "Residential", { loadMw: "8" }),
      conn("line", "gen", "load", { ratingMw: "10" }),
    ]);
    expect(flow.servedLoadMw).toBeCloseTo(5, 6);
    expect(flow.unservedLoadMw).toBeCloseTo(3, 6);
    expect(flow.unservedLoadIds).toEqual(["load"]);
    expect(flow.branches[0]?.flowMw).toBeCloseTo(5, 6);
    expect(flow.converged).toBe(true);
  });
});

describe("N-1 reliability", () => {
  it("evaluates generator outages independently", () => {
    const grid = [
      asset("g1", "Generation", { capacityMw: "10" }),
      asset("g2", "Generation", { capacityMw: "10" }),
      asset("load", "Residential", { loadMw: "15" }),
      conn("l1", "g1", "load", { ratingMw: "20" }),
      conn("l2", "g2", "load", { ratingMw: "20" }),
    ];
    const report = runN1(grid);
    const generators = report.items.filter((item) => item.kind === "generator");
    expect(generators).toHaveLength(2);
    for (const outage of generators) {
      expect(outage.secure).toBe(false);
      expect(outage.extraUnservedMw).toBeCloseTo(5, 6);
    }
  });

  it("evaluates line outages and reports new overloads", () => {
    const grid = [
      asset("g", "Generation", { capacityMw: "20" }),
      asset("m", "Substation"),
      asset("h", "Residential", { loadMw: "6" }),
      conn("direct", "g", "h", { ratingMw: "10" }),
      conn("g-m", "g", "m", { ratingMw: "4" }),
      conn("m-h", "m", "h", { ratingMw: "4" }),
    ];
    const direct = runN1(grid).items.find((item) => item.label.includes("direct"));
    expect(direct?.kind).toBe("line");
    expect(direct?.secure).toBe(false);
    expect(direct?.newOverloads).toEqual(["g-m", "m-h"]);
  });

  it("evaluates battery outages separately from conventional generator outages", () => {
    const grid = [
      asset("gen", "Generation", { capacityMw: "5" }),
      asset("battery", "Battery", {
        capacityMw: "10",
        energyCapacityMwh: "100",
        socPct: "100",
        minSocPct: "0",
        chargeEfficiencyPct: "100",
        dischargeEfficiencyPct: "100",
      }),
      asset("load", "Residential", { loadMw: "12" }),
      conn("gen-line", "gen", "load", { ratingMw: "20" }),
      conn("battery-line", "battery", "load", { ratingMw: "20" }),
    ];
    const report = runN1(grid);
    const generatorItems = report.items.filter((item) => item.kind === "generator");
    const batteryItems = report.items.filter((item) => item.kind === "battery");
    expect(generatorItems).toHaveLength(1);
    expect(batteryItems).toHaveLength(1);
    expect(batteryItems[0]?.extraUnservedMw).toBeCloseTo(7, 6);
    expect(generatorItems[0]?.extraUnservedMw).toBeCloseTo(2, 6);
    expect(batteryItems[0]?.label).toContain("battery");
  });

  it("treats a transformer outage as loss of the transformer node and incident connections", () => {
    const grid = [
      asset("gen", "Generation", { capacityMw: "10" }),
      asset("xfmr", "Transformer"),
      asset("load", "Residential", { loadMw: "8" }),
      conn("g-x", "gen", "xfmr", { ratingMw: "20" }),
      conn("x-l", "xfmr", "load", { ratingMw: "20" }),
    ];
    const report = runN1(grid);
    const transformer = report.items.find((item) => item.kind === "transformer");
    expect(transformer?.label).toContain("transformer");
    expect(transformer?.extraUnservedMw).toBeCloseTo(8, 6);
    expect(transformer?.secure).toBe(false);
    expect(report.items.some((item) => item.kind === "battery")).toBe(false);
  });

  it("starts every contingency from the original baseline without mutating inputs", () => {
    const grid = [
      asset("gen", "Generation", { capacityMw: "10" }),
      asset("battery", "Battery", {
        capacityMw: "5",
        energyCapacityMwh: "20",
        socPct: "100",
        minSocPct: "0",
      }),
      asset("load", "Residential", { loadMw: "10" }),
      conn("gen-line", "gen", "load", { ratingMw: "10" }),
      conn("battery-line", "battery", "load", { ratingMw: "10" }),
    ];
    const snapshot = JSON.stringify(grid);
    const first = runN1(grid);
    const second = runN1(grid);
    expect(JSON.stringify(grid)).toBe(snapshot);
    expect(first.items.map((item) => [item.kind, item.extraUnservedMw])).toEqual(
      second.items.map((item) => [item.kind, item.extraUnservedMw]),
    );
    const batteryOutage = first.items.find((item) => item.kind === "battery");
    expect(batteryOutage?.extraUnservedMw).toBeCloseTo(0, 6);
  });
});

describe("scenarios and time-step simulation", () => {
  const grid = [
    asset("gen", "Generation", { capacityMw: "10" }),
    asset("battery", "Battery", {
      capacityMw: "10",
      energyCapacityMwh: "10",
      socPct: "100",
      minSocPct: "0",
      chargeEfficiencyPct: "100",
      dischargeEfficiencyPct: "100",
    }),
    asset("load", "Residential", { loadMw: "10" }),
    conn("gen-load", "gen", "load", { ratingMw: "20" }),
    conn("battery-load", "battery", "load", { ratingMw: "20" }),
  ];

  it("does not compound scenario edits and keeps original entries unchanged", () => {
    const original = JSON.stringify(grid);
    const heat = scenario("Heat wave", { intensity: "20" });
    const appliedHeat = applyScenario(grid, heat);
    expect(appliedHeat.entries.find((e) => e.id === "load")?.fields["loadMw"]).toBe("12");
    const appliedAgain = applyScenario(grid, heat);
    expect(appliedAgain.entries.find((e) => e.id === "load")?.fields["loadMw"]).toBe("12");
    const outage = scenario("Generator outage", { intensity: "100" });
    const appliedOutage = applyScenario(grid, outage);
    expect(appliedOutage.entries.find((e) => e.id === "load")?.fields["loadMw"]).toBe("10");
    expect(appliedOutage.entries.find((e) => e.id === "gen")?.fields["capacityMw"]).toBe("0");
    const baseline = applyScenario(grid, null);
    expect(baseline.entries).toBe(grid);
    expect(JSON.stringify(grid)).toBe(original);
  });

  it("scales battery power and energy for battery deployment", () => {
    const applied = applyScenario(grid, scenario("Battery deployment", { intensity: "50" }));
    const battery = applied.entries.find((e) => e.id === "battery");
    expect(battery?.fields["capacityMw"]).toBe("15");
    expect(battery?.fields["energyCapacityMwh"]).toBe("15");
    const solar = applyScenario(
      [asset("sun", "Solar", { capacityMw: "20" })],
      scenario("Increased solar generation", { intensity: "25" }),
    );
    expect(solar.entries.find((e) => e.id === "sun")?.fields["capacityMw"]).toBe("25");
  });

  it("simulates duration steps with battery depletion", () => {
    const outage = scenario("Generator outage", { intensity: "100", duration: "2" });
    const simulation = simulateScenario(grid, outage, { timeStepHours: 1 });
    expect(simulation.durationHours).toBe(2);
    expect(simulation.steps).toHaveLength(2);
    expect(simulation.steps[0]?.flow.servedLoadMw).toBeCloseTo(10, 6);
    expect(simulation.steps[0]?.flow.unservedLoadMw).toBeCloseTo(0, 6);
    expect(simulation.steps[1]?.flow.servedLoadMw).toBeCloseTo(0, 6);
    expect(simulation.steps[1]?.flow.unservedLoadMw).toBeCloseTo(10, 6);
    expect(simulation.totals.demandMwh).toBeCloseTo(20, 6);
    expect(simulation.totals.servedMwh).toBeCloseTo(10, 6);
    expect(simulation.totals.unservedMwh).toBeCloseTo(10, 6);
    expect(simulation.maxUnservedMw).toBeCloseTo(10, 6);
    expect(simulation.finalSocPct["battery"]).toBeCloseTo(0, 6);
    expect(simulation.converged).toBe(true);
  });

  it("supports sub-hour time steps and resets state when switching scenarios", () => {
    const halfHour = simulateScenario(
      grid,
      scenario("Generator outage", { intensity: "100", duration: "2" }),
      { timeStepHours: 0.5 },
    );
    expect(halfHour.steps).toHaveLength(4);
    expect(halfHour.timeStepHours).toBeCloseTo(0.5, 6);
    expect(halfHour.totals.servedMwh).toBeCloseTo(10, 6);
    expect(halfHour.totals.unservedMwh).toBeCloseTo(10, 6);

    const outage = simulateScenario(
      grid,
      scenario("Generator outage", { intensity: "100", duration: "2" }),
    );
    expect(outage.finalSocPct["battery"]).toBeCloseTo(0, 6);
    const baseline = simulateScenario(grid, null, { durationHours: 1 });
    expect(baseline.finalSocPct["battery"]).toBeCloseTo(100, 6);
    expect(baseline.totals.servedMwh).toBeCloseTo(10, 6);
  });

  it("flags invalid scenario durations and uses a documented fallback", () => {
    const bad = scenario("Heat wave", { intensity: "20", duration: "-3" });
    expect(codes([bad])).toContain("invalid-duration");
    const simulation = simulateScenario(grid, bad);
    expect(simulation.durationHours).toBe(1);
    expect(simulation.assumptions.some((line) => line.includes("Invalid scenario duration"))).toBe(
      true,
    );
  });
});

describe("input validation and saved-data compatibility", () => {
  it("flags invalid values, duplicate ids, bad endpoints, ratings, units and durations", () => {
    const entries: WorkspaceEntry[] = [
      asset("dup", "Generation", { capacityMw: "10", voltage: "230000" }),
      asset("dup", "Residential", { loadMw: "5" }),
      asset("neg", "Generation", { capacityMw: "-5" }),
      asset("nonfinite", "Solar", { capacityMw: "Infinity" }),
      asset("badbat", "Battery", {
        capacityMw: "10",
        energyCapacityMwh: "0",
        socPct: "120",
        minSocPct: "150",
        chargeEfficiencyPct: "0",
        dischargeEfficiencyPct: "120",
      }),
      conn("bad-rating", "dup", "neg", { ratingMw: "0", lengthKm: "-2" }),
      conn("missing", "dup", "ghost"),
      scenario("Heat wave", { duration: "0", intensity: "-5" }),
    ];
    const issues = validateGridEntries(entries);
    const found = new Set(issues.map((issue) => issue.code));
    expect(found.has("duplicate-id")).toBe(true);
    expect(found.has("negative-value")).toBe(true);
    expect(found.has("invalid-number")).toBe(true);
    expect(found.has("invalid-percent")).toBe(true);
    expect(found.has("invalid-efficiency")).toBe(true);
    expect(found.has("invalid-rating")).toBe(true);
    expect(found.has("invalid-length")).toBe(true);
    expect(found.has("missing-endpoint")).toBe(true);
    expect(found.has("invalid-duration")).toBe(true);
    expect(found.has("negative-intensity")).toBe(true);
    expect(found.has("possible-unit-error")).toBe(true);
    expect(issues.some((issue) => issue.provenance === "user-provided")).toBe(true);
  });

  it("ignores invalid values safely in calculations and reports them", () => {
    const grid = [
      asset("gen", "Generation", { capacityMw: "-5" }),
      asset("solar", "Solar", { capacityMw: "Infinity" }),
      asset("load", "Residential", { loadMw: "5" }),
      conn("line", "gen", "load"),
    ];
    const balance = analyzeGrid(grid);
    const flow = solveFlow(grid);
    expect(Number.isFinite(balance.availableGenerationMw)).toBe(true);
    expect(balance.availableGenerationMw).toBe(0);
    expect(balance.issues.some((issue) => issue.message.includes("negative"))).toBe(true);
    expect(balance.issues.some((issue) => issue.message.includes("must be a number"))).toBe(true);
    expect(Number.isFinite(flow.unservedLoadMw)).toBe(true);
    expect(flow.unservedLoadMw).toBeCloseTo(5, 6);
    expect(flow.converged).toBe(true);
  });

  it("keeps legacy saved workspace entries readable with documented battery defaults", () => {
    const parsed = parseEngineerEntries(
      JSON.stringify([
        {
          id: "old-battery",
          kind: "asset",
          name: "Old battery",
          fields: { type: "Battery", capacityMw: "10" },
        },
      ]),
    );
    expect(parsed).toHaveLength(1);
    const flow = solveFlow([
      ...parsed,
      asset("load", "Residential", { loadMw: "10" }),
      conn("line", "old-battery", "load"),
    ]);
    expect(flow.batteries).toHaveLength(1);
    expect(flow.assumptions.some((line) => line.includes("energy capacity"))).toBe(true);
    expect(flow.assumptions.some((line) => line.includes("initial state of charge"))).toBe(true);
    expect(flow.servedLoadMw).toBeCloseTo(9.5, 6);
    expect(flow.unservedLoadMw).toBeCloseTo(0.5, 6);
    expect(flow.converged).toBe(true);
  });
});
