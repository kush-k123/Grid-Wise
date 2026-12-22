import { describe, expect, it } from "vitest";
import { applyScenario, runN1, solveFlow } from "@/data/grid-flow";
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
): WorkspaceEntry => ({ id, kind: "connection", name: id, fields: { from, to, ...fields } });
const scenario = (type: string, fields: Record<string, string> = {}): WorkspaceEntry => ({
  id: "sc",
  kind: "scenario",
  name: "Test scenario",
  fields: { type, ...fields },
});
const plantToHome = [
  asset("plant", "Generation", { capacityMw: "10" }),
  asset("home", "Residential", { loadMw: "6" }),
  conn("line", "plant", "home", { ratingMw: "10" }),
];

describe("solveFlow", () => {
  it("carries the served load over a single line", () => {
    const r = solveFlow(plantToHome);
    const line = r.branches[0];
    expect(line?.flowMw).toBeCloseTo(6, 6);
    expect(line?.loadingPct).toBeCloseTo(60, 6);
    expect(line?.status).toBe("ok");
    expect(r.dispatchMw["plant"]).toBeCloseTo(6, 6);
    expect(r.unservedLoadMw).toBe(0);
  });

  it("splits flow inversely to line length around a loop", () => {
    const r = solveFlow([
      asset("g", "Generation", { capacityMw: "20" }),
      asset("m", "Substation"),
      asset("h", "Residential", { loadMw: "6" }),
      conn("direct", "g", "h", { lengthKm: "1" }),
      conn("g-m", "g", "m", { lengthKm: "1" }),
      conn("m-h", "m", "h", { lengthKm: "1" }),
    ]);
    const flow = (id: string) => r.branches.find((b) => b.id === id)?.flowMw ?? 0;
    expect(flow("direct")).toBeCloseTo(4, 6);
    expect(flow("g-m")).toBeCloseTo(2, 6);
    expect(flow("m-h")).toBeCloseTo(2, 6);
  });

  it("reports overload, near-limit and unrated lines", () => {
    const status = (rating: string | undefined) =>
      solveFlow([
        asset("plant", "Generation", { capacityMw: "10" }),
        asset("home", "Residential", { loadMw: "6" }),
        conn("line", "plant", "home", rating === undefined ? {} : { ratingMw: rating }),
      ]);
    const over = status("5");
    expect(over.branches[0]?.status).toBe("overload");
    expect(over.branches[0]?.loadingPct).toBeCloseTo(120, 6);
    expect(over.overloadCount).toBe(1);
    expect(status("7").branches[0]?.status).toBe("near");
    const unrated = status(undefined);
    expect(unrated.branches[0]?.status).toBe("unrated");
    expect(unrated.branches[0]?.loadingPct).toBeNull();
    expect(unrated.maxLoadingPct).toBeNull();
  });

  it("sheds demand that exceeds generation capacity", () => {
    const r = solveFlow([
      asset("plant", "Generation", { capacityMw: "5" }),
      asset("home", "Residential", { loadMw: "8" }),
      conn("line", "plant", "home", { ratingMw: "10" }),
    ]);
    expect(r.servedLoadMw).toBeCloseTo(5, 6);
    expect(r.unservedLoadMw).toBeCloseTo(3, 6);
    expect(r.unservedLoadIds).toEqual(["home"]);
    expect(r.branches[0]?.flowMw).toBeCloseTo(5, 6);
  });

  it("treats a disconnected load as unserved", () => {
    const r = solveFlow([
      asset("plant", "Generation", { capacityMw: "10" }),
      asset("home", "Residential", { loadMw: "6" }),
    ]);
    expect(r.unservedLoadMw).toBe(6);
    expect(r.unservedLoadIds).toEqual(["home"]);
    expect(r.branches).toHaveLength(0);
  });

  it("ignores connections to missing assets or to themselves", () => {
    const r = solveFlow([
      ...plantToHome,
      conn("self", "plant", "plant"),
      conn("ghost", "plant", "gone"),
    ]);
    expect(r.branches).toHaveLength(1);
  });

  it("solves separate islands independently", () => {
    const r = solveFlow([
      asset("g1", "Generation", { capacityMw: "10" }),
      asset("h1", "Residential", { loadMw: "4" }),
      conn("a", "g1", "h1"),
      asset("g2", "Solar", { capacityMw: "3" }),
      asset("h2", "Commercial", { loadMw: "9" }),
      conn("b", "g2", "h2"),
    ]);
    expect(r.branches.find((b) => b.id === "a")?.flowMw).toBeCloseTo(4, 6);
    expect(r.branches.find((b) => b.id === "b")?.flowMw).toBeCloseTo(3, 6);
    expect(r.unservedLoadMw).toBeCloseTo(6, 6);
    expect(r.unservedLoadIds).toEqual(["h2"]);
  });
});

