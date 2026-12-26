import { describe, expect, it } from "vitest";
import {
  CITY_STORAGE_KEY,
  ENGINEER_STORAGE_KEY,
  MAX_STORED_ENTRIES,
  loadCityContext,
  loadEngineerEntries,
  parseCityContext,
  parseEngineerEntries,
  saveCityContext,
  saveEngineerEntries,
  type StoredCityContext,
} from "@/data/workspace-storage";
import type { WorkspaceEntry } from "@/data/workspace";

function fakeStorage() {
  const map = new Map<string, string>();
  return {
    map,
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => {
      map.set(key, value);
    },
  };
}

const entry = (id: string, kind: WorkspaceEntry["kind"]): WorkspaceEntry => ({
  id,
  kind,
  name: id,
  fields: { note: id },
});

describe("engineer workspace storage", () => {
  it("persists only engineering kinds", () => {
    const storage = fakeStorage();
    saveEngineerEntries(storage, [
      entry("a", "asset"),
      entry("b", "appliance"),
      entry("c", "connection"),
    ]);
    expect(loadEngineerEntries(storage).map((e) => e.id)).toEqual(["a", "c"]);
    expect(storage.map.get(ENGINEER_STORAGE_KEY)).toBeTruthy();
  });

  it("returns nothing for missing or malformed data", () => {
    expect(parseEngineerEntries(null)).toEqual([]);
    expect(parseEngineerEntries("{nope")).toEqual([]);
    expect(parseEngineerEntries(JSON.stringify({ id: "a" }))).toEqual([]);
  });

  it("drops entries that are not storable workspace records", () => {
    const valid = entry("ok", "asset");
    const result = parseEngineerEntries(
      JSON.stringify([
        entry("appliance", "appliance"),
        { id: "num", kind: "asset", name: "num", fields: { value: 1 } },
        { id: "noname", kind: "asset", fields: {} },
        { id: "array", kind: "asset", name: "array", fields: [] },
        valid,
      ]),
    );
    expect(result.map((e) => e.id)).toEqual(["ok"]);
  });

  it("caps stored entries", () => {
    const storage = fakeStorage();
    saveEngineerEntries(
      storage,
      Array.from({ length: 600 }, (_, i) => entry(String(i), "asset")),
    );
    expect(loadEngineerEntries(storage)).toHaveLength(MAX_STORED_ENTRIES);
  });

  it("survives storage that throws", () => {
    const storage = {
      getItem: (): string => {
        throw new Error("blocked");
      },
      setItem: (): void => {
        throw new Error("blocked");
      },
    };
    expect(loadEngineerEntries(storage)).toEqual([]);
    expect(() => saveEngineerEntries(storage, [entry("a", "asset")])).not.toThrow();
  });

  it("migrates legacy coordinate scenario scopes to stable city scopes", () => {
    const migrated = parseEngineerEntries(
      JSON.stringify([
        {
          id: "s1",
          kind: "scenario",
          name: "Heat",
          fields: { type: "Heat wave", cityId: "7", scope: "South feeder (12.4, 45.6)" },
        },
        {
          id: "s2",
          kind: "scenario",
          name: "Outage",
          fields: { type: "Transmission line outage", scope: "connection:c1" },
        },
        {
          id: "s3",
          kind: "scenario",
          name: "No city",
          fields: { type: "Heat wave", scope: "Nearby area (1, 2)" },
        },
      ]),
    );
    expect(migrated.map((entry) => entry.fields["scope"])).toEqual([
      "city:7",
      "connection:c1",
      "Nearby area (1, 2)",
    ]);
  });
});

describe("city context storage", () => {
  const context: StoredCityContext = {
    city: {
      id: 7,
      name: "Pune",
      country: "India",
      region: "Maharashtra",
      latitude: 18.52,
      longitude: 73.85,
    },
    center: { lat: 18.52, lon: 73.85 },
    radius: 500,
  };

  it("round-trips a selected city and clears it when removed", () => {
    const map = new Map<string, string>();
    const storage = {
      getItem: (key: string) => map.get(key) ?? null,
      setItem: (key: string, value: string) => void map.set(key, value),
      removeItem: (key: string) => void map.delete(key),
    };
    expect(loadCityContext(storage)).toBeNull();
    saveCityContext(storage, context);
    expect(map.has(CITY_STORAGE_KEY)).toBe(true);
    expect(loadCityContext(storage)).toEqual(context);
    saveCityContext(storage, null);
    expect(loadCityContext(storage)).toBeNull();
  });

  it("rejects malformed or out-of-range city context", () => {
    expect(parseCityContext(null)).toBeNull();
    expect(parseCityContext("{")).toBeNull();
    expect(parseCityContext(JSON.stringify({ ...context, radius: 10 }))).toBeNull();
    expect(
      parseCityContext(JSON.stringify({ ...context, city: { ...context.city, id: "x" } })),
    ).toBeNull();
    expect(parseCityContext(JSON.stringify(context))).toEqual(context);
  });
});
