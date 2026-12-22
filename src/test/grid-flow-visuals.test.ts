import { describe, expect, it } from "vitest";
import { applyScenario, solveFlow } from "@/data/grid-flow";
import {
  FLOW_ANIMATION_BASE_SECONDS,
  gridLinePresentation,
  gridVisualState,
  orientedFlowEndpoints,
} from "@/data/grid-visuals";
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
  id: "scenario",
  kind: "scenario",
  name: type,
  fields: { type, ...fields },
});

function solveVisuals(entries: WorkspaceEntry[], active: WorkspaceEntry | null = null) {
  const applied = applyScenario(entries, active);
  const flow = solveFlow(applied.entries);
  const assets = entries.filter((entry) => entry.kind === "asset");
  const connections = entries.filter((entry) => entry.kind === "connection");
  const visual = gridVisualState(assets, connections, applied.entries, flow);
  return { applied, flow, visual };
}

function singleLine(loadMw: number, ratingMw = 10, reverse = false) {
  const grid = [
    asset("gen", "Generation", { capacityMw: "20" }),
    asset("load", "Residential", { loadMw: String(loadMw) }),
    reverse
      ? conn("line", "load", "gen", { ratingMw: String(ratingMw), lengthKm: "2" })
      : conn("line", "gen", "load", { ratingMw: String(ratingMw), lengthKm: "2" }),
  ];
  return { grid, ...solveVisuals(grid) };
}

