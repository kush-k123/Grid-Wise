import { describe, expect, it } from "vitest";
import { deriveGridScenario, summarizeScenarioImpact } from "@/data/grid-scenario";
import { gridVisualState } from "@/data/grid-visuals";
import { createSampleGrid, SAMPLE_PREFIX } from "@/data/sample-grid";

const all = createSampleGrid();
const scenario = (key: string) => {
  const found = all.find((entry) => entry.id === `${SAMPLE_PREFIX}scenario-${key}`);
  if (!found) throw new Error(`missing scenario ${key}`);
  return found;
};
const impactFor = (active: (typeof all)[number] | null) => {
  const model = deriveGridScenario(all, active);
  return { model, impact: summarizeScenarioImpact(model, active) };
};

describe("scenario to solver to visualization pipeline", () => {
  it("reports baseline electrical values with no scenario changes", () => {
    const { model, impact } = impactFor(null);
    expect(impact.supported).toBe(true);
    expect(impact.changed).toBe(false);
    expect(impact.before.demandMw).toBeCloseTo(170, 6);
    expect(impact.after.demandMw).toBeCloseTo(170, 6);
    expect(impact.after.availableGenerationMw).toBeCloseTo(210, 6);
    expect(impact.after.servedMw).toBeCloseTo(170, 6);
    expect(impact.after.unservedMw).toBeCloseTo(0, 6);
    expect(impact.after.overloadCount).toBe(0);
    expect(impact.after.dispatchedGenerationMw).toBeCloseTo(model.flow.dispatchedGenerationMw, 6);
    expect(impact.after.demandMw).toBeCloseTo(model.baselineFlow.totalLoadMw, 6);
    expect(impact.lineChanges).toEqual([]);
    expect(impact.generationChanges).toEqual([]);
    expect(impact.environmental.modeled).toBe(false);
    expect(impact.environmental.note).toMatch(/Baseline/);
  });

  it("keeps scenario inputs separate from calculated heat-wave demand and solver flows", () => {
    const heat = scenario("heat");
    const { model, impact } = impactFor(heat);
    expect(heat.fields["type"]).toBe("Heat wave");
    expect(impact.supported).toBe(true);
    expect(impact.changed).toBe(true);
    expect(impact.type).toBe("Heat wave");
    expect(impact.intensityPct).toBe(35);
    expect(impact.durationHours).toBe(6);
    expect(impact.environmental.modeled).toBe(false);
    expect(impact.environmental.note).toContain("configured intensity and scope directly");
    expect(impact.environmental.note).toContain("No temperature, wind speed or precipitation");
    expect(impact.environmental.note).toContain("no wind-generation model");

    expect(impact.before.demandMw).toBeCloseTo(170, 6);
    expect(impact.after.demandMw).toBeCloseTo(229.5, 6);
    expect(
      model.applied.entries.find((entry) => entry.name === "North Homes")?.fields["loadMw"],
    ).toBe("54");
    expect(impact.after.servedMw).toBeCloseTo(229.5, 6);
    expect(impact.after.unservedMw).toBeCloseTo(0, 6);
    expect(impact.after.overloadCount).toBe(1);
    expect(impact.overloadedLineNames).toContain("South feeder");
    expect(model.flow.overloadCount).toBe(1);
    expect(impact.after.dispatchedGenerationMw).toBeGreaterThan(
      impact.before.dispatchedGenerationMw,
    );

    const southFeeder = impact.lineChanges.find((line) => line.name === "South feeder");
    expect(southFeeder).toBeDefined();
    expect(southFeeder?.afterFlowMw).not.toBeCloseTo(southFeeder?.beforeFlowMw ?? 0, 3);
    expect(southFeeder?.afterLoadingPct ?? 0).toBeGreaterThan(100);
    expect(southFeeder?.beforeStatus).toBe("ok");
    expect(southFeeder?.afterStatus).toBe("overload");

    const visual = gridVisualState(
      all.filter((entry) => entry.kind === "asset"),
      all.filter((entry) => entry.kind === "connection"),
      model.applied.entries,
      model.flow,
    );
    expect(visual.lines[`${SAMPLE_PREFIX}conn-fs`]?.status).toBe("overload");
    expect(visual.lines[`${SAMPLE_PREFIX}conn-fs`]?.loadingPct).toBeCloseTo(
      southFeeder?.afterLoadingPct ?? NaN,
      6,
    );
    expect(visual.lines[`${SAMPLE_PREFIX}conn-fs`]?.flowMw).toBeCloseTo(
      southFeeder?.afterFlowMw ?? NaN,
      6,
    );
    expect(impact.generationChanges.length).toBeGreaterThan(0);
  });

  it("resets to the exact baseline values and empty change lists", () => {
    const baseline = impactFor(null);
    const heat = impactFor(scenario("heat"));
    expect(heat.impact.after.demandMw).toBeGreaterThan(baseline.impact.after.demandMw);
    const reset = impactFor(null);
    expect(reset.impact.after).toEqual(baseline.impact.after);
    expect(reset.impact.before).toEqual(baseline.impact.before);
    expect(reset.impact.lineChanges).toEqual([]);
    expect(reset.impact.generationChanges).toEqual([]);
  });

  it("reports transmission outage connectivity and rerouted flows from the solver", () => {
    const { impact } = impactFor(scenario("tie-out"));
    expect(impact.supported).toBe(true);
    expect(impact.changed).toBe(true);
    const removed = impact.lineChanges.find((line) => line.id === `${SAMPLE_PREFIX}conn-n-c`);
    expect(removed).toMatchObject({
      inService: false,
      afterFlowMw: 0,
      afterStatus: "outage",
      afterLoadingPct: null,
    });
    expect(removed?.beforeFlowMw).not.toBe(0);
    expect(impact.lineChanges.some((line) => line.inService && line.deltaMw !== 0)).toBe(true);
  });

  it("communicates unsupported wind-generation and transformer scenarios without inventing output", () => {
    const wind = {
      id: "wind",
      kind: "scenario" as const,
      name: "Wind exposure",
      fields: { type: "Wind exposure", intensity: "100", scope: "All areas" },
    };
    const windResult = impactFor(wind);
    const baseline = impactFor(null);
    expect(windResult.impact.supported).toBe(false);
    expect(windResult.impact.changed).toBe(false);
    expect(windResult.impact.note).toContain("no electrical model yet");
    expect(windResult.impact.environmental.note).toContain("no wind-generation model");
    expect(windResult.impact.after).toEqual(baseline.impact.after);
    expect(windResult.impact.lineChanges).toEqual([]);
    expect(windResult.impact.generationChanges).toEqual([]);

    const transformer = {
      id: "transformer",
      kind: "scenario" as const,
      name: "Transformer overload",
      fields: { type: "Transformer overload", intensity: "100" },
    };
    const transformerResult = impactFor(transformer);
    expect(transformerResult.impact.supported).toBe(false);
    expect(transformerResult.impact.changed).toBe(false);
    expect(transformerResult.impact.after).toEqual(baseline.impact.after);
  });

  it("drives duration energy from the scenario duration while the power snapshot stays hourly", () => {
    const heat = scenario("heat");
    const model = deriveGridScenario(all, heat);
    const impact = summarizeScenarioImpact(model, heat);
    expect(impact.after.demandMw).toBeCloseTo(229.5, 6);
    expect(impact.after.unservedMw).toBeCloseTo(0, 6);
    expect(impact.simulation.durationHours).toBe(6);
    expect(impact.simulation.stepCount).toBe(6);
    expect(impact.simulation.before.demandMwh).toBeCloseTo(170 * 6, 6);
    expect(impact.simulation.after.demandMwh).toBeCloseTo(229.5 * 6, 6);
    expect(impact.simulation.before.unservedMwh).toBeCloseTo(0, 6);
    expect(impact.simulation.after.unservedMwh).toBeGreaterThan(0);
    expect(impact.simulation.maxUnservedMwAfter).toBeGreaterThan(0);
    expect(impact.simulation.converged).toBe(true);
    const socs = model.simulation.steps.map((step) => step.batterySocPct["sample-asset-battery"]);
    expect(socs[5]).toBeLessThan(socs[0] as number);
    expect(socs[5]).toBeGreaterThanOrEqual(10 - 1e-6);

    const longer = summarizeScenarioImpact(
      deriveGridScenario(all, { ...heat, fields: { ...heat.fields, duration: "12" } }),
      { ...heat, fields: { ...heat.fields, duration: "12" } },
    );
    expect(longer.simulation.durationHours).toBe(12);
    expect(longer.simulation.after.demandMwh).toBeCloseTo(229.5 * 12, 6);
    expect(longer.simulation.after.unservedMwh).toBeGreaterThan(
      impact.simulation.after.unservedMwh,
    );
    expect(longer.after.unservedMw).toBeCloseTo(impact.after.unservedMw, 6);
  });

  it("uses configured time steps and surfaces unresolved scope validation in impact and simulation", () => {
    const heat = scenario("heat");
    const stepped = deriveGridScenario(all, heat, { timeStepHours: 2 });
    expect(stepped.simulation.steps).toHaveLength(3);
    expect(stepped.simulation.timeStepHours).toBe(2);
    expect(stepped.simulation.totals.demandMwh).toBeCloseTo(229.5 * 6, 6);

    const missing = {
      id: "missing-target",
      kind: "scenario" as const,
      name: "Missing target",
      fields: {
        type: "Generator outage",
        scope: "asset:does-not-exist",
        duration: "3",
        intensity: "100",
      },
    };
    const model = deriveGridScenario(all, missing);
    const impact = summarizeScenarioImpact(model, missing);
    expect(model.applied.changed).toBe(false);
    expect(impact.validationIssue).toContain("not found");
    expect(
      model.simulation.validationIssues.some((issue) => issue.code === "scenario-validation"),
    ).toBe(true);
    expect(model.simulation.totals.demandMwh).toBeCloseTo(170 * 3, 6);
    expect(model.baselineSimulation.totals.demandMwh).toBeCloseTo(170 * 3, 6);
    expect(model.simulation.totals.unservedMwh).toBeCloseTo(0, 6);
  });
});
