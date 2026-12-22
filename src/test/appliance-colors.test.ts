import { describe, expect, it } from "vitest";
import {
  APPLIANCE_COLORS_STORAGE_KEY,
  allocateApplianceColors,
  getPersistentApplianceColors,
} from "@/data/appliance-colors";

function memoryStorage() {
  const values = new Map<string, string>();
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value),
  };
}

describe("appliance color assignments", () => {
  it("resolves IDs that collided in the previous five color hash", () => {
    // Both IDs hashed to the same palette slot with the old stableColor implementation.
    const colors = allocateApplianceColors(["appliance-1", "appliance-6"]);
    expect(colors["appliance-1"]).not.toBe(colors["appliance-6"]);
  });

  it("extends the palette with distinct colors beyond five appliances", () => {
    const ids = Array.from({ length: 12 }, (_, index) => `device-${index}`);
    const colors = allocateApplianceColors(ids);
    expect(new Set(Object.values(colors)).size).toBe(ids.length);
    expect(Object.keys(colors)).toHaveLength(ids.length);
  });

  it("preserves assignments on add, sort, and filter and releases deleted colors", () => {
    const initial = allocateApplianceColors(["a", "b", "c"]);
    const afterAdd = allocateApplianceColors(["c", "a", "d", "b"], initial);
    expect(afterAdd["a"]).toBe(initial["a"]);
    expect(afterAdd["b"]).toBe(initial["b"]);
    expect(afterAdd["c"]).toBe(initial["c"]);
    expect(allocateApplianceColors(["b", "a"], afterAdd)).toEqual({
      a: initial["a"],
      b: initial["b"],
    });
    const afterDelete = allocateApplianceColors(["a", "b", "d"], afterAdd);
    expect(afterDelete["a"]).toBe(initial["a"]);
    expect(afterDelete["b"]).toBe(initial["b"]);
    const reused = allocateApplianceColors(["a", "b", "new"], afterDelete);
    expect(reused["new"]).toBe(initial["c"]);
  });

  it("persists assignments across reload and shares the same lookup for cards and charts", () => {
    const storage = memoryStorage();
    const cards = getPersistentApplianceColors(["fridge", "washer"], storage);
    const reloaded = getPersistentApplianceColors(["washer", "fridge"], storage);
    const pieChart = getPersistentApplianceColors(["fridge", "washer"], storage);
    expect(reloaded).toEqual(cards);
    expect(pieChart).toEqual(cards);
    expect(JSON.parse(storage.getItem(APPLIANCE_COLORS_STORAGE_KEY) ?? "{}")).toEqual(cards);
  });
});
