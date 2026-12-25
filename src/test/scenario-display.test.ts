import { describe, expect, it } from "vitest";
import { scenarioDisplay, cityScenarios, selectedCityScenario } from "@/data/scenario-display";
import type { IllustrativeFlow } from "@/data/power-network";
import type { WorkspaceEntry } from "@/data/workspace";
const flow: IllustrativeFlow = {
  source: [0, 0],
  sourceFeature: undefined,
  homes: [],
  mappedBuildings: 4,
  paths: Array.from({ length: 4 }, (_, i) => ({
    id: String(i),
    points: [
      [0, 0],
      [0, 10],
      [10, 10],
    ],
  })),
};
const scenario = (type: string, intensity = "50"): WorkspaceEntry => ({
  id: "s",
  kind: "scenario",
  name: "Test",
  fields: { type, intensity, cityId: "1" },
});
describe("Active diagram scenarios", () => {
  it("retains highlighted outage traces even when baseline paths are hidden", () => {
    const display = scenarioDisplay(flow, scenario("Generator outage", "50"));
    expect(display.flow.scenarioOverlay?.kind).toBe("outage");
    expect(display.flow.scenarioOverlay?.paths).toHaveLength(2);
    expect(display.flow.paths).toHaveLength(2);
    expect(
      scenarioDisplay(flow, scenario("Generator outage", "0")).flow.scenarioOverlay,
    ).toBeUndefined();
    expect(scenarioDisplay(flow, undefined).flow.scenarioOverlay).toBeUndefined();
  });
  it.each([
    ["Heat wave", "demand"],
    ["Increased solar generation", "solar"],
    ["Battery deployment", "storage"],
  ])("provides a distinct map highlight for %s", (type, kind) => {
    const overlay = scenarioDisplay(flow, scenario(type)).flow.scenarioOverlay;
    expect(overlay?.kind).toBe(kind);
    expect(overlay?.paths).toHaveLength(2);
  });
  it("switches the map effect immediately to the clicked scenario without accumulating effects", () => {
    const outage = { ...scenario("Generator outage", "100"), id: "outage" };
    const solar = { ...scenario("Increased solar generation", "100"), id: "solar" };
    const entries = [outage, solar];
    expect(
      scenarioDisplay(flow, selectedCityScenario(entries, 1, "outage")).flow.paths,
    ).toHaveLength(0);
    const switched = scenarioDisplay(flow, selectedCityScenario(entries, 1, "solar"));
    expect(switched.flow.paths).toHaveLength(4);
    expect(switched.flow.paths[0]?.points[0]).toEqual([10, 10]);
    expect(scenarioDisplay(flow, selectedCityScenario(entries, 1, null)).flow.paths).toEqual(
      flow.paths,
    );
  });
  it("restores baseline when the clicked scenario is deleted or belongs to another city", () => {
    expect(selectedCityScenario([], 1, "s")).toBeUndefined();
    expect(selectedCityScenario([scenario("Heat wave")], 2, "s")).toBeUndefined();
  });
  it.each(["Generator outage", "Transmission line outage", "Battery outage"])(
    "%s disables paths at the chosen visual intensity",
    (type) => {
      expect(scenarioDisplay(flow, scenario(type)).flow.paths).toHaveLength(2);
      expect(scenarioDisplay(flow, scenario(type, "100")).flow.paths).toHaveLength(0);
    },
  );
  it("highlights transformer overload without depicting an outage", () => {
    const display = scenarioDisplay(flow, scenario("Transformer overload"));
    expect(display.flow.scenarioOverlay?.kind).toBe("overload");
    expect(display.flow.paths).toEqual(flow.paths);
    expect(display.description).toContain("no calculated electrical model");
  });
  it.each(["Heat wave", "Demand surge", "Increased EV adoption"])(
    "%s changes marker animation without inventing load",
    (type) => {
      expect(scenarioDisplay(flow, scenario(type)).flow.animationSpeed).toBe(2);
    },
  );
  it("solar reverses the selected share of paths", () => {
    expect(
      scenarioDisplay(flow, scenario("Increased solar generation")).flow.paths[0]?.points[0],
    ).toEqual([10, 10]);
  });
  it("battery deployment replaces selected paths with local conceptual paths", () => {
    expect(scenarioDisplay(flow, scenario("Battery deployment")).flow.paths[0]?.points[0]).toEqual([
      -15, -15,
    ]);
  });
  it("clearing or deleting an active scenario restores baseline", () => {
    expect(scenarioDisplay(flow, undefined).flow.paths).toEqual(flow.paths);
    expect(cityScenarios([scenario("Heat wave")], 2)).toEqual([]);
  });
  it("lists a global scenario in each city", () => {
    const global = {
      ...scenario("Heat wave"),
      fields: { ...scenario("Heat wave").fields, global: "true", scope: "all" },
    };
    expect(cityScenarios([global], 1)).toEqual([global]);
    expect(selectedCityScenario([global], 2, global.id)).toEqual(global);
  });
  it("intensity edits update the effect and clamp out-of-range values", () => {
    expect(scenarioDisplay(flow, scenario("Generator outage", "25")).disabled).toBe(1);
    expect(scenarioDisplay(flow, scenario("Generator outage", "200")).disabled).toBe(4);
    expect(scenarioDisplay(flow, scenario("Generator outage", "0")).disabled).toBe(0);
  });
});
const ring: IllustrativeFlow = {
  source: [0, 0],
  sourceFeature: undefined,
  homes: [],
  mappedBuildings: 12,
  paths: Array.from({ length: 12 }, (_, i) => {
    const a = (i * Math.PI) / 6;
    return {
      id: String(i),
      points: [
        [0, 0],
        [100 * Math.cos(a), 100 * Math.sin(a)],
      ] as [number, number][],
    };
  }),
};
const scoped = (
  type: string,
  scope: string,
  extra: Record<string, string> = {},
): WorkspaceEntry => ({
  id: "s",
  kind: "scenario",
  name: "Test",
  fields: { type, intensity: "25", cityId: "1", scope, ...extra },
});
describe("Scenario scope and duration", () => {
  it.each([
    ["north side", ["8", "9", "10"]],
    ["South", ["2", "3", "4"]],
    ["west", ["5", "6", "7"]],
    ["northeast", ["0", "10", "11"]],
    ["", ["0", "1", "11"]],
  ])("outage with scope %s removes the nearest paths", (scope, expected) => {
    const kept = scenarioDisplay(ring, scoped("Generator outage", scope)).flow.paths.map(
      (p) => p.id,
    );
    const removed = ring.paths
      .map((p) => p.id)
      .filter((id) => !kept.includes(id))
      .sort((a, b) => Number(a) - Number(b));
    expect(removed).toEqual(expected);
  });
  it("solar with a scope reverses only the paths in that region", () => {
    const paths = scenarioDisplay(ring, scoped("Increased solar generation", "west")).flow.paths;
    const reversed = paths.filter(
      (p, i) =>
        p.points[0]?.[0] === ring.paths[i]?.points.at(-1)?.[0] &&
        p.points[0]?.[1] === ring.paths[i]?.points.at(-1)?.[1],
    );
    expect(reversed.map((p) => p.id).sort((a, b) => Number(a) - Number(b))).toEqual([
      "5",
      "6",
      "7",
    ]);
  });
  it("duration is reported as a label only", () => {
    const description = scenarioDisplay(
      ring,
      scoped("Generator outage", "west", { duration: "6" }),
    ).description;
    expect(description).toContain("6 h");
    expect(description).toContain("label only");
  });
});
