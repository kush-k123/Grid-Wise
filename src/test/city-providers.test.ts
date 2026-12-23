import { describe, expect, it } from "vitest";
import { cityProviderOptions, researchedProviders } from "@/data/city-providers";
import { illustrativeFlow } from "@/data/power-network";
import type { CityDataset, CityFeature, CityLocation } from "@/data/city";

const city: CityLocation = {
  id: 4691585,
  name: "Flower Mound",
  country: "United States",
  region: "Texas",
  latitude: 33.0146,
  longitude: -97.097,
};
const building: CityFeature = {
  id: "way/1",
  name: "Building",
  kind: "building",
  tags: { building: "yes" },
  points: [{ lat: 33.015, lon: -97.098 }],
  height: 6,
  heightEstimated: true,
};
const data: CityDataset = {
  city,
  center: { lat: city.latitude, lon: city.longitude },
  radius: 600,
  features: [building],
  weather: null,
  sources: [],
  loadedAt: "",
  osmTimestamp: "",
};

describe("Flower Mound provider and illustrative flow coverage", () => {
  it("offers Oncor and CoServ Electric without requiring mapped power assets", () => {
    expect(cityProviderOptions(data).map((provider) => provider.name)).toEqual([
      "Oncor",
      "CoServ Electric",
    ]);
  });
  it("does not reuse Flower Mound utilities for another city", () => {
    expect(researchedProviders({ ...city, name: "Austin" })).toEqual([]);
  });
  it("recognizes FlowerMound spelling without assigning providers outside Texas", () => {
    expect(
      researchedProviders({ ...city, name: "FlowerMound", country: "US" }).map(
        (provider) => provider.name,
      ),
    ).toEqual(["Oncor", "CoServ Electric"]);
    expect(researchedProviders({ ...city, region: "California" })).toEqual([]);
  });
  it("shows illustrative paths to mapped buildings when residential tags are missing", () => {
    const flow = illustrativeFlow(data, "illustrative");
    expect(flow.paths.map((path) => path.id)).toEqual(["way/1"]);
    expect(flow.paths[0]?.points[0]).toEqual(flow.source);
    expect(flow.homes).toEqual([]);
    expect(flow.sourceFeature).toBeUndefined();
  });
  it("keeps known commercial buildings as illustrative destinations without calling them homes", () => {
    const flow = illustrativeFlow(
      { ...data, features: [{ ...building, tags: { building: "commercial" } }] },
      "illustrative",
    );
    expect(flow.paths).toHaveLength(1);
    expect(flow.homes).toEqual([]);
  });
});
