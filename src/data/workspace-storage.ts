import type { EntryKind, WorkspaceEntry } from "./workspace";

export const ENGINEER_STORAGE_KEY = "gridwise.engineer.v1";
export const PERSISTED_KINDS: EntryKind[] = ["asset", "connection", "scenario", "report"];
export const MAX_STORED_ENTRIES = 500;

type StorageLike = Pick<Storage, "getItem" | "setItem">;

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

export function parseEngineerEntries(raw: string | null): WorkspaceEntry[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter(isStoredEntry).slice(0, MAX_STORED_ENTRIES) : [];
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

export function browserStorage(): StorageLike | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}