describe("runN1", () => {
  it("flags a radial line as insecure", () => {
    const report = runN1(plantToHome);
    const lost = report.items.find((i) => i.label.includes("line"));
    expect(lost?.secure).toBe(false);
    expect(lost?.extraUnservedMw).toBeCloseTo(6, 6);
    expect(report.insecureCount).toBeGreaterThan(0);
  });

  it("finds a looped network secure when ratings leave room", () => {
    const report = runN1([
      asset("g", "Generation", { capacityMw: "20" }),
      asset("m", "Substation"),
      asset("h", "Residential", { loadMw: "6" }),
      conn("direct", "g", "h", { ratingMw: "10" }),
      conn("g-m", "g", "m", { ratingMw: "10" }),
      conn("m-h", "m", "h", { ratingMw: "10" }),
    ]);
    const direct = report.items.find((i) => i.label.includes("direct"));
    expect(direct?.secure).toBe(true);
    expect(direct?.extraUnservedMw).toBe(0);
  });

  it("reports new overloads after a line is lost", () => {
    const report = runN1([
      asset("g", "Generation", { capacityMw: "20" }),
      asset("m", "Substation"),
      asset("h", "Residential", { loadMw: "6" }),
      conn("direct", "g", "h", { ratingMw: "10" }),
      conn("g-m", "g", "m", { ratingMw: "4" }),
      conn("m-h", "m", "h", { ratingMw: "4" }),
    ]);
    const direct = report.items.find((i) => i.label.includes("direct"));
    expect(direct?.secure).toBe(false);
    expect(direct?.newOverloads.length).toBeGreaterThan(0);
  });

  it("checks the loss of each generator", () => {
    const grid = [
      asset("g1", "Generation", { capacityMw: "10" }),
      asset("g2", "Generation", { capacityMw: "10" }),
      asset("h", "Residential", { loadMw: "6" }),
      conn("a", "g1", "h", { ratingMw: "20" }),
      conn("b", "g2", "h", { ratingMw: "20" }),
    ];
    const generators = runN1(grid).items.filter((i) => i.kind === "generator");
    expect(generators).toHaveLength(2);
    expect(generators.every((g) => g.secure)).toBe(true);
    const single = runN1(plantToHome).items.filter((i) => i.kind === "generator");
    expect(single[0]?.secure).toBe(false);
  });

  it("lists insecure outages first", () => {
    const items = runN1(plantToHome).items;
    const firstSecure = items.findIndex((i) => i.secure);
    expect(firstSecure === -1 || items.slice(firstSecure).every((i) => i.secure)).toBe(true);
  });
});