describe("calculated power-flow visualization", () => {
  it("takes every line's flow, rating, loading and status directly from the solver", () => {
    const { flow, visual } = singleLine(6, 10);
    const branch = flow.branches[0];
    const line = visual.lines["line"];
    expect(branch?.flowMw).toBeCloseTo(6, 6);
    expect(line).toBeDefined();
    expect(line?.flowMw).toBe(branch?.flowMw);
    expect(line?.magnitudeMw).toBeCloseTo(6, 6);
    expect(line?.ratingMw).toBe(10);
    expect(line?.loadingPct).toBe(branch?.loadingPct);
    expect(line?.loadingPct).toBeCloseTo(60, 6);
    expect(line?.status).toBe("ok");
    expect(line?.strokeWidth).toBeCloseTo(3.5, 6);
    expect(line?.hasFlow).toBe(true);
    expect(line?.direction).toBe("forward");
    expect(line?.flowFromId).toBe("gen");
    expect(line?.flowToId).toBe("load");
    expect(line?.animationDurationSec).toBeCloseTo(
      FLOW_ANIMATION_BASE_SECONDS / (1 + 2 * (6 / 106)),
      1,
    );
  });

  it("reverses the visual direction when the calculated flow reverses", () => {
    const forward = singleLine(6, 10, false);
    const reverse = singleLine(6, 10, true);
    expect(forward.flow.branches[0]?.flowMw).toBeCloseTo(6, 6);
    expect(reverse.flow.branches[0]?.flowMw).toBeCloseTo(-6, 6);

    const forwardLine = forward.visual.lines["line"];
    const reverseLine = reverse.visual.lines["line"];
    expect(forwardLine?.direction).toBe("forward");
    expect(reverseLine?.direction).toBe("reverse");
    expect(forwardLine?.flowFromId).toBe("gen");
    expect(forwardLine?.flowToId).toBe("load");
    expect(reverseLine?.flowFromId).toBe("gen");
    expect(reverseLine?.flowToId).toBe("load");
    expect(reverseLine?.magnitudeMw).toBeCloseTo(6, 6);
    expect(reverseLine?.animationDurationSec).toBe(forwardLine?.animationDurationSec);

    const from = { x: 0, y: 0 };
    const to = { x: 10, y: 0 };
    expect(orientedFlowEndpoints(forwardLine!, from, to)).toEqual({ start: from, end: to });
    expect(orientedFlowEndpoints(reverseLine!, from, to)).toEqual({ start: to, end: from });
  });

  it("updates visual magnitude and speed when calculated flow magnitude changes", () => {
    const low = singleLine(5, 20).visual.lines["line"];
    const high = singleLine(10, 20).visual.lines["line"];
    expect(low?.magnitudeMw).toBeCloseTo(5, 6);
    expect(high?.magnitudeMw).toBeCloseTo(10, 6);
    expect(high?.animationSpeed ?? 0).toBeGreaterThan(low?.animationSpeed ?? 0);
    expect(high?.animationDurationSec ?? Infinity).toBeLessThan(
      low?.animationDurationSec ?? Infinity,
    );
    expect(high?.animationDurationSec).toBeCloseTo(6.77, 2);
    expect(low?.animationDurationSec).toBeCloseTo(7.3, 2);
    expect(high?.strokeWidth ?? 0).toBeGreaterThan(low?.strokeWidth ?? 0);
  });

  it("does not animate or display power movement on a zero-flow line", () => {
    const { flow, visual } = singleLine(0, 10);
    expect(flow.branches[0]?.flowMw).toBe(0);
    expect(flow.branches[0]?.loadingPct).toBe(0);
    const line = visual.lines["line"];
    expect(line?.status).toBe("ok");
    expect(line?.hasFlow).toBe(false);
    expect(line?.direction).toBe("none");
    expect(line?.magnitudeMw).toBe(0);
    expect(line?.flowFromId).toBeNull();
    expect(line?.flowToId).toBeNull();
    expect(line?.animationSpeed).toBe(0);
    expect(line?.animationDurationSec).toBeNull();
    expect(gridLinePresentation(line!).animated).toBe(false);
    expect(gridLinePresentation(line!).effect).toBe("no-flow");
  });

  it("marks an outage as out of service and recalculates rerouted line flows", () => {
    const grid = [
      asset("g", "Generation", { capacityMw: "20" }),
      asset("m", "Substation"),
      asset("h", "Residential", { loadMw: "6" }),
      conn("direct", "g", "h", { ratingMw: "10", lengthKm: "1" }),
      conn("g-m", "g", "m", { ratingMw: "10", lengthKm: "1" }),
      conn("m-h", "m", "h", { ratingMw: "10", lengthKm: "1" }),
    ];
    const baseline = solveVisuals(grid);
    expect(baseline.visual.lines["direct"]?.flowMw).toBeCloseTo(4, 6);
    expect(baseline.visual.lines["g-m"]?.flowMw).toBeCloseTo(2, 6);
    expect(baseline.visual.lines["m-h"]?.flowMw).toBeCloseTo(2, 6);

    const outage = solveVisuals(
      grid,
      scenario("Transmission line outage", { scope: "direct", intensity: "100" }),
    );
    expect(outage.flow.unservedLoadMw).toBeCloseTo(0, 6);
    expect(outage.flow.branches.map((branch) => branch.id).sort()).toEqual(["g-m", "m-h"]);
    const removed = outage.visual.lines["direct"];
    expect(removed?.inService).toBe(false);
    expect(removed?.status).toBe("outage");
    expect(removed?.flowMw).toBe(0);
    expect(removed?.hasFlow).toBe(false);
    expect(removed?.direction).toBe("none");
    expect(removed?.animationDurationSec).toBeNull();
    expect(removed?.strokeWidth).toBe(1.5);
    expect(gridLinePresentation(removed!)).toMatchObject({
      tone: "muted",
      effect: "outage",
      animated: false,
      opacity: 0.35,
    });

    const rerouted = outage.visual.lines["g-m"];
    expect(rerouted?.flowMw).toBeCloseTo(6, 6);
    expect(rerouted?.magnitudeMw).toBeCloseTo(6, 6);
    expect(rerouted?.loadingPct).toBeCloseTo(60, 6);
    expect(rerouted?.status).toBe("ok");
    expect(rerouted?.animationDurationSec ?? Infinity).toBeLessThan(
      baseline.visual.lines["g-m"]?.animationDurationSec ?? 0,
    );
    expect(outage.visual.nodes["h"]?.status).not.toBe("unserved");
  });

  it("updates heat-wave flows and speeds, then restores the baseline on reset", () => {
    const grid = [
      asset("g", "Generation", { capacityMw: "20" }),
      asset("m", "Substation"),
      asset("h", "Residential", { loadMw: "6" }),
      conn("direct", "g", "h", { ratingMw: "10", lengthKm: "1" }),
      conn("g-m", "g", "m", { ratingMw: "10", lengthKm: "1" }),
      conn("m-h", "m", "h", { ratingMw: "10", lengthKm: "1" }),
    ];
    const baseline = solveVisuals(grid);
    const heatScenario = scenario("Heat wave", { intensity: "50", scope: "All areas" });
    const heat = solveVisuals(grid, heatScenario);
    expect(heat.flow.totalLoadMw).toBeCloseTo(9, 6);
    expect(heat.visual.lines["direct"]?.flowMw).toBeCloseTo(6, 6);
    expect(heat.visual.lines["g-m"]?.flowMw).toBeCloseTo(3, 6);
    expect(heat.visual.lines["m-h"]?.flowMw).toBeCloseTo(3, 6);
    expect(heat.visual.lines["direct"]?.animationDurationSec ?? Infinity).toBeLessThan(
      baseline.visual.lines["direct"]?.animationDurationSec ?? 0,
    );
    expect(heat.visual.lines["direct"]?.strokeWidth ?? 0).toBeGreaterThan(
      baseline.visual.lines["direct"]?.strokeWidth ?? 0,
    );

    const reset = solveVisuals(grid, null);
    expect(reset.visual).toEqual(baseline.visual);
    expect(reset.flow.totalLoadMw).toBeCloseTo(6, 6);
  });

  it("shows zero flow on an intact line after a generator outage", () => {
    const grid = [
      asset("g1", "Generation", { capacityMw: "10" }),
      asset("g2", "Generation", { capacityMw: "10" }),
      asset("h", "Residential", { loadMw: "12" }),
      conn("a", "g1", "h", { ratingMw: "15" }),
      conn("b", "g2", "h", { ratingMw: "15" }),
    ];
    const baseline = solveVisuals(grid);
    expect(baseline.visual.lines["a"]?.flowMw).toBeCloseTo(6, 6);
    expect(baseline.visual.lines["b"]?.flowMw).toBeCloseTo(6, 6);

    const outage = solveVisuals(
      grid,
      scenario("Generator outage", { scope: "g1", intensity: "100" }),
    );
    expect(outage.flow.servedLoadMw).toBeCloseTo(10, 6);
    expect(outage.flow.unservedLoadMw).toBeCloseTo(2, 6);
    expect(outage.visual.lines["a"]?.flowMw).toBe(0);
    expect(outage.visual.lines["a"]?.status).toBe("ok");
    expect(outage.visual.lines["a"]?.hasFlow).toBe(false);
    expect(outage.visual.lines["a"]?.animationDurationSec).toBeNull();
    expect(outage.visual.lines["b"]?.flowMw).toBeCloseTo(10, 6);
    expect(outage.visual.lines["b"]?.animationDurationSec ?? Infinity).toBeLessThan(
      baseline.visual.lines["b"]?.animationDurationSec ?? 0,
    );
    expect(outage.visual.nodes["h"]?.status).toBe("unserved");
  });

  it("keeps 2D and 3D inputs consistent through shared presentation metadata", () => {
    const grid = [
      asset("g", "Generation", { capacityMw: "20" }),
      asset("h", "Residential", { loadMw: "6" }),
      conn("line", "h", "g", { ratingMw: "5", lengthKm: "1" }),
    ];
    const { flow, visual } = solveVisuals(grid);
    const line = visual.lines["line"];
    expect(line).toBeDefined();
    expect(line?.flowMw).toBeCloseTo(flow.branches[0]?.flowMw ?? NaN, 6);
    expect(line?.direction).toBe("reverse");
    expect(line?.flowFromId).toBe("g");
    expect(line?.flowToId).toBe("h");
    expect(line?.loadingPct).toBeCloseTo(120, 6);
    expect(line?.status).toBe("overload");
    expect(line?.strokeWidth).toBeCloseTo(5, 6);
    expect(gridLinePresentation(line!)).toEqual({
      tone: "destructive",
      effect: "flow",
      animated: true,
      opacity: 1,
    });
    expect(line?.animationDurationSec).toBeGreaterThan(0);
  });

  it("does not invent electrical changes for an unsupported wind scenario", () => {
    const grid = [
      asset("g", "Generation", { capacityMw: "10" }),
      asset("h", "Residential", { loadMw: "6" }),
      conn("line", "g", "h", { ratingMw: "10" }),
    ];
    const baseline = solveVisuals(grid);
    const wind = solveVisuals(
      grid,
      scenario("Wind exposure", { intensity: "100", scope: "All areas" }),
    );
    expect(wind.applied.changed).toBe(false);
    expect(wind.flow.branches[0]?.flowMw).toBeCloseTo(6, 6);
    expect(wind.visual).toEqual(baseline.visual);
  });
});
