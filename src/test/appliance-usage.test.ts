import { describe, expect, it } from "vitest";
import {
  elapsedMs,
  energyKwh,
  ratedWatts,
  usageReducer,
  type UsageState,
} from "@/data/appliance-usage";
import type { WorkspaceEntry } from "@/data/workspace";

const appliance: WorkspaceEntry = {
  id: "toaster",
  kind: "appliance",
  name: "Toaster",
  fields: { power: "1000" },
};
const empty: UsageState = { timers: [], history: [] };
const start = () => usageReducer(empty, { type: "start", appliance, now: 1000 });

describe("Appliance usage tracking", () => {
  it("starts a timer for a saved appliance and advances with wall-clock time", () => {
    const state = start();
    const timer = state.timers[0];
    if (!timer) throw new Error("Missing timer");
    expect(timer.name).toBe("Toaster");
    expect(elapsedMs(timer, 61000)).toBe(60000);
  });
  it("estimates 1 kWh for a 1000 W appliance used for one hour", () => {
    expect(energyKwh(1000, 3600000)).toBe(1);
  });
  it("pauses without counting idle time and resumes the same timer", () => {
    let state = usageReducer(start(), { type: "pause", applianceId: appliance.id, now: 61000 });
    const paused = state.timers[0];
    if (!paused) throw new Error("Missing timer");
    expect(elapsedMs(paused, 121000)).toBe(60000);
    state = usageReducer(state, { type: "resume", applianceId: appliance.id, now: 121000 });
    const resumed = state.timers[0];
    if (!resumed) throw new Error("Missing timer");
    expect(elapsedMs(resumed, 181000)).toBe(120000);
  });
  it("does not open duplicate timers for one appliance", () => {
    const state = start();
    expect(usageReducer(state, { type: "start", appliance, now: 2000 })).toBe(state);
  });
  it("supports multiple simultaneously active appliances", () => {
    const state = usageReducer(start(), {
      type: "start",
      appliance: { ...appliance, id: "lamp" },
      now: 2000,
    });
    expect(state.timers).toHaveLength(2);
  });
  it("stopping saves duration into history and removes the active timer", () => {
    const state = usageReducer(start(), {
      type: "finish",
      applianceId: appliance.id,
      now: 3601000,
      id: "record",
    });
    expect(state.timers).toHaveLength(0);
    expect(state.history[0]).toMatchObject({
      id: "record",
      durationMs: 3600000,
      watts: 1000,
      source: "timer",
    });
  });
  it("captures wattage so appliance edits cannot change previously counted use", () => {
    const state = start();
    appliance.fields["power"] = "2000";
    expect(state.timers[0]?.watts).toBe(1000);
    appliance.fields["power"] = "1000";
  });
  it("accepts manually entered 90 minutes and estimates 1.5 kWh", () => {
    const state = usageReducer(empty, {
      type: "manual",
      appliance,
      durationMs: 5400000,
      recordedAt: 1000,
      id: "manual",
    });
    const record = state.history[0];
    if (!record) throw new Error("Missing history");
    expect(record.source).toBe("manual");
    expect(energyKwh(record.watts, record.durationMs)).toBe(1.5);
  });
  it("rejects empty, zero, negative and non-finite wattage", () => {
    for (const power of ["", "0", "-1", "no power", "Infinity"]) {
      const invalid = { ...appliance, fields: { power } };
      expect(ratedWatts(invalid)).toBeNull();
      expect(usageReducer(empty, { type: "start", appliance: invalid, now: 0 })).toBe(empty);
    }
  });
  it("rejects nonpositive or invalid manually entered durations", () => {
    for (const durationMs of [0, -1, NaN, Infinity]) {
      expect(
        usageReducer(empty, { type: "manual", appliance, durationMs, recordedAt: 1000, id: "bad" }),
      ).toBe(empty);
    }
  });
  it("deletes one history record without removing others", () => {
    let state = usageReducer(empty, {
      type: "manual",
      appliance,
      durationMs: 60000,
      recordedAt: 1000,
      id: "one",
    });
    state = usageReducer(state, {
      type: "manual",
      appliance,
      durationMs: 120000,
      recordedAt: 2000,
      id: "two",
    });
    expect(
      usageReducer(state, { type: "delete", id: "one" }).history.map((record) => record.id),
    ).toEqual(["two"]);
  });
  it("clears history without stopping active timers", () => {
    const state = usageReducer(start(), {
      type: "manual",
      appliance,
      durationMs: 60000,
      recordedAt: 1000,
      id: "one",
    });
    const cleared = usageReducer(state, { type: "clear" });
    expect(cleared.history).toEqual([]);
    expect(cleared.timers).toEqual(state.timers);
  });
});
