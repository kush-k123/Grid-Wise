import type { CityLocation } from "./city";
import { parseElectricityRate } from "./savings-suggestions";
import type { EntryKind, WorkspaceEntry } from "./workspace";

export const ENGINEER_STORAGE_KEY = "gridwise.engineer.v1";
export const CITY_STORAGE_KEY = "gridwise.city.v1";
export const ELECTRICITY_RATE_STORAGE_KEY = "gridwise.electricity-rate.v1";
export const PERSISTED_KINDS: EntryKind[] = ["asset", "connection", "scenario", "report"];
export const MAX_STORED_ENTRIES = 500;

type StorageLike = Pick<Storage, "getItem" | "setItem"> & Partial<Pick<Storage, "removeItem">>;

export type StoredCityContext = {
  city: CityLocation;
  center: { lat: number; lon: number };
  radius: number;
};

function isStoredEntry(value: unknown): value is WorkspaceEntry {
  if (!value || typeof value !== "object") return false;
  const e = value as Record<string, unknown>;
  if (typeof e["id"] !== "string" || typeof e["name"] !== "string") return false;
  if (typeof e["kind"] !== "string" || !PERSISTED_KINDS.includes(e["kind"] as EntryKind)) {
    return false;
  }
  const fields = e["fields"];
  if (!fields || typeof fields !== "object" || Array.isArray(fields)) return false;
  return Object.values(fields).every((v) => typeof v === "string");
}

function migrateStoredEntry(entry: WorkspaceEntry): WorkspaceEntry {
  if (entry.kind !== "scenario") return entry;
  const scope = entry.fields["scope"]?.trim() ?? "";
  if (!scope || scope.startsWith("city:") || scope.startsWith("asset:")) return entry;
  if (scope.startsWith("connection:")) return entry;
  if (!entry.fields["cityId"] || !/\(\s*-?\d+(?:\.\d+)?\s*,\s*-?\d+(?:\.\d+)?\s*\)$/.test(scope)) {
    return entry;
  }
  return {
    ...entry,
    fields: { ...entry.fields, scope: `city:${entry.fields["cityId"]}` },
  };
}

export function parseEngineerEntries(raw: string | null): WorkspaceEntry[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter(isStoredEntry).slice(0, MAX_STORED_ENTRIES).map(migrateStoredEntry)
      : [];
  } catch {
    return [];
  }
}

export function loadEngineerEntries(storage: StorageLike): WorkspaceEntry[] {
  try {
    return parseEngineerEntries(storage.getItem(ENGINEER_STORAGE_KEY));
  } catch {
    return [];
  }
}

export function saveEngineerEntries(storage: StorageLike, entries: WorkspaceEntry[]): void {
  const keep = entries.filter((e) => PERSISTED_KINDS.includes(e.kind)).slice(0, MAX_STORED_ENTRIES);
  try {
    storage.setItem(ENGINEER_STORAGE_KEY, JSON.stringify(keep));
  } catch {
    // Storage can be full or blocked; the in-memory workspace keeps working.
  }
}

function finite(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

export function parseCityContext(raw: string | null): StoredCityContext | null {
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return null;
    const record = parsed as Record<string, unknown>;
    const city = record["city"];
    const center = record["center"];
    const radius = record["radius"];
    if (!city || typeof city !== "object" || !center || typeof center !== "object") return null;
    const c = city as Record<string, unknown>;
    const p = center as Record<string, unknown>;
    if (
      !finite(c["id"]) ||
      typeof c["name"] !== "string" ||
      typeof c["country"] !== "string" ||
      typeof c["region"] !== "string" ||
      !finite(c["latitude"]) ||
      !finite(c["longitude"]) ||
      c["latitude"] < -85 ||
      c["latitude"] > 85 ||
      c["longitude"] < -180 ||
      c["longitude"] > 180 ||
      !finite(p["lat"]) ||
      !finite(p["lon"]) ||
      !finite(radius) ||
      radius < 250 ||
      radius > 800
    ) {
      return null;
    }
    return {
      city: {
        id: c["id"],
        name: c["name"],
        country: c["country"],
        region: c["region"],
        latitude: c["latitude"],
        longitude: c["longitude"],
      },
      center: { lat: p["lat"], lon: p["lon"] },
      radius,
    };
  } catch {
    return null;
  }
}

export function loadCityContext(storage: StorageLike): StoredCityContext | null {
  try {
    return parseCityContext(storage.getItem(CITY_STORAGE_KEY));
  } catch {
    return null;
  }
}

export function saveCityContext(storage: StorageLike, context: StoredCityContext | null): void {
  try {
    if (!context) {
      if (storage.removeItem) storage.removeItem(CITY_STORAGE_KEY);
      else storage.setItem(CITY_STORAGE_KEY, "");
      return;
    }
    storage.setItem(CITY_STORAGE_KEY, JSON.stringify(context));
  } catch {
    // Storage can be full or blocked; the in-memory city selection keeps working.
  }
}

export function loadStoredElectricityRate(storage: StorageLike): number | null {
  try {
    return parseElectricityRate(storage.getItem(ELECTRICITY_RATE_STORAGE_KEY));
  } catch {
    return null;
  }
}

export function saveStoredElectricityRate(storage: StorageLike, rate: number | null): void {
  try {
    if (rate === null) {
      if (storage.removeItem) storage.removeItem(ELECTRICITY_RATE_STORAGE_KEY);
      else storage.setItem(ELECTRICITY_RATE_STORAGE_KEY, "");
      return;
    }
    storage.setItem(ELECTRICITY_RATE_STORAGE_KEY, String(rate));
  } catch {
    // Storage can be full or blocked; the in-memory rate keeps working.
  }
}

export function browserStorage(): StorageLike | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}
