import { describe, expect, it } from "vitest";
import { analyzeGrid } from "@/data/grid-balance";
import type { WorkspaceEntry } from "@/data/workspace";

const asset = (id: string, type: string, fields: Record<string, string> = {}): WorkspaceEntry => ({
  id,
  kind: "asset",
  name: id,
  fields: { type, ...fields },
});

const conn = (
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

const messages = (entries: WorkspaceEntry[], level: "error" | "warning") =>
  analyzeGrid(entries)
    .issues.filter((issue) => issue.level === level)
    .map((issue) => issue.message);

describe("grid balance", () => {
  it("totals generation and demand for a connected grid", () => {
    const result = analyzeGrid([
      asset("plant", "Generation", { capacityMw: "10", voltage: "110" }),
      asset("xfmr", "Transformer", { voltage: "110" }),
      asset("homes", "Residential", { loadMw: "6", voltage: "11" }),
      conn("a", "plant", "xfmr"),
      conn("b", "xfmr", "homes"),
    ]);
    expect(result.generationMw).toBe(10);
    expect(result.loadMw).toBe(6);
    expect(result.unservedLoadIds).toEqual([]);
    expect(result.issues).toEqual([]);
  });

  it("reports loads that are not connected to a source", () => {
    const result = analyzeGrid([
      asset("plant", "Generation", { capacityMw: "10" }),
      asset("homes", "Residential", { loadMw: "6" }),
    ]);
    expect(result.unservedLoadIds).toEqual(["homes"]);
    expect(result.unservedLoadMw).toBe(6);
    expect(
      result.issues.filter((issue) => issue.level === "error").map((issue) => issue.message),
    ).toEqual([expect.stringContaining("no connection path")]);
  });

  it("errors when demand exceeds generation", () => {
    const entries = [
      asset("plant", "Generation", { capacityMw: "5" }),
      asset("homes", "Residential", { loadMw: "6" }),
      conn("a", "plant", "homes"),
    ];
    expect(messages(entries, "error").join(" ")).toContain("exceeds generation capacity");
  });

  it("warns when the reserve margin is thin", () => {
    const result = analyzeGrid([
      asset("plant", "Generation", { capacityMw: "6.6" }),
      asset("homes", "Residential", { loadMw: "6" }),
      conn("a", "plant", "homes"),
    ]);
    expect(
      result.issues
        .filter((issue) => issue.level === "warning")
        .map((i) => i.message)
        .join(" "),
    ).toContain("under 15%");
    expect(result.marginMw).toBeCloseTo(0.6);
  });

  it("warns about mismatched voltages without a converter", () => {
    const entries = [
      asset("plant", "Generation", { capacityMw: "10", voltage: "110" }),
      asset("homes", "Residential", { loadMw: "6", voltage: "11" }),
      conn("a", "plant", "homes"),
    ];
    expect(messages(entries, "warning").join(" ")).toContain("without a transformer or substation");
  });

  it("flags invalid connections", () => {
    const entries = [
      asset("plant", "Generation", { capacityMw: "10" }),
      asset("homes", "Residential", { loadMw: "6" }),
      conn("self", "plant", "plant"),
      conn("missing", "plant", "gone"),
      conn("first", "plant", "homes"),
      conn("again", "plant", "homes"),
    ];
    const errors = messages(entries, "error").join(" ");
    expect(errors).toContain("joins an asset to itself");
    expect(errors).toContain("no longer exists");
    expect(messages(entries, "warning").join(" ")).toContain("connected more than once");
  });

  it("errors when loads have no source at all", () => {
    const result = analyzeGrid([
      asset("homes", "Residential", { loadMw: "3" }),
      asset("shops", "Commercial", { loadMw: "2" }),
    ]);
    expect(
      result.issues
        .filter((issue) => issue.level === "error")
        .map((issue) => issue.message)
        .join(" "),
    ).toContain("no generation, solar or battery");
    expect(result.unservedLoadIds).toEqual(["homes", "shops"]);
  });

  it("warns about ratings below load and non-numeric fields", () => {
    const entries = [
      asset("plant", "Generation", { capacityMw: "10" }),
      asset("homes", "Residential", { loadMw: "3" }),
      asset("bad", "Generation", { capacityMw: "abc" }),
      conn("a", "plant", "homes", { ratingMw: "2" }),
    ];
    const warnings = messages(entries, "warning").join(" ");
    expect(warnings).toContain("rated 2 MW");
    expect(warnings).toContain("must be a number");
  });

  it("handles empty input", () => {
    const result = analyzeGrid([]);
    expect(result.generationMw).toBe(0);
    expect(result.loadMw).toBe(0);
    expect(result.unservedLoadMw).toBe(0);
    expect(result.marginMw).toBe(0);
    expect(result.reserveRatio).toBeNull();
    expect(result.issues).toEqual([]);
  });
});
