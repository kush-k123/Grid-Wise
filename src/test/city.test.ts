import { describe, expect, it } from "vitest";
import {
  buildingHeight,
  clipFeatures,
  parseOsm,
  projectPoint,
  locationScenarios,
  type CityDataset,
  type CityWeather,
} from "@/data/city";
const weather: CityWeather = {
  time: "2026-11-27",
  temperature: 23,
  wind: 9,
  precipitation: 0,
  maxTemperature: 35.5,
  maxWind: 45.2,
  rainTotal: 12,
};
const cityWithWeather = (value: CityWeather | null): CityDataset => ({
  city: { id: 1, name: "Austin", country: "US", region: "Texas", latitude: 30, longitude: -97 },
  center: { lat: 30, lon: -97 },
  radius: 600,
  features: [],
  weather: value,
  sources: [],
  loadedAt: "2026-11-27",
  osmTimestamp: "",
});
describe("Geographic city views", () => {
  it("clips mapped streets to the selected neighborhood without inventing segments", () => {
    const feature = parseOsm([
      {
        type: "way",
        id: 10,
        tags: { highway: "residential" },
        geometry: [
          { lat: 30, lon: -97.02 },
          { lat: 30, lon: -96.98 },
        ],
      },
    ]);
    const clipped = clipFeatures(feature, { lat: 30, lon: -97 }, 600);
    expect(clipped).toHaveLength(1);
    for (const p of clipped[0]?.points ?? []) {
      const [x, y] = projectPoint(p, { lat: 30, lon: -97 });
      expect(Math.abs(x)).toBeLessThanOrEqual(600.01);
      expect(Math.abs(y)).toBeLessThanOrEqual(600.01);
    }
  });
  it("clips a concave multipart footprint under its stable OSM id", () => {
    const [building] = parseOsm([
      {
        type: "way",
        id: 71,
        tags: { building: "commercial" },
        // Two lobes are joined south of the clip box, so clipping yields two parts.
        geometry: [
          { lat: 29.998, lon: -97.002 },
          { lat: 29.998, lon: -96.998 },
          { lat: 30.002, lon: -96.998 },
          { lat: 30.002, lon: -97.001 },
          { lat: 29.9995, lon: -97.001 },
          { lat: 29.9995, lon: -96.999 },
          { lat: 30.002, lon: -96.999 },
          { lat: 30.002, lon: -97.002 },
          { lat: 29.998, lon: -97.002 },
        ],
      },
    ]);
    const clipped = clipFeatures(building ? [building] : [], { lat: 30, lon: -97 }, 100);
    expect(clipped.length).toBeGreaterThan(0);
    expect(clipped.every((feature) => feature.id === "way/71")).toBe(true);
  });
  it("uses the same geographic projection for both diagrams", () => {
    expect(projectPoint({ lat: 30, lon: -97 }, { lat: 30, lon: -97 })).toEqual([0, -0]);
    const [east, north] = projectPoint({ lat: 30.001, lon: -96.999 }, { lat: 30, lon: -97 });
    expect(east).toBeCloseTo(96.4059, 3);
    expect(north).toBeCloseTo(-111.32, 3);
  });
  it("preserves real building footprints rather than inventing city blocks", () => {
    const features = parseOsm([
      { type: "node", id: 1, lat: 30, lon: -97 },
      { type: "node", id: 2, lat: 30.001, lon: -97 },
      { type: "node", id: 3, lat: 30, lon: -96.999 },
      { type: "way", id: 4, nodes: [1, 2, 3, 1], tags: { building: "house", height: "7.5" } },
    ]);
    expect(features[0]?.points).toEqual([
      { lat: 30, lon: -97 },
      { lat: 30.001, lon: -97 },
      { lat: 30, lon: -96.999 },
      { lat: 30, lon: -97 },
    ]);
    expect(features[0]?.height).toBe(7.5);
    expect(features[0]?.heightEstimated).toBe(false);
  });
  it("labels missing heights as estimates", () => {
    expect(buildingHeight({ building: "house" })).toEqual({ height: 6, heightEstimated: true });
    expect(buildingHeight({ "building:levels": "4" })).toEqual({
      height: 12,
      heightEstimated: true,
    });
  });
  it("converts tagged heights in feet and treats unreadable heights as estimates", () => {
    const feet = buildingHeight({ height: "40 ft" });
    expect(feet.heightEstimated).toBe(false);
    expect(feet.height).toBeCloseTo(12.19, 2);
    expect(buildingHeight({ height: "12 m" })).toEqual({ height: 12, heightEstimated: false });
    expect(buildingHeight({ height: "12" })).toEqual({ height: 12, heightEstimated: false });
    expect(buildingHeight({ height: "garbage" })).toEqual({ height: 9, heightEstimated: true });
    expect(buildingHeight({ height: "0" })).toEqual({ height: 9, heightEstimated: true });
  });
  it("never invents power infrastructure from buildings", () => {
    expect(
      parseOsm([{ type: "node", id: 1, lat: 30, lon: -97, tags: { building: "house" } }]).some(
        (f) => f.kind === "power",
      ),
    ).toBe(false);
  });
  it("grounds location scenarios in the selected forecast without generating results", () => {
    const data: CityDataset = {
      city: { id: 1, name: "Austin", country: "US", region: "Texas", latitude: 30, longitude: -97 },
      center: { lat: 30, lon: -97 },
      radius: 600,
      features: [],
      weather: {
        time: "2026-11-27",
        temperature: 23,
        wind: 9,
        precipitation: 0,
        maxTemperature: 35.5,
        maxWind: 45.2,
        rainTotal: 12,
      },
      sources: [],
      loadedAt: "2026-11-27",
      osmTimestamp: "",
    };
    const scenarios = locationScenarios(data);
    expect(scenarios).toHaveLength(3);
    expect(scenarios[0]?.reason).toContain("35.5°C");
    expect(scenarios[1]?.reason).toContain("45.2 km/h");
    expect(scenarios[2]?.reason).toContain("12.0 mm");
  });
  it("omits weather scenarios when the forecast is mild", () => {
    expect(
      locationScenarios(
        cityWithWeather({ ...weather, maxTemperature: 20, maxWind: 15, rainTotal: 2 }),
      ),
    ).toHaveLength(0);
  });
  it("suggests cooling demand only when the forecast high meets the heat threshold", () => {
    const scenarios = locationScenarios(
      cityWithWeather({ ...weather, maxTemperature: 35, maxWind: 15, rainTotal: 2 }),
    );
    expect(scenarios.map((s) => s.name)).toEqual(["Cooling demand"]);
  });
  it("omits weather scenarios and does not throw when forecast values are null", () => {
    expect(() =>
      locationScenarios(
        cityWithWeather({ ...weather, maxTemperature: null, maxWind: null, rainTotal: null }),
      ),
    ).not.toThrow();
    expect(
      locationScenarios(
        cityWithWeather({ ...weather, maxTemperature: null, maxWind: null, rainTotal: null }),
      ),
    ).toHaveLength(0);
  });
});
