import { describe, expect, it } from "vitest";
import {
  buildingHeight,
  clipFeatures,
  parseOsm,
  projectPoint,
  locationScenarios,
  type CityDataset,
} from "@/data/city";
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
        maxTemperature: 28.5,
        maxWind: 18.2,
        rainTotal: 3,
      },
      sources: [],
      loadedAt: "2026-11-27",
      osmTimestamp: "",
    };
    const scenarios = locationScenarios(data);
    expect(scenarios).toHaveLength(3);
    expect(scenarios[0]?.reason).toContain("28.5°C");
    expect(scenarios[1]?.reason).toContain("18.2 km/h");
    expect(scenarios[2]?.reason).toContain("3.0 mm");
  });
});
