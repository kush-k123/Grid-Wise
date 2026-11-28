import { describe, expect, it } from "vitest";
import { scenarioDisplay, cityScenarios, selectedCityScenario } from "@/data/scenario-display";
import type { IllustrativeFlow } from "@/data/power-network";
import type { WorkspaceEntry } from "@/data/workspace";
const flow: IllustrativeFlow = { source: [0, 0], sourceFeature: undefined, homes: [], paths: Array.from({ length: 4 }, (_, i) => ({ id: String(i), points: [[0, 0], [0, 10], [10, 10]] })) };
const scenario = (type: string, intensity = "50"): WorkspaceEntry => ({ id: "s", kind: "scenario", name: "Test", fields: { type, intensity, cityId: "1" } });
describe("Active diagram scenarios", () => {
  it("switches the map effect immediately to the clicked scenario without accumulating effects", () => {
    const outage = { ...scenario("Generator outage", "100"), id: "outage" };
    const solar = { ...scenario("Increased solar generation", "100"), id: "solar" };
    const entries = [outage, solar];
    expect(scenarioDisplay(flow, selectedCityScenario(entries, 1, "outage")).flow.paths).toHaveLength(0);
    const switched = scenarioDisplay(flow, selectedCityScenario(entries, 1, "solar"));
    expect(switched.flow.paths).toHaveLength(4);
    expect(switched.flow.paths[0]?.points[0]).toEqual([10, 10]);
    expect(scenarioDisplay(flow, selectedCityScenario(entries, 1, null)).flow.paths).toEqual(flow.paths);
  });
  it("restores baseline when the clicked scenario is deleted or belongs to another city", () => {
    expect(selectedCityScenario([], 1, "s")).toBeUndefined();
    expect(selectedCityScenario([scenario("Heat wave")], 2, "s")).toBeUndefined();
  });
  it.each(["Generator outage", "Transmission line outage", "Transformer overload"])("%s disables paths at the chosen visual intensity", (type) => {
    expect(scenarioDisplay(flow, scenario(type)).flow.paths).toHaveLength(2);
    expect(scenarioDisplay(flow, scenario(type, "100")).flow.paths).toHaveLength(0);
  });
  it.each(["Heat wave", "Demand surge", "Increased EV adoption"])("%s changes marker animation without inventing load", (type) => {
    expect(scenarioDisplay(flow, scenario(type)).flow.animationSpeed).toBe(2);
  });
  it("solar reverses the selected share of paths", () => {
    expect(scenarioDisplay(flow, scenario("Increased solar generation")).flow.paths[0]?.points[0]).toEqual([10, 10]);
  });
  it("battery deployment replaces selected paths with local conceptual paths", () => {
    expect(scenarioDisplay(flow, scenario("Battery deployment")).flow.paths[0]?.points[0]).toEqual([-15, -15]);
  });
  it("clearing or deleting an active scenario restores baseline", () => {
    expect(scenarioDisplay(flow, undefined).flow.paths).toEqual(flow.paths);
    expect(cityScenarios([scenario("Heat wave")], 2)).toEqual([]);
  });
  it("intensity edits update the effect and clamp out-of-range values", () => {
    expect(scenarioDisplay(flow, scenario("Generator outage", "25")).disabled).toBe(1);
    expect(scenarioDisplay(flow, scenario("Generator outage", "200")).disabled).toBe(4);
    expect(scenarioDisplay(flow, scenario("Generator outage", "0")).disabled).toBe(0);
  });
});