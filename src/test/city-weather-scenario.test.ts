import { describe, expect, it } from "vitest";
import { cityWeatherScenario } from "@/data/city-weather-scenario";
import type { CityWeather } from "@/data/city";
import type { WorkspaceEntry } from "@/data/workspace";

const baseline: CityWeather = {
  time: "2026-12-22",
  temperature: 20,
  wind: 10,
  precipitation: 0,
  maxTemperature: null,
  maxWind: null,
  rainTotal: null,
};
const scenario = (type: string, intensity: string): WorkspaceEntry => ({
  id: `${type}-${intensity}`,
  kind: "scenario",
  name: type,
  fields: { type, intensity },
});

describe("city weather scenario display", () => {
  it("models heat, cool and wind adjustments from public weather baselines", () => {
    expect(cityWeatherScenario(baseline, scenario("Heat wave", "50"))).toMatchObject({
      temperature: 25,
      wind: 10,
      temperatureModeled: true,
      windModeled: false,
    });
    expect(cityWeatherScenario(baseline, scenario("Cool wave", "50")).temperature).toBe(15);
    expect(cityWeatherScenario(baseline, scenario("Wind exposure", "25"))).toMatchObject({
      temperature: 20,
      wind: 20,
      temperatureModeled: false,
      windModeled: true,
    });
  });

  it("updates immediately for scenario switches and edits, and restores baseline when cleared", () => {
    const heat = scenario("Heat wave", "20");
    expect(cityWeatherScenario(baseline, heat).temperature).toBe(22);
    expect(
      cityWeatherScenario(baseline, { ...heat, fields: { ...heat.fields, intensity: "80" } })
        .temperature,
    ).toBe(28);
    expect(cityWeatherScenario(baseline, scenario("Cool wave", "50")).temperature).toBe(15);
    expect(cityWeatherScenario(baseline, undefined)).toMatchObject({
      temperature: 20,
      wind: 10,
      temperatureModeled: false,
      windModeled: false,
    });
  });

  it("leaves public readings unchanged when intensity is missing", () => {
    expect(cityWeatherScenario(baseline, scenario("Heat wave", ""))).toMatchObject({
      temperature: 20,
      wind: 10,
      temperatureModeled: false,
    });
  });
});
