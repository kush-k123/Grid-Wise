import { describe, expect, it } from "vitest";
import { deriveGridScenario, resolveScenario } from "@/data/grid-scenario";
import { gridVisualState } from "@/data/grid-visuals";
import { applyScenario, solveFlow } from "@/data/grid-flow";
import { createSampleGrid, SAMPLE_PREFIX } from "@/data/sample-grid";

const all = createSampleGrid();
const grid = all.filter((entry) => entry.kind === "asset" || entry.kind === "connection");
const scenario = (key: string) => {
  const found = all.find((entry) => entry.id === `${SAMPLE_PREFIX}scenario-${key}`);
  if (!found) throw new Error(`missing scenario ${key}`);
  return found;
};

describe("derived grid scenarios", () => {
  it("resolves only matching scenario entries", () => {
    expect(resolveScenario(all, null)).toBeNull();
    expect(resolveScenario(all, "missing")).toBeNull();
    expect(resolveScenario(all, `${SAMPLE_PREFIX}scenario-heat`)?.name).toBe("Heat wave +35%");
  });

  it("propagates a heat wave into flow, balance and overload results", () => {
    const baseline = deriveGridScenario(all, null);
    const heat = deriveGridScenario(all, scenario("heat"));
    expect(baseline.flow.totalLoadMw).toBeCloseTo(170, 6);
    expect(baseline.balance.loadMw).toBeCloseTo(170, 6);
    expect(baseline.flow.overloadCount).toBe(0);

    expect(heat.applied.changed).toBe(true);
    expect(heat.flow.totalLoadMw).toBeCloseTo(229.5, 6);
    expect(heat.balance.loadMw).toBeCloseTo(229.5, 6);
    expect(heat.flow.branches.find((branch) => branch.name === "South feeder")?.status).toBe(
      "overload",
    );
    expect(heat.flow.overloadCount).toBe(1);
    expect(JSON.stringify(all)).not.toContain("West feeder");
  });

  it("resets to baseline without compounding and leaves source entries untouched", () => {
    const snapshot = JSON.stringify(all);
    const first = deriveGridScenario(all, scenario("heat"));
    const second = deriveGridScenario(all, scenario("heat"));
    const reset = deriveGridScenario(all, null);
    expect(first.flow.totalLoadMw).toBeCloseTo(second.flow.totalLoadMw, 6);
    expect(reset.flow.totalLoadMw).toBeCloseTo(170, 6);
    expect(reset.flow.overloadCount).toBe(0);
    expect(JSON.stringify(all)).toBe(snapshot);
  });
});

describe("calculated grid visual states", () => {
  it("marks the overloaded feeder and its endpoints in the heat wave", () => {
    const applied = applyScenario(all, scenario("heat"));
    const flow = solveFlow(applied.entries);
    const visual = gridVisualState(
      all.filter((entry) => entry.kind === "asset"),
      all.filter((entry) => entry.kind === "connection"),
      applied.entries,
      flow,
    );
    const feeder = visual.lines[`${SAMPLE_PREFIX}conn-fs`];
    expect(feeder?.status).toBe("overload");
    expect(feeder?.loadingPct ?? 0).toBeGreaterThan(100);
    expect(visual.nodes[`${SAMPLE_PREFIX}asset-subs`]?.status).toBe("overload");
    expect(visual.nodes[`${SAMPLE_PREFIX}asset-xs`]?.status).toBe("overload");
  });

  it("shows outage assets, unserved loads and restored baseline states", () => {
    const outage = applyScenario(all, scenario("plant-out"));
    const outageVisual = gridVisualState(
      all.filter((entry) => entry.kind === "asset"),
      all.filter((entry) => entry.kind === "connection"),
      outage.entries,
      solveFlow(outage.entries),
    );
    expect(outageVisual.nodes[`${SAMPLE_PREFIX}asset-plant`]?.status).toBe("outage");
    expect(outageVisual.nodes[`${SAMPLE_PREFIX}asset-homesn`]?.status).toBe("unserved");

    const baseline = applyScenario(all, null);
    const baselineVisual = gridVisualState(
      all.filter((entry) => entry.kind === "asset"),
      all.filter((entry) => entry.kind === "connection"),
      baseline.entries,
      solveFlow(baseline.entries),
    );
    expect(baselineVisual.lines[`${SAMPLE_PREFIX}conn-fs`]?.status).toBe("ok");
    expect(baselineVisual.nodes[`${SAMPLE_PREFIX}asset-plant`]?.status).toBe("ok");
    expect(baselineVisual.nodes[`${SAMPLE_PREFIX}asset-homesn`]?.status).toBe("ok");
  });

  it("marks a removed transmission line as out of service", () => {
    const applied = applyScenario(all, scenario("tie-out"));
    const visual = gridVisualState(
      all.filter((entry) => entry.kind === "asset"),
      all.filter((entry) => entry.kind === "connection"),
      applied.entries,
      solveFlow(applied.entries),
    );
    expect(visual.lines[`${SAMPLE_PREFIX}conn-n-c`]?.status).toBe("outage");
    expect(visual.lines[`${SAMPLE_PREFIX}conn-plant-c`]?.status).not.toBe("outage");
  });
});
