import type { CityWeather } from "./city";
import type { WorkspaceEntry } from "./workspace";

export type DisplayWeather = {
  temperature: number | null;
  wind: number | null;
  temperatureModeled: boolean;
  windModeled: boolean;
};

/** Intensity scales the documented maximum adjustment linearly from 0 to 100%. */
export function cityWeatherScenario(
  baseline: CityWeather | null,
  scenario: WorkspaceEntry | undefined,
): DisplayWeather {
  const result: DisplayWeather = {
    temperature: baseline?.temperature ?? null,
    wind: baseline?.wind ?? null,
    temperatureModeled: false,
    windModeled: false,
  };
  const type = scenario?.fields["type"];
  const intensityRaw = Number(scenario?.fields["intensity"]);
  if (!scenario || !Number.isFinite(intensityRaw) || scenario.fields["intensity"]?.trim() === "")
    return result;
  const intensity = Math.max(0, Math.min(100, intensityRaw)) / 100;
  if (baseline?.temperature !== null && baseline?.temperature !== undefined) {
    if (type === "Heat wave") {
      result.temperature = baseline.temperature + 10 * intensity;
      result.temperatureModeled = true;
    } else if (type === "Cool wave") {
      result.temperature = baseline.temperature - 10 * intensity;
      result.temperatureModeled = true;
    }
  }
  if (baseline?.wind !== null && baseline?.wind !== undefined && type === "Wind exposure") {
    result.wind = baseline.wind + 40 * intensity;
    result.windModeled = true;
  }
  return result;
}
