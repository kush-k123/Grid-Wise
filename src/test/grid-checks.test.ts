import { describe, expect, it } from "vitest";
import { checkGridSelection, flowStatistics } from "@/data/grid-checks";
import { illustrativeFlow, providerSource } from "@/data/power-network";
import type { CityDataset, CityFeature } from "@/data/city";

const house: CityFeature = {
  id: "way/1",
  name: "House",
  kind: "building",
  tags: { building: "house" },
  points: [{ lat: 33.015, lon: -97.098 }],
  height: 6,
  heightEstimated: true,
};
const data: CityDataset = {
  city: {
    id: 1,
    name: "Flower Mound",
    country: "US",
    region: "Texas",
    latitude: 33.015,
    longitude: -97.098,
  },
  center: { lat: 33.015, lon: -97.098 },
  radius: 600,
  features: [house],
  weather: null,
  sources: [],
  loadedAt: "",
  osmTimestamp: "",
};
describe("Provider diagram changes and selection checks", () => {
  it("redraws conceptual origins and routes when changing providers", () => {
    const oncor = illustrativeFlow(data, providerSource(data, "Oncor"), 0);
    const coserv = illustrativeFlow(data, providerSource(data, "CoServ Electric"), 1);
    expect(oncor.source).toEqual([-420, 420]);
    expect(coserv.source).toEqual([420, 420]);
    expect(oncor.paths[0]?.points).not.toEqual(coserv.paths[0]?.points);
    expect(oncor.paths[0]?.points.at(-1)).toEqual(coserv.paths[0]?.points.at(-1));
  });
  it("preserves exact mapped source coordinates despite provider display variation", () => {
    const source: CityFeature = {
      ...house,
      id: "node/2",
      kind: "power",
      tags: { power: "substation", operator: "Oncor" },
    };
    expect(illustrativeFlow({ ...data, features: [source, house] }, source.id, 1).source).toEqual([
      0, 0,
    ]);
  });
  it("calculates distances from illustrated path geometry", () => {
    expect(
      flowStatistics({
        source: [0, 0],
        sourceFeature: undefined,
        homes: [],
        mappedBuildings: 1,
        paths: [
          {
            id: "1",
            points: [
              [0, 0],
              [0, 3],
              [4, 3],
            ],
          },
        ],
      }),
    ).toEqual({ destinations: 1, totalMeters: 7, averageMeters: 7 });
  });
  it("fails a missing provider and never passes an unverified address", () => {
    const checks = checkGridSelection({
      data,
      flow: illustrativeFlow(data, "illustrative"),
      provider: "",
      sourceId: "illustrative",
      layers: {},
      scope: "provider",
    });
    expect(checks.find((check) => check.name === "Provider selection")?.status).toBe("fail");
    expect(checks.find((check) => check.name === "Address coverage")?.status).toBe("warning");
  });
  it("flags a conceptual connection while passing valid drawn geometry", () => {
    const checks = checkGridSelection({
      data,
      flow: illustrativeFlow(data, "illustrative"),
      provider: "Oncor",
      sourceId: "illustrative",
      layers: {},
      scope: "connection",
    });
    expect(checks.find((check) => check.name === "Connection origin")?.status).toBe("warning");
    expect(checks.find((check) => check.name === "Display geometry")?.status).toBe("pass");
    expect(checks.find((check) => check.name === "Electrical measurements")?.status).toBe(
      "warning",
    );
  });
  it("flags hidden electricity paths in the full settings check", () => {
    const checks = checkGridSelection({
      data,
      flow: illustrativeFlow(data, "illustrative"),
      provider: "Oncor",
      sourceId: "illustrative",
      layers: { power: false },
      scope: "settings",
    });
    expect(checks.find((check) => check.name === "Electricity layer")?.status).toBe("warning");
  });
});