describe("applyScenario", () => {
  const grid = [
    asset("big", "Generation", { capacityMw: "30" }),
    asset("small", "Generation", { capacityMw: "15" }),
    asset("res", "Residential", { loadMw: "10" }),
    asset("shop", "Commercial", { loadMw: "20" }),
    conn("big-res", "big", "res", { ratingMw: "40" }),
    conn("small-shop", "small", "shop", { ratingMw: "40" }),
  ];
  const load = (entries: WorkspaceEntry[], id: string) =>
    entries.find((e) => e.id === id)?.fields["loadMw"];
  const capacity = (entries: WorkspaceEntry[], id: string) =>
    entries.find((e) => e.id === id)?.fields["capacityMw"];

  it("returns the grid unchanged for the baseline", () => {
    const result = applyScenario(grid, null);
    expect(result.entries).toBe(grid);
    expect(result.changed).toBe(false);
  });

  it("raises every load for a heat wave", () => {
    const result = applyScenario(grid, scenario("Heat wave", { intensity: "50" }));
    expect(load(result.entries, "res")).toBe("15");
    expect(load(result.entries, "shop")).toBe("30");
    expect(capacity(result.entries, "big")).toBe("30");
    expect(result.changed).toBe(true);
  });

  it("raises only residential loads for EV adoption", () => {
    const result = applyScenario(grid, scenario("Increased EV adoption", { intensity: "50" }));
    expect(load(result.entries, "res")).toBe("15");
    expect(load(result.entries, "shop")).toBe("20");
  });

  it("takes every generator offline for an unscoped outage and resolves exact targets explicitly", () => {
    const allGenerators = applyScenario(grid, scenario("Generator outage"));
    expect(allGenerators.scopeKind).toBe("all");
    expect(capacity(allGenerators.entries, "big")).toBe("0");
    expect(capacity(allGenerators.entries, "small")).toBe("0");
    const byToken = applyScenario(
      grid,
      scenario("Generator outage", { scope: "asset:small" }),
    );
    expect(byToken.scopeKind).toBe("target");
    expect(byToken.targetIds).toEqual(["small"]);
    expect(capacity(byToken.entries, "small")).toBe("0");
    expect(capacity(byToken.entries, "big")).toBe("30");
    const partial = applyScenario(grid, scenario("Generator outage", { intensity: "50" }));
    expect(capacity(partial.entries, "big")).toBe("15");
    expect(capacity(partial.entries, "small")).toBe("7.5");
  });

  it("removes every line for an unscoped line outage and supports an exact connection target", () => {
    const named = applyScenario(
      grid,
      scenario("Transmission line outage", { scope: "connection:small-shop" }),
    );
    expect(named.changed).toBe(true);
    expect(named.entries.some((e) => e.id === "small-shop")).toBe(false);
    expect(named.entries.some((e) => e.id === "big-res")).toBe(true);
    const allLines = applyScenario(grid, scenario("Transmission line outage"));
    expect(allLines.scopeKind).toBe("all");
    expect(allLines.entries.some((e) => e.kind === "connection")).toBe(false);
  });

  it("does not use substring matching or silent fallback for targeted outages", () => {
    const substring = applyScenario(
      grid,
      scenario("Generator outage", { scope: "sma" }),
    );
    expect(substring.changed).toBe(false);
    expect(substring.entries).toBe(grid);
    expect(substring.validationIssue).toContain("exactly matches");
    const missing = applyScenario(
      grid,
      scenario("Generator outage", { scope: "asset:missing" }),
    );
    expect(missing.changed).toBe(false);
    expect(missing.scopeKind).toBe("unresolved");
    expect(missing.validationIssue).toContain("not found");
    expect(capacity(missing.entries, "big")).toBe("30");
    expect(capacity(missing.entries, "small")).toBe("15");
    const missingLine = applyScenario(
      grid,
      scenario("Transmission line outage", { scope: "connection:missing" }),
    );
    expect(missingLine.changed).toBe(false);
    expect(missingLine.validationIssue).toContain("not found");
  });

  it("resolves city scope deterministically to assets in that city only", () => {
    const cityGrid = [
      asset("alpha-load", "Residential", { loadMw: "10", cityId: "7", cityName: "Alpha" }),
      asset("beta-load", "Residential", { loadMw: "20", cityId: "8", cityName: "Beta" }),
    ];
    const alpha = applyScenario(
      cityGrid,
      scenario("Heat wave", { intensity: "35", scope: "city:7" }),
    );
    expect(alpha.changed).toBe(true);
    expect(alpha.scopeKind).toBe("city");
    expect(alpha.targetIds).toEqual(["alpha-load"]);
    expect(load(alpha.entries, "alpha-load")).toBe("13.5");
    expect(load(alpha.entries, "beta-load")).toBe("20");
    const unknownCity = applyScenario(
      cityGrid,
      scenario("Heat wave", { intensity: "35", scope: "city:999" }),
    );
    expect(unknownCity.changed).toBe(false);
    expect(unknownCity.validationIssue).toContain("city:999");
  });

  it("applies scope to solar and battery scenarios too", () => {
    const assets = [
      asset("sun-1", "Solar", { capacityMw: "10", cityId: "1" }),
      asset("sun-2", "Solar", { capacityMw: "20", cityId: "1" }),
      asset("batt-1", "Battery", {
        capacityMw: "5",
        energyCapacityMwh: "10",
        cityId: "1",
      }),
      asset("batt-2", "Battery", {
        capacityMw: "8",
        energyCapacityMwh: "16",
        cityId: "1",
      }),
    ];
    const solar = applyScenario(
      assets,
      scenario("Increased solar generation", { intensity: "50", scope: "asset:sun-1" }),
    );
    expect(solar.entries.find((e) => e.id === "sun-1")?.fields["capacityMw"]).toBe("15");
    expect(solar.entries.find((e) => e.id === "sun-2")?.fields["capacityMw"]).toBe("20");
    const battery = applyScenario(
      assets,
      scenario("Battery deployment", { intensity: "50", scope: "asset:batt-1" }),
    );
    const batt1 = battery.entries.find((e) => e.id === "batt-1");
    const batt2 = battery.entries.find((e) => e.id === "batt-2");
    expect(batt1?.fields["capacityMw"]).toBe("7.5");
    expect(batt1?.fields["energyCapacityMwh"]).toBe("15");
    expect(batt2?.fields["capacityMw"]).toBe("8");
    expect(batt2?.fields["energyCapacityMwh"]).toBe("16");
    const outage = applyScenario(
      assets,
      scenario("Battery outage", { scope: "asset:batt-2" }),
    );
    expect(outage.entries.find((e) => e.id === "batt-1")?.fields["capacityMw"]).toBe("5");
    expect(outage.entries.find((e) => e.id === "batt-2")?.fields["capacityMw"]).toBe("0");
    const missingBattery = applyScenario(
      assets,
      scenario("Battery outage", { scope: "asset:missing" }),
    );
    expect(missingBattery.changed).toBe(false);
    expect(missingBattery.validationIssue).toContain("not found");
  });

  it("explains when a scenario cannot change this grid", () => {
    const noSolar = applyScenario(grid, scenario("Increased solar generation"));
    expect(noSolar.changed).toBe(false);
    expect(noSolar.note).toContain("No solar assets");
    const unknown = applyScenario(grid, scenario("Other"));
    expect(unknown.changed).toBe(false);
    expect(unknown.entries).toBe(grid);
  });

  it("scales solar capacity", () => {
    const withSolar = [...grid, asset("sun", "Solar", { capacityMw: "8" })];
    const result = applyScenario(
      withSolar,
      scenario("Increased solar generation", { intensity: "50" }),
    );
    expect(capacity(result.entries, "sun")).toBe("12");
  });
});
