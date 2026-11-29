import { describe, expect, it } from "vitest";
import { analyzeGrid } from "@/data/grid-balance";
import { applyScenario, solveFlow } from "@/data/grid-flow";
import { createSampleGrid, SAMPLE_PREFIX } from "@/data/sample-grid";

const all = createSampleGrid();
const grid = all.filter((e) => e.kind !== "scenario");
const named = (name: string) => {
  const found = all.find((e) => e.kind === "scenario" && e.name.startsWith(name));
  if (!found) throw new Error(`missing scenario ${name}`);
  return found;
};

describe("sample grid", () => {
  it("has unique prefixed ids and consistent connections", () => {
    const ids = all.map((e) => e.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids.every((id) => id.startsWith(SAMPLE_PREFIX))).toBe(true);
    const assetIds = new Set(all.filter((e) => e.kind === "asset").map((e) => e.id));
    const connections = all.filter((e) => e.kind === "connection");
    expect(assetIds.size).toBe(15);
    expect(connections).toHaveLength(15);
    expect(all.filter((e) => e.kind === "scenario")).toHaveLength(3);
    for (const c of connections) {
      expect(assetIds.has(c.fields["from"] ?? "")).toBe(true);
      expect(assetIds.has(c.fields["to"] ?? "")).toBe(true);
    }
  });

  it("is healthy before any scenario is applied", () => {
    const r = solveFlow(grid);
    expect(r.unservedLoadMw).toBe(0);
    expect(r.overloadCount).toBe(0);
    expect(r.maxLoadingPct ?? 0).toBeLessThan(80);
    expect(analyzeGrid(grid).issues).toEqual([]);
  });

  it("overloads the South feeder in the heat wave", () => {
    const r = solveFlow(applyScenario(grid, named("Heat wave")).entries);
    expect(r.unservedLoadMw).toBe(0);
    expect(r.branches.filter((b) => b.status === "overload").map((b) => b.name)).toEqual([
      "South feeder",
    ]);
  });

  it("loses 60 MW of demand when the gas plant is out", () => {
    const r = solveFlow(applyScenario(grid, named("Gas plant")).entries);
    expect(r.unservedLoadMw).toBeCloseTo(60, 6);
  });

  it("absorbs the loss of the North-Central tie", () => {
    const applied = applyScenario(grid, named("North-Central"));
    expect(applied.changed).toBe(true);
    const r = solveFlow(applied.entries);
    expect(r.unservedLoadMw).toBe(0);
    expect(r.overloadCount).toBe(0);
  });

  it("tags entries with a city only when one is given", () => {
    expect(all.every((e) => e.fields["cityId"] === undefined)).toBe(true);
    const inCity = createSampleGrid({ id: 7, name: "Demo City" });
    expect(
      inCity.every((e) => e.fields["cityId"] === "7" && e.fields["cityName"] === "Demo City"),
    ).toBe(true);
  });
});
