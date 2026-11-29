import { describe, expect, it } from "vitest";
import {
  ENGINEER_STORAGE_KEY,
  MAX_STORED_ENTRIES,
  loadEngineerEntries,
  parseEngineerEntries,
  saveEngineerEntries,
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
});
