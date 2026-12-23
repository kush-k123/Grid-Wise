export const APPLIANCE_COLOR_PALETTE = [
  "#A78BFA",
  "#60A5FA",
  "#5EEAD4",
  "#E879F9",
  "#FBBF24",
] as const;

export const APPLIANCE_COLORS_STORAGE_KEY = "gridwise:appliance-colors:v1";

export type ApplianceColorMap = Record<string, string>;

export type ApplianceColorEntry = {
  id: string;
  fields: Record<string, string>;
};

const COLOR_PATTERN = /^(#[0-9a-f]{3,8}|(?:hsl|rgb)a?\([^()]+\))$/i;

export function isValidApplianceColor(value: string | undefined): value is string {
  return typeof value === "string" && COLOR_PATTERN.test(value.trim());
}

function extendedColor(index: number): string {
  const hue = (index * 137.508 + 24) % 360;
  return `hsl(${hue.toFixed(1)} 72% 62%)`;
}

export function allocateApplianceColors(
  applianceIds: readonly string[],
  previous: ApplianceColorMap = {},
): ApplianceColorMap {
  const ids = [...new Set(applianceIds)].sort();
  const active = new Set(ids);
  const assignments: ApplianceColorMap = {};
  const used = new Set<string>();

  // Keep valid active assignments first; resolve legacy or corrupt collisions in ID order.
  for (const id of ids) {
    const color = previous[id];
    if (color && !used.has(color)) {
      assignments[id] = color;
      used.add(color);
    }
  }

  for (const id of ids) {
    if (assignments[id]) continue;
    const available = APPLIANCE_COLOR_PALETTE.find((color) => !used.has(color));
    let color: string | undefined = available;
    if (!color) {
      let index = 0;
      do {
        color = extendedColor(index++);
      } while (used.has(color));
    }
    const assignedColor = color ?? extendedColor(ids.length + used.size);
    assignments[id] = assignedColor;
    used.add(assignedColor);
  }

  // `active` documents the deliberate removal of deleted IDs from persisted assignments.
  return Object.fromEntries(Object.entries(assignments).filter(([id]) => active.has(id)));
}


export function resolveApplianceColors(
  appliances: readonly ApplianceColorEntry[],
  previous: ApplianceColorMap = {},
): ApplianceColorMap {
  const ids = [...new Set(appliances.map((a) => a.id))].sort();
  const byId = new Map(appliances.map((a) => [a.id, a]));
  const assignments: ApplianceColorMap = {};
  const used = new Set<string>();

  // Prefer valid synced fields["color"] first; resolve duplicates by leaving later ones unassigned.
  for (const id of ids) {
    const entry = byId.get(id);
    const color = entry?.fields?.["color"];
    if (isValidApplianceColor(color)) {
      const trimmed = color.trim();
      if (!used.has(trimmed)) {
        assignments[id] = trimmed;
        used.add(trimmed);
      }
    }
  }

  // Keep valid previous assignments for remaining appliances.
  for (const id of ids) {
    if (assignments[id]) continue;
    const color = previous[id];
    if (color && isValidApplianceColor(color) && !used.has(color.trim())) {
      assignments[id] = color.trim();
      used.add(color.trim());
    }
  }

  // Allocate new colors for the rest.
  for (const id of ids) {
    if (assignments[id]) continue;
    const available = APPLIANCE_COLOR_PALETTE.find((color) => !used.has(color));
    let color: string | undefined = available;
    if (!color) {
      let index = 0;
      do {
        color = extendedColor(index++);
      } while (used.has(color));
    }
    const assignedColor = color ?? extendedColor(ids.length + used.size);
    assignments[id] = assignedColor;
    used.add(assignedColor);
  }

  return Object.fromEntries(Object.entries(assignments).filter(([id]) => ids.includes(id)));
}

function readAssignments(storage: Pick<Storage, "getItem">): ApplianceColorMap {
  try {
    const value: unknown = JSON.parse(storage.getItem(APPLIANCE_COLORS_STORAGE_KEY) ?? "{}");
    if (!value || typeof value !== "object" || Array.isArray(value)) return {};
    return Object.fromEntries(
      Object.entries(value).filter(
        (entry): entry is [string, string] => typeof entry[1] === "string",
      ),
    );
  } catch {
    return {};
  }
}

export function getPersistentApplianceColors(
  applianceIds: readonly string[],
  storage: Pick<Storage, "getItem" | "setItem"> | null = typeof window === "undefined"
    ? null
    : window.localStorage,
): ApplianceColorMap {
  if (!storage) return allocateApplianceColors(applianceIds);
  const assignments = allocateApplianceColors(applianceIds, readAssignments(storage));
  try {
    storage.setItem(APPLIANCE_COLORS_STORAGE_KEY, JSON.stringify(assignments));
  } catch {
    // Rendering still has a deterministic, collision-free in-memory result if storage is unavailable.
  }
  return assignments;
}
