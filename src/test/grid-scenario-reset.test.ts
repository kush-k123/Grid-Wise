import { describe, expect, it } from "vitest";
import {
  deriveGridScenario,
  summarizeScenarioImpact,
  type GridScenarioBaseline,
  type GridScenarioModel,
} from "@/data/grid-scenario";
import { gridVisualState } from "@/data/grid-visuals";
import type { WorkspaceEntry } from "@/data/workspace";
import { createSampleGrid, SAMPLE_PREFIX } from "@/data/sample-grid";

const all = createSampleGrid();
const assets = all.filter((entry) => entry.kind === "asset");
const connections = all.filter((entry) => entry.kind === "connection");
const scenario = (key: string): WorkspaceEntry => {
  const found = all.find((entry) => entry.id === `${SAMPLE_PREFIX}scenario-${key}`);
  if (!found) throw new Error(`missing scenario ${key}`);
  return found;
};

function snapshot(model: GridScenarioModel, active: WorkspaceEntry | null) {
  const impact = summarizeScenarioImpact(model, active);
  const visual = gridVisualState(assets, connections, model.applied.entries, model.flow);
  return {
    demand: model.flow.totalLoadMw,
    availableGeneration: model.flow.availableGenerationMw,
    dispatchedGeneration: model.flow.dispatchedGenerationMw,
    served: model.flow.servedLoadMw,
    unserved: model.flow.unservedLoadMw,
    demandByType: model.flow.loadByType,
    balance: model.balance,
    topology: model.applied.entries,
    branches: model.flow.branches,
    visual,
    impact: {
      before: impact.before,
      after: impact.after,
      environmental: impact.environmental,
      lineChanges: impact.lineChanges,
      generationChanges: impact.generationChanges,
      overloadedLineNames: impact.overloadedLineNames,
      supported: impact.supported,
      changed: impact.changed,
      type: impact.type,
      scenarioId: impact.scenarioId,
      note: impact.note,
    },
  };
}

function baselineSnapshot() {
  return snapshot(deriveGridScenario(all, null), null);
}

