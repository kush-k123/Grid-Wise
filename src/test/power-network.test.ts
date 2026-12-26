import { describe, expect, it } from "vitest";
import {
  mappedOperators,
  operatorMatches,
  powerDetails,
  illustrativeFlow,
  providerSource,
} from "@/data/power-network";
import type { CityFeature, CityDataset } from "@/data/city";
const asset = (tags: Record<string, string>, kind: CityFeature["kind"] = "power"): CityFeature => ({
  id: "node/1",
  name: "Asset",
  kind,
  tags,
  points: [{ lat: 30, lon: -97 }],
  height: 6,
  heightEstimated: true,
});
describe("Mapped electricity provider context", () => {
  const providerData = (features: CityFeature[]): CityDataset => ({
    city: { id: 1, name: "Austin", country: "US", region: "Texas", latitude: 30, longitude: -97 },
    center: { lat: 30, lon: -97 },
    radius: 600,
    features,
    weather: null,
    sources: [],
    loadedAt: "",
    osmTimestamp: "",
  });
  it("offers only provider names from the selected city dataset", () => {
    const austin = providerData([asset({ operator: "Austin Energy" })]);
    const otherCity = providerData([asset({ operator: "Other City Utility" })]);
    expect(mappedOperators(austin.features)).toEqual(["Austin Energy"]);
    expect(mappedOperators(otherCity.features)).toEqual(["Other City Utility"]);
  });
  it("choosing a provider uses its mapped source rather than another operator's source", () => {
    const data = providerData([
      asset({ power: "substation", operator: "Other Utility" }),
      { ...asset({ power: "substation", operator: "Austin Energy" }), id: "node/2" },
    ]);
    expect(providerSource(data, "Austin Energy")).toBe("node/2");
  });
  it("keeps a conceptual origin when the chosen provider has no mapped source", () => {
    expect(
      providerSource(
        providerData([asset({ power: "line", owner: "Austin Energy" })]),
        "Austin Energy",
      ),
    ).toBe("illustrative");
  });
  it("starts illustrative blue paths at the selected mapped provider connection", () => {
    const source = asset({ power: "substation", operator: "Austin Energy" });
    const house = {
      ...asset({ building: "house" }, "building"),
      id: "way/2",
      points: [{ lat: 30.001, lon: -96.999 }],
    };
    const data = {
      city: { id: 1, name: "Austin", country: "US", region: "Texas", latitude: 30, longitude: -97 },
      center: { lat: 30, lon: -97 },
      radius: 600,
      features: [source, house],
      weather: null,
      sources: [],
      loadedAt: "",
      osmTimestamp: "",
    };
    const flow = illustrativeFlow(data, source.id);
    expect(flow.source).toEqual([0, 0]);
    expect(flow.paths[0]?.points[0]).toEqual([0, 0]);
    expect(flow.paths[0]?.points.at(-1)?.[0]).toBeCloseTo(96.4059, 3);
    expect(flow.homes[0]?.id).toBe("way/2");
  });
  it("draws lines to the nearest homes rather than the first ones in map order", () => {
    const source = { ...asset({ power: "substation" }), id: "node/source" };
    const homes = Array.from({ length: 200 }, (_, i) => ({
      ...asset({ building: "house" }, "building"),
      id: `way/home-${i}`,
      // List order runs far to near, so nearest-first selection must reverse it.
      points: [{ lat: 30, lon: -97 + (200 - i) * 0.0001 }],
    }));
    const flow = illustrativeFlow(providerData([source, ...homes]), source.id);
    expect(flow.paths).toHaveLength(160);
    expect(flow.paths.map((path) => path.id)).toEqual(
      homes
        .slice(40)
        .reverse()
        .map((home) => home.id),
    );
  });
  it("keeps a bounded useful sample when a larger area has only one recognized home", () => {
    const buildings = [
      {
        ...asset({ building: "house" }, "building"),
        id: "way/home",
        points: [{ lat: 30, lon: -97 }],
      },
      ...Array.from({ length: 30 }, (_, i) => ({
        ...asset({ building: "commercial" }, "building"),
        id: `way/other-${i}`,
        points: [{ lat: 30 + i * 0.0001, lon: -97 }],
      })),
    ];
    const flow = illustrativeFlow(providerData(buildings), "illustrative");
    expect(flow.homes).toHaveLength(1);
    expect(flow.mappedBuildings).toBe(31);
    expect(flow.paths).toHaveLength(31);
    expect(flow.paths[0]?.id).toBe("way/home");
  });
  it("deduplicates clipped fragments by stable OSM identity and respects the cap", () => {
    const buildings = [
      ...Array.from({ length: 200 }, (_, i) => ({
        ...asset({ building: i < 80 ? "house" : "yes" }, "building"),
        id: `way/${i}`,
        points: [{ lat: 30 + i * 0.00001, lon: -97 }],
      })),
      { ...asset({ building: "yes" }, "building"), id: "way/0#1" },
    ];
    const flow = illustrativeFlow(providerData(buildings), "illustrative");
    expect(flow.mappedBuildings).toBe(200);
    expect(flow.paths).toHaveLength(160);
    expect(new Set(flow.paths.map((path) => path.id)).size).toBe(160);
  });
  it("uses the midpoint of an open mapped line as the source", () => {
    const generator = {
      ...asset({ power: "generator" }),
      id: "way/generator",
      points: [
        { lat: 30, lon: -97 },
        { lat: 30.002, lon: -96.998 },
      ],
    };
    const flow = illustrativeFlow(providerData([generator]), generator.id);
    expect(flow.source[0]).toBeCloseTo(96.4059, 3);
    expect(flow.source[1]).toBeCloseTo(-111.32, 3);
  });
  it("only identifies operators from electrical assets", () => {
    expect(
      mappedOperators([
        asset({ operator: "Austin Energy" }),
        asset({ owner: "Austin Energy" }),
        asset({ operator: "Unrelated building owner" }, "building"),
      ]),
    ).toEqual(["Austin Energy"]);
  });
  it("does not invent a supplier when public operator tags are absent", () => {
    expect(mappedOperators([asset({ power: "substation" })])).toEqual([]);
    expect(powerDetails(asset({ power: "substation" }))).toContainEqual(["Operator", "Not mapped"]);
  });
  it("shows mapped voltage but never treats it as a live electricity feed", () => {
    const details = powerDetails(asset({ power: "line", voltage: "138000" }));
    expect(details).toContainEqual(["Voltage", "138000 V (mapped)"]);
    expect(details).toContainEqual(["Live electricity flow", "Not connected"]);
  });
});

describe("Operator name matching", () => {
  it("matches mapped operator tags to a chosen provider name", () => {
    expect(operatorMatches("Oncor Electric Delivery", "Oncor")).toBe(true);
    expect(operatorMatches("Oncor Electric Delivery Company LLC", "Oncor")).toBe(true);
    expect(operatorMatches("CoServ Electric Cooperative", "CoServ Electric")).toBe(true);
    expect(operatorMatches("CoServ", "CoServ Electric")).toBe(true);
  });
  it("rejects unrelated or too-short operator names", () => {
    expect(operatorMatches("Oncor", "CoServ Electric")).toBe(false);
    expect(operatorMatches("", "Oncor")).toBe(false);
    expect(operatorMatches("Texas Utilities", "Oncor")).toBe(false);
  });
});
