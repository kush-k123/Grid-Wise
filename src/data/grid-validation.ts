import type { WorkspaceEntry } from "./workspace";
import { entryCityId } from "./city-scope";

export const GENERATION_TYPES = ["Generation"];
export const SOLAR_TYPES = ["Solar"];
export const SOURCE_TYPES = ["Generation", "Solar"];
export const STORAGE_TYPES = ["Battery"];
export const LOAD_TYPES = ["Residential", "Commercial", "Industrial"];
export const CONVERTER_TYPES = ["Transformer", "Substation"];
export const TRANSFORMER_TYPES = ["Transformer"];

export type GridIssueLevel = "error" | "warning";
export type ValueProvenance = "measured" | "user-provided" | "assumed" | "calculated";
export type GridIssue = {
  level: GridIssueLevel;
  message: string;
  code?: string;
  entryId?: string;
  field?: string;
  provenance?: ValueProvenance;
};

export const NUMERIC_FIELDS: Record<
  string,
  { label: string; unit: string; kind: "nonnegative" | "positive" | "percent" }
> = {
  capacityMw: { label: "capacity", unit: "MW", kind: "nonnegative" },
  loadMw: { label: "load", unit: "MW", kind: "nonnegative" },
  voltage: { label: "voltage", unit: "kV", kind: "nonnegative" },
  ratingMw: { label: "rating", unit: "MW", kind: "nonnegative" },
  lengthKm: { label: "length", unit: "km", kind: "nonnegative" },
  energyCapacityMwh: { label: "energy capacity", unit: "MWh", kind: "positive" },
  socPct: { label: "state of charge", unit: "%", kind: "percent" },
  minSocPct: { label: "minimum state of charge", unit: "%", kind: "percent" },
  availabilityPct: { label: "availability", unit: "%", kind: "percent" },
  chargeEfficiencyPct: { label: "charge efficiency", unit: "%", kind: "percent" },
  dischargeEfficiencyPct: { label: "discharge efficiency", unit: "%", kind: "percent" },
  roundTripEfficiencyPct: { label: "round-trip efficiency", unit: "%", kind: "percent" },
  maxChargeMw: { label: "maximum charge power", unit: "MW", kind: "nonnegative" },
  maxDischargeMw: { label: "maximum discharge power", unit: "MW", kind: "nonnegative" },
  intensity: { label: "intensity", unit: "%", kind: "percent" },
  duration: { label: "duration", unit: "hours", kind: "positive" },
};

const fmt = (n: number) => Number(n.toFixed(2)).toString();

export function typeOf(entry: WorkspaceEntry): string {
  return entry.fields["type"] ?? "";
}