describe("authoritative scenario reset", () => {
  it("keeps one immutable baseline and restores every electrical and topology value after Heat wave", () => {
    const before = JSON.stringify(all);
    const baseline = baselineSnapshot();
    const heatModel = deriveGridScenario(all, scenario("heat"));
    const heat = snapshot(heatModel, scenario("heat"));
    expect(heat.impact.changed).toBe(true);
    expect(heat.demand).toBeCloseTo(229.5, 6);
    expect(heat.visual.lines[`${SAMPLE_PREFIX}conn-fs`]?.status).toBe("overload");
    expect(heatModel.baseline.entries).toEqual(baseline.topology);
    expect(heatModel.baseline.flow.branches).toEqual(baseline.branches);

    const resetModel = deriveGridScenario(all, null);
    const reset = snapshot(resetModel, null);
    expect(reset).toEqual(baseline);
    expect(resetModel.baseline).toEqual(heatModel.baseline);
    expect(resetModel.flow).toEqual(resetModel.baseline.flow);
    expect(resetModel.balance).toEqual(resetModel.baseline.balance);
    expect(reset.visual.lines[`${SAMPLE_PREFIX}conn-fs`]?.status).toBe("ok");
    expect(reset.visual.lines[`${SAMPLE_PREFIX}conn-fs`]?.loadingPct).toBeLessThan(100);
    expect(reset.impact.environmental).toEqual(baseline.impact.environmental);
    expect(reset.impact.lineChanges).toEqual([]);
    expect(reset.impact.generationChanges).toEqual([]);
    expect(JSON.stringify(all)).toBe(before);
  });

  it("restores generator outage capacity and baseline dispatch after reset", () => {
    const baseline: GridScenarioBaseline = deriveGridScenario(all, null).baseline;
    const outageModel = deriveGridScenario(all, scenario("plant-out"));
    const outage = snapshot(outageModel, scenario("plant-out"));
    expect(outage.impact.changed).toBe(true);
    expect(
      outageModel.applied.entries.find((entry) => entry.id === `${SAMPLE_PREFIX}asset-plant`)
        ?.fields["capacityMw"],
    ).toBe("0");
    expect(outage.visual.nodes[`${SAMPLE_PREFIX}asset-plant`]?.status).toBe("outage");
    expect(outage.availableGeneration).toBeLessThan(baseline.flow.availableGenerationMw);

    const resetModel = deriveGridScenario(all, null);
    const reset = snapshot(resetModel, null);
    expect(reset).toEqual(baselineSnapshot());
    expect(
      reset.topology.find((entry) => entry.id === `${SAMPLE_PREFIX}asset-plant`)?.fields[
        "capacityMw"
      ],
    ).toBe("120");
    expect(reset.visual.nodes[`${SAMPLE_PREFIX}asset-plant`]?.status).toBe("ok");
    expect(reset.availableGeneration).toBe(baseline.flow.availableGenerationMw);
    expect(reset.served).toBe(baseline.flow.servedLoadMw);
    expect(reset.unserved).toBe(baseline.flow.unservedLoadMw);
  });

  it("restores transmission line availability and rerouted flows after reset", () => {
    const baseline = baselineSnapshot();
    const outageModel = deriveGridScenario(all, scenario("tie-out"));
    const outage = snapshot(outageModel, scenario("tie-out"));
    expect(outage.impact.changed).toBe(true);
    expect(outage.topology.some((entry) => entry.id === `${SAMPLE_PREFIX}conn-n-c`)).toBe(false);
    expect(outage.visual.lines[`${SAMPLE_PREFIX}conn-n-c`]?.status).toBe("outage");
    expect(outage.impact.lineChanges.some((line) => line.inService)).toBe(true);

    const resetModel = deriveGridScenario(all, null);
    const reset = snapshot(resetModel, null);
    expect(reset).toEqual(baseline);
    expect(reset.topology.some((entry) => entry.id === `${SAMPLE_PREFIX}conn-n-c`)).toBe(true);
    expect(reset.branches.find((branch) => branch.id === `${SAMPLE_PREFIX}conn-n-c`)).toEqual(
      baseline.branches.find((branch) => branch.id === `${SAMPLE_PREFIX}conn-n-c`),
    );
    expect(reset.visual.lines[`${SAMPLE_PREFIX}conn-n-c`]?.status).toBe("ok");
    expect(reset.visual.lines[`${SAMPLE_PREFIX}conn-n-c`]?.inService).toBe(true);
    expect(reset.visual).toEqual(baseline.visual);
  });

  it("resets after switching multiple scenarios without compounding previous changes", () => {
    const baseline = baselineSnapshot();
    const heat = deriveGridScenario(all, scenario("heat"));
    const tieOut = deriveGridScenario(all, scenario("tie-out"));
    const generatorOut = deriveGridScenario(all, scenario("plant-out"));

    expect(heat.flow.totalLoadMw).toBeCloseTo(229.5, 6);
    expect(tieOut.flow.totalLoadMw).toBe(baseline.demand);
    expect(tieOut.flow.branches.some((branch) => branch.id === `${SAMPLE_PREFIX}conn-n-c`)).toBe(
      false,
    );
    expect(
      generatorOut.flow.branches.some((branch) => branch.id === `${SAMPLE_PREFIX}conn-n-c`),
    ).toBe(true);

    const reset = snapshot(deriveGridScenario(all, null), null);
    expect(reset).toEqual(baseline);
  });

  it("is idempotent for repeated resets and resets when already at baseline", () => {
    const baseline = baselineSnapshot();
    const atBaseline = snapshot(deriveGridScenario(all, null), null);
    const firstReset = snapshot(deriveGridScenario(all, null), null);
    const secondReset = snapshot(deriveGridScenario(all, null), null);
    expect(atBaseline).toEqual(baseline);
    expect(firstReset).toEqual(baseline);
    expect(secondReset).toEqual(baseline);

    deriveGridScenario(all, scenario("heat"));
    const firstAfterScenario = snapshot(deriveGridScenario(all, null), null);
    const secondAfterScenario = snapshot(deriveGridScenario(all, null), null);
    expect(firstAfterScenario).toEqual(baseline);
    expect(secondAfterScenario).toEqual(baseline);
  });
});
