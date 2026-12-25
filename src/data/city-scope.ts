import type { WorkspaceEntry } from "./workspace";

export function normalizeCityId(cityId: string | number | null | undefined): string | null {
  if (cityId === null || cityId === undefined) return null;
  const normalized = String(cityId).trim();
  return normalized || null;
}

export function entryCityId(entry: WorkspaceEntry): string | null {
  return normalizeCityId(entry.fields["cityId"]);
}

export function cityIdsMatch(
  a: string | number | null | undefined,
  b: string | number | null | undefined,
): boolean {
  return normalizeCityId(a) === normalizeCityId(b);
}

export function isEntryInCity(
  entry: WorkspaceEntry,
  cityId: string | number | null | undefined,
): boolean {
  if (entry.kind === "scenario" && entry.fields["global"] === "true") return true;
  const contextCity = normalizeCityId(cityId);
  const entryCity = entryCityId(entry);
  return contextCity === null ? entryCity === null : entryCity === contextCity;
}

export function filterEntriesForCity(
  entries: WorkspaceEntry[],
  cityId: string | number | null | undefined,
): WorkspaceEntry[] {
  return entries.filter((entry) => isEntryInCity(entry, cityId));
}

export function eligibleConnectionAssets(
  entries: WorkspaceEntry[],
  cityId: string | number | null | undefined,
): WorkspaceEntry[] {
  return filterEntriesForCity(entries, cityId).filter((entry) => entry.kind === "asset");
}

export function validateConnectionEndpoints(
  entries: WorkspaceEntry[],
  cityId: string | number | null | undefined,
  fromId: string,
  toId: string,
): string | null {
  const from = fromId.trim();
  const to = toId.trim();
  if (!from || !to) return "Choose two assets for this connection.";
  if (from === to) return "Choose two different assets.";
  const assets = eligibleConnectionAssets(entries, cityId);
  const fromAsset = assets.find((entry) => entry.id === from);
  const toAsset = assets.find((entry) => entry.id === to);
  if (!fromAsset || !toAsset) {
    return "Both endpoints must be existing assets in the current network.";
  }
  if (!cityIdsMatch(entryCityId(fromAsset), entryCityId(toAsset))) {
    return "Connections cannot join assets from different cities.";
  }
  return null;
}
