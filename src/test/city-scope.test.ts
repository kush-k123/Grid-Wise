import { describe, expect, it } from "vitest";
import {
  eligibleConnectionAssets,
  entryCityId,
  filterEntriesForCity,
  isEntryInCity,
  validateConnectionEndpoints,
} from "@/data/city-scope";
import { validateGridEntries } from "@/data/grid-validation";
import type { WorkspaceEntry } from "@/data/workspace";

const asset = (id: string, fields: Record<string, string> = {}): WorkspaceEntry => ({
  id,
  kind: "asset",
  name: id,
  fields: { type: "Residential", ...fields },
});

const connection = (
  id: string,
  from: string,
  to: string,
  fields: Record<string, string> = {},
): WorkspaceEntry => ({
  id,
  kind: "connection",
  name: id,
  fields: { from, to, ...fields },
});

const cityA = asset("a", { cityId: "7", loadMw: "10" });
const cityB = asset("b", { cityId: "8", loadMw: "10" });
const legacy = asset("legacy", { loadMw: "5" });

describe("consistent city scope", () => {
  it("reads entry city ids and compares ids as normalized strings", () => {
    expect(entryCityId(cityA)).toBe("7");
    expect(entryCityId(legacy)).toBeNull();
    expect(isEntryInCity(cityA, 7)).toBe(true);
    expect(isEntryInCity(cityA, "8")).toBe(false);
    expect(isEntryInCity(legacy, null)).toBe(true);
    expect(isEntryInCity(cityA, null)).toBe(false);
  });

  it("filters entries to the active city and preserves unscoped legacy entries only without a city", () => {
    const global = {
      id: "global",
      kind: "scenario" as const,
      name: "Global",
      fields: { global: "true" },
    };
    const entries = [cityA, cityB, legacy, global];
    expect(filterEntriesForCity(entries, "7").map((e) => e.id)).toEqual(["a", "global"]);
    expect(filterEntriesForCity(entries, null).map((e) => e.id)).toEqual(["legacy", "global"]);
    expect(eligibleConnectionAssets(entries, "7").map((e) => e.id)).toEqual(["a"]);
  });

  it("offers only current-network assets as connection endpoints", () => {
    const entries = [cityA, cityB, legacy];
    expect(eligibleConnectionAssets(entries, "7").map((e) => e.id)).toEqual(["a"]);
    expect(eligibleConnectionAssets(entries, null).map((e) => e.id)).toEqual(["legacy"]);
  });

  it("rejects missing, identical, foreign and cross-city endpoints", () => {
    const entries = [cityA, cityB, legacy];
    expect(validateConnectionEndpoints(entries, "7", "", "a")).toContain("Choose two");
    expect(validateConnectionEndpoints(entries, "7", "a", "a")).toContain("different");
    expect(validateConnectionEndpoints(entries, "7", "a", "b")).toContain("current network");
    expect(validateConnectionEndpoints(entries, "7", "a", "legacy")).toContain("current network");
    expect(validateConnectionEndpoints([cityA, cityB], "7", "a", "b")).toContain("current network");
    const sameNetworkDifferentCities = [cityA, cityB];
    expect(validateConnectionEndpoints(sameNetworkDifferentCities, null, "a", "b")).toContain(
      "current network",
    );
    expect(validateConnectionEndpoints(entries, "7", "a", "legacy")).not.toBeNull();
  });

  it("flags saved cross-city connections and connection-city mismatches with typed issues", () => {
    const cross = validateGridEntries([
      cityA,
      cityB,
      connection("cross", "a", "b", { cityId: "7" }),
    ]);
    expect(cross.some((issue) => issue.code === "cross-city-connection")).toBe(true);

    const mismatch = validateGridEntries([
      cityA,
      asset("a2", { cityId: "7" }),
      connection("wrong-city", "a", "a2", { cityId: "8" }),
    ]);
    expect(mismatch.some((issue) => issue.code === "connection-city-mismatch")).toBe(true);
  });
});