export function readFiniteNumber(value: string | undefined): number | null {
  if (value === undefined || value.trim() === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

export function readNonNegativeNumber(value: string | undefined): number | null {
  const n = readFiniteNumber(value);
  return n !== null && n >= 0 ? n : null;
}

export function readPositiveNumber(value: string | undefined): number | null {
  const n = readFiniteNumber(value);
  return n !== null && n > 0 ? n : null;
}

export function hasField(entry: WorkspaceEntry, key: string): boolean {
  const value = entry.fields[key];
  return value !== undefined && value.trim() !== "";
}

export function isSourceAsset(entry: WorkspaceEntry): boolean {
  return (
    entry.kind === "asset" &&
    (SOURCE_TYPES.includes(typeOf(entry)) || GENERATION_TYPES.includes(typeOf(entry)))
  );
}

export function isSolarAsset(entry: WorkspaceEntry): boolean {
  return entry.kind === "asset" && SOLAR_TYPES.includes(typeOf(entry));
}

export function isConventionalGenerator(entry: WorkspaceEntry): boolean {
  return entry.kind === "asset" && GENERATION_TYPES.includes(typeOf(entry));
}

export function isStorageAsset(entry: WorkspaceEntry): boolean {
  return entry.kind === "asset" && STORAGE_TYPES.includes(typeOf(entry));
}

export function isLoadAsset(entry: WorkspaceEntry): boolean {
  if (entry.kind !== "asset") return false;
  const type = typeOf(entry);
  if (LOAD_TYPES.includes(type)) return true;
  return type === "Other" && hasField(entry, "loadMw");
}

export function isTransformerAsset(entry: WorkspaceEntry): boolean {
  return entry.kind === "asset" && TRANSFORMER_TYPES.includes(typeOf(entry));
}

export function isConverterAsset(entry: WorkspaceEntry): boolean {
  return entry.kind === "asset" && CONVERTER_TYPES.includes(typeOf(entry));
}

export type LoadCategory = "residential" | "commercial" | "industrial" | "other";

export function loadCategory(entry: WorkspaceEntry): LoadCategory {
  const type = typeOf(entry);
  if (type === "Residential") return "residential";
  if (type === "Commercial") return "commercial";
  if (type === "Industrial") return "industrial";
  return "other";
}

export type DemandBreakdown = {
  residentialMw: number;
  commercialMw: number;
  industrialMw: number;
  otherMw: number;
  totalMw: number;
};

export function emptyDemandBreakdown(): DemandBreakdown {
  return { residentialMw: 0, commercialMw: 0, industrialMw: 0, otherMw: 0, totalMw: 0 };
}

export function addToBreakdown(
  breakdown: DemandBreakdown,
  category: LoadCategory,
  mw: number,
): void {
  if (!Number.isFinite(mw) || mw <= 0) return;
  if (category === "residential") breakdown.residentialMw += mw;
  else if (category === "commercial") breakdown.commercialMw += mw;
  else if (category === "industrial") breakdown.industrialMw += mw;
  else breakdown.otherMw += mw;
  breakdown.totalMw += mw;
}

/**
 * Centralized validation for user-entered grid data. Saved workspace entries
 * store every field as a string, so legacy records remain readable while
 * invalid or physically impossible values are surfaced here and ignored by
 * the calculators.
 */
export function validateGridEntries(entries: WorkspaceEntry[]): GridIssue[] {
  const issues: GridIssue[] = [];
  const add = (issue: GridIssue) => issues.push(issue);
  const assets = entries.filter((entry) => entry.kind === "asset");
  const connections = entries.filter((entry) => entry.kind === "connection");
  const scenarios = entries.filter((entry) => entry.kind === "scenario");
  const byId = new Map<string, WorkspaceEntry>();

  const idCounts = new Map<string, number>();
  for (const entry of entries) idCounts.set(entry.id, (idCounts.get(entry.id) ?? 0) + 1);
  for (const [id, count] of idCounts) {
    if (count > 1) {
      add({
        level: "error",
        code: "duplicate-id",
        message: `Entry id "${id}" is used by ${count} entries; ids must be unique.`,
        entryId: id,
      });
    }
  }

  for (const a of assets) {
    if (!byId.has(a.id)) byId.set(a.id, a);
    const type = typeOf(a);
    for (const [key, meta] of Object.entries(NUMERIC_FIELDS)) {
      if (key === "intensity" || key === "duration") continue;
      const raw = a.fields[key];
      if (raw === undefined || raw.trim() === "") continue;
      const n = readFiniteNumber(raw);

      if (n === null) {
        add({
          level: "warning",
          code: "invalid-number",
          message: `"${a.name}": ${meta.label} must be a number of 0 or more ${meta.unit}.`,
          entryId: a.id,
          field: key,
          provenance: "user-provided",
        });
        continue;
      }
      if (meta.kind === "nonnegative" && n < 0) {
        add({
          level: "error",
          code: "negative-value",
          message: `"${a.name}": ${meta.label} must be a number of 0 or more ${meta.unit}; negative values are not valid.`,
          entryId: a.id,
          field: key,
          provenance: "user-provided",
        });
      } else if (meta.kind === "positive" && n <= 0) {
        add({
          level: "error",
          code: "nonpositive-value",
          message: `"${a.name}": ${meta.label} must be greater than 0 ${meta.unit}.`,
          entryId: a.id,
          field: key,
          provenance: "user-provided",
        });
      } else if (meta.kind === "percent" && (n < 0 || n > 100)) {
        add({
          level: "error",
          code: "invalid-percent",
          message: `"${a.name}": ${meta.label} must be between 0 and 100%.`,
          entryId: a.id,
          field: key,
          provenance: "user-provided",
        });
      }
      if (
        ["chargeEfficiencyPct", "dischargeEfficiencyPct", "roundTripEfficiencyPct"].includes(key) &&
        n <= 0
      ) {
        add({
          level: "error",
          code: "invalid-efficiency",
          message: `"${a.name}": ${meta.label} must be greater than 0% and at most 100%.`,
          entryId: a.id,
          field: key,
          provenance: "user-provided",
        });
      }
      if (key === "voltage" && n > 1500) {
        add({
          level: "warning",
          code: "possible-unit-error",
          message: `"${a.name}": voltage ${fmt(n)} kV is unusually high; check whether volts were entered instead of kV.`,
          entryId: a.id,
          field: key,
          provenance: "user-provided",
        });
      }
    }

    if (isSourceAsset(a) && !hasField(a, "capacityMw")) {
      add({
        level: "warning",
        code: "missing-capacity",
        message: `"${a.name}" has no capacity set, so it is left out of the generation total.`,
        entryId: a.id,
        field: "capacityMw",
        provenance: "user-provided",
      });
    }
    if (isLoadAsset(a) && !hasField(a, "loadMw")) {
      add({
        level: "warning",
        code: "missing-load",
        message: `"${a.name}" has no load set, so it is left out of the demand total.`,
        entryId: a.id,
        field: "loadMw",
        provenance: "user-provided",
      });
    }
    if (type === "Battery") {
      const cap = readNonNegativeNumber(a.fields["capacityMw"]);
      const energy = readFiniteNumber(a.fields["energyCapacityMwh"]);
      const soc = readFiniteNumber(a.fields["socPct"]);
      const minSoc = readFiniteNumber(a.fields["minSocPct"]);
      if (energy !== null && energy > 0 && cap !== null && cap > 0 && energy > cap * 1000) {
        add({
          level: "warning",
          code: "possible-unit-error",
          message: `"${a.name}": energy capacity ${fmt(energy)} MWh is unusually large for ${fmt(cap)} MW; check units.`,
          entryId: a.id,
          field: "energyCapacityMwh",
        });
      }
      if (
        soc !== null &&
        minSoc !== null &&
        soc < minSoc &&
        soc >= 0 &&
        soc <= 100 &&
        minSoc >= 0 &&
        minSoc <= 100
      ) {
        add({
          level: "warning",
          code: "soc-below-minimum",
          message: `"${a.name}": initial state of charge (${fmt(soc)}%) is below the minimum state of charge (${fmt(minSoc)}%).`,
          entryId: a.id,
          field: "socPct",
        });
      }
      const maxCharge = readNonNegativeNumber(a.fields["maxChargeMw"]);
      const maxDischarge = readNonNegativeNumber(a.fields["maxDischargeMw"]);
      if (cap !== null && maxCharge !== null && maxCharge > cap + 1e-9) {
        add({
          level: "warning",
          code: "charge-limit-exceeds-power",
          message: `"${a.name}": maximum charge power (${fmt(maxCharge)} MW) exceeds battery power capacity (${fmt(cap)} MW); power capacity limits it.`,
          entryId: a.id,
          field: "maxChargeMw",
        });
      }
      if (cap !== null && maxDischarge !== null && maxDischarge > cap + 1e-9) {
        add({
          level: "warning",
          code: "discharge-limit-exceeds-power",
          message: `"${a.name}": maximum discharge power (${fmt(maxDischarge)} MW) exceeds battery power capacity (${fmt(cap)} MW); power capacity limits it.`,
          entryId: a.id,
          field: "maxDischargeMw",
        });
      }
    }
  }

  const seenPairs = new Set<string>();
  for (const c of connections) {
    const a = byId.get(c.fields["from"] ?? "");
    const b = byId.get(c.fields["to"] ?? "");
    const ratingRaw = c.fields["ratingMw"];
    if (ratingRaw !== undefined && ratingRaw.trim() !== "") {
      const rating = readFiniteNumber(ratingRaw);
      if (rating === null) {
        add({
          level: "warning",
          code: "invalid-rating",
          message: `"${c.name}": line rating must be a positive number of MW.`,
          entryId: c.id,
          field: "ratingMw",
        });
      } else if (rating < 0) {
        add({
          level: "error",
          code: "negative-rating",
          message: `"${c.name}": line rating must be a positive number of MW; negative ratings are not valid.`,
          entryId: c.id,
          field: "ratingMw",
        });
      } else if (rating === 0) {
        add({
          level: "error",
          code: "invalid-rating",
          message: `"${c.name}": line rating must be greater than 0 MW; 0 MW is not a valid rating.`,
          entryId: c.id,
          field: "ratingMw",
        });
      }
    }
    const lengthRaw = c.fields["lengthKm"];
    const voltageRaw = c.fields["voltage"];
    if (voltageRaw !== undefined && voltageRaw.trim() !== "") {
      const voltage = readFiniteNumber(voltageRaw);
      if (voltage === null || voltage < 0) {
        add({
          level: voltage === null ? "warning" : "error",
          code: "invalid-voltage",
          message: `"${c.name}": voltage must be a number of 0 or more kV.`,
          entryId: c.id,
          field: "voltage",
        });
      }
    }
    if (lengthRaw !== undefined && lengthRaw.trim() !== "") {
      const length = readFiniteNumber(lengthRaw);
      if (length === null) {
        add({
          level: "warning",
          code: "invalid-length",
          message: `"${c.name}": length must be a positive number of km.`,
          entryId: c.id,
          field: "lengthKm",
        });
      } else if (length <= 0) {
        add({
          level: "error",
          code: "invalid-length",
          message: `"${c.name}": length must be greater than 0 km.`,
          entryId: c.id,
          field: "lengthKm",
        });
      }
    }
    if (!a || !b) {
      add({
        level: "error",
        code: "missing-endpoint",
        message: `Connection "${c.name}" points to an asset that no longer exists.`,
        entryId: c.id,
      });
      continue;
    }
    if (a.id === b.id) {
      add({
        level: "error",
        code: "self-connection",
        message: `Connection "${c.name}" joins an asset to itself.`,
        entryId: c.id,
      });
      continue;
    }
    const cityA = entryCityId(a);
    const cityB = entryCityId(b);
    const connectionCity = entryCityId(c);
    if (cityA !== cityB) {
      add({
        level: "error",
        code: "cross-city-connection",
        message: `Connection "${c.name}" joins assets from different cities and cannot be used in a city network.`,
        entryId: c.id,
      });
    } else if (connectionCity !== null && cityA !== connectionCity) {
      add({
        level: "error",
        code: "connection-city-mismatch",
        message: `Connection "${c.name}" belongs to a different city than its endpoints.`,
        entryId: c.id,
      });
    }
    const pair = [a.id, b.id].sort().join("|");
    if (seenPairs.has(pair)) {
      add({
        level: "warning",
        code: "duplicate-connection",
        message: `"${a.name}" and "${b.name}" are connected more than once.`,
        entryId: c.id,
      });
    }
    seenPairs.add(pair);

    const va = readFiniteNumber(a.fields["voltage"]);
    const vb = readFiniteNumber(b.fields["voltage"]);
    if (
      va !== null &&
      vb !== null &&
      va > 0 &&
      vb > 0 &&
      Math.abs(va - vb) / Math.max(va, vb) > 0.01 &&
      !isConverterAsset(a) &&
      !isConverterAsset(b)
    ) {
      add({
        level: "warning",
        code: "voltage-mismatch",
        message: `"${a.name}" (${fmt(va)} kV) and "${b.name}" (${fmt(vb)} kV) are joined without a transformer or substation.`,
        entryId: c.id,
      });
    }
    const rating = readPositiveNumber(ratingRaw ?? undefined);
    if (rating !== null) {
      for (const end of [a, b]) {
        const load = isLoadAsset(end) ? readNonNegativeNumber(end.fields["loadMw"]) : null;
        if (load !== null && load > rating) {
          add({
            level: "warning",
            code: "rating-below-load",
            message: `Connection "${c.name}" is rated ${fmt(rating)} MW, below the ${fmt(load)} MW load at "${end.name}".`,
            entryId: c.id,
          });
        }
      }
    }
  }

  for (const s of scenarios) {
    const intensityRaw = s.fields["intensity"];
    if (intensityRaw !== undefined && intensityRaw.trim() !== "") {
      const intensity = readFiniteNumber(intensityRaw);
      if (intensity === null) {
        add({
          level: "warning",
          code: "invalid-intensity",
          message: `Scenario "${s.name}": intensity must be a number of 0% or more.`,
          entryId: s.id,
          field: "intensity",
        });
      } else if (intensity < 0) {
        add({
          level: "error",
          code: "negative-intensity",
          message: `Scenario "${s.name}": intensity cannot be negative.`,
          entryId: s.id,
          field: "intensity",
        });
      }
    }
    const durationRaw = s.fields["duration"];
    if (durationRaw !== undefined && durationRaw.trim() !== "") {
      const duration = readFiniteNumber(durationRaw);
      if (duration === null) {
        add({
          level: "warning",
          code: "invalid-duration",
          message: `Scenario "${s.name}": duration must be a positive number of hours.`,
          entryId: s.id,
          field: "duration",
        });
      } else if (duration <= 0) {
        add({
          level: "error",
          code: "invalid-duration",
          message: `Scenario "${s.name}": duration must be greater than 0 hours.`,
          entryId: s.id,
          field: "duration",
        });
      } else if (duration > 8760) {
        add({
          level: "warning",
          code: "duration-too-long",
          message: `Scenario "${s.name}": duration ${fmt(duration)} hours is longer than one year; check units.`,
          entryId: s.id,
          field: "duration",
        });
      }
    }
  }

  return issues;
}

export function modelAssumptions(entries: WorkspaceEntry[]): string[] {
  const assumptions: string[] = [];
  const assets = entries.filter((entry) => entry.kind === "asset");
  if (assets.some((a) => isConventionalGenerator(a) && !hasField(a, "availabilityPct"))) {
    assumptions.push(
      "Generation availability was not entered; 100% of rated capacity is assumed available.",
    );
  }
  if (assets.some((a) => isSolarAsset(a) && !hasField(a, "availabilityPct"))) {
    assumptions.push(
      "Solar availability was not entered; 100% of installed capacity is assumed available.",
    );
  }
  if (assets.some((a) => isStorageAsset(a) && !hasField(a, "energyCapacityMwh"))) {
    assumptions.push(
      "Battery energy capacity was not entered; a 1-hour duration at rated power is assumed.",
    );
  }
  if (assets.some((a) => isStorageAsset(a) && !hasField(a, "socPct"))) {
    assumptions.push("Battery initial state of charge was not entered; 100% is assumed.");
  }
  if (
    assets.some(
      (a) =>
        isStorageAsset(a) &&
        !hasField(a, "chargeEfficiencyPct") &&
        !hasField(a, "dischargeEfficiencyPct") &&
        !hasField(a, "roundTripEfficiencyPct"),
    )
  ) {
    assumptions.push(
      "Battery charge and discharge efficiency were not entered; 95% each direction is assumed.",
    );
  }
  if (entries.some((c) => c.kind === "connection" && !hasField(c, "lengthKm"))) {
    assumptions.push("Connection length was not entered; 1 km is assumed for relative reactance.");
  }
  return assumptions;
}
