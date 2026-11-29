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

  it("takes the largest generator offline by default and a named one by scope", () => {
    const byDefault = applyScenario(grid, scenario("Generator outage"));
    expect(capacity(byDefault.entries, "big")).toBe("0");
    expect(capacity(byDefault.entries, "small")).toBe("15");
    const byScope = applyScenario(grid, scenario("Generator outage", { scope: "small" }));
    expect(capacity(byScope.entries, "small")).toBe("0");
    expect(capacity(byScope.entries, "big")).toBe("30");
    const partial = applyScenario(grid, scenario("Generator outage", { intensity: "50" }));
    expect(capacity(partial.entries, "big")).toBe("15");
  });

  it("removes the named line, or the busiest line, for a transmission outage", () => {
    const named = applyScenario(
      grid,
      scenario("Transmission line outage", { scope: "small-shop" }),
    );
    expect(named.entries.some((e) => e.id === "small-shop")).toBe(false);
    expect(named.entries.some((e) => e.id === "big-res")).toBe(true);
    const busiest = applyScenario(grid, scenario("Transmission line outage"));
    expect(busiest.entries.some((e) => e.id === "small-shop")).toBe(false);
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
