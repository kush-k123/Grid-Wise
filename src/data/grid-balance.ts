import type { WorkspaceEntry } from "./workspace";

export const SOURCE_TYPES = ["Generation", "Solar", "Battery"];
export const LOAD_TYPES = ["Residential", "Commercial", "Industrial"];
export const CONVERTER_TYPES = ["Transformer", "Substation"];
export const ANALYSIS_NOTE =
  "Topology and totals only. This is not a power-flow study: it ignores voltage drop, losses, line limits and contingencies.";

export type GridIssue = { level: "error" | "warning"; message: string; entryId?: string };
export type GridBalance = {
  generationMw: number;
  loadMw: number;
  unservedLoadMw: number;
  marginMw: number;
  reserveRatio: number | null;
  unservedLoadIds: string[];
  issues: GridIssue[];
};

const num = (value: string | undefined): number | null => {
  if (value === undefined || value.trim() === "") return null;
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 ? n : null;
};
const fmt = (n: number) => Number(n.toFixed(2)).toString();
const typeOf = (e: WorkspaceEntry) => e.fields["type"] ?? "";
const sum = (values: (number | null)[]) => values.reduce<number>((s, v) => s + (v ?? 0), 0);

export function analyzeGrid(entries: WorkspaceEntry[]): GridBalance {
  const assets = entries.filter((e) => e.kind === "asset");
  const connections = entries.filter((e) => e.kind === "connection");
  const byId = new Map(assets.map((a) => [a.id, a] as const));
  const issues: GridIssue[] = [];
  const adjacency = new Map<string, Set<string>>(
    assets.map((a) => [a.id, new Set<string>()] as const),
  );
  const seenPairs = new Set<string>();
  const isLoad = (e: WorkspaceEntry) => LOAD_TYPES.includes(typeOf(e));
  const isSource = (e: WorkspaceEntry) => SOURCE_TYPES.includes(typeOf(e));
  const isConverter = (e: WorkspaceEntry) => CONVERTER_TYPES.includes(typeOf(e));

  for (const a of assets) {
    for (const [key, label] of [
      ["capacityMw", "capacity"],
      ["loadMw", "load"],
    ] as const) {
      const raw = a.fields[key];
      if (raw && raw.trim() !== "" && num(raw) === null) {
        issues.push({
          level: "warning",
          message: `"${a.name}": ${label} must be a number of 0 or more MW.`,
          entryId: a.id,
        });
      }
    }
    if (isSource(a) && num(a.fields["capacityMw"]) === null) {
      issues.push({
        level: "warning",
        message: `"${a.name}" has no capacity set, so it is left out of the generation total.`,
        entryId: a.id,
      });
    }
    if (isLoad(a) && num(a.fields["loadMw"]) === null) {
      issues.push({
        level: "warning",
        message: `"${a.name}" has no load set, so it is left out of the demand total.`,
        entryId: a.id,
      });
    }
  }

  for (const c of connections) {
    const a = byId.get(c.fields["from"] ?? "");
    const b = byId.get(c.fields["to"] ?? "");
    if (!a || !b) {
      issues.push({
        level: "error",
        message: `Connection "${c.name}" points to an asset that no longer exists.`,
        entryId: c.id,
      });
      continue;
    }
    if (a.id === b.id) {
      issues.push({
        level: "error",
        message: `Connection "${c.name}" joins an asset to itself.`,
        entryId: c.id,
      });
      continue;
    }
    const pair = [a.id, b.id].sort().join("|");
    if (seenPairs.has(pair)) {
      issues.push({
        level: "warning",
        message: `"${a.name}" and "${b.name}" are connected more than once.`,
        entryId: c.id,
      });
    }
    seenPairs.add(pair);
    adjacency.get(a.id)?.add(b.id);
    adjacency.get(b.id)?.add(a.id);

    const va = num(a.fields["voltage"]);
    const vb = num(b.fields["voltage"]);
    if (
      va !== null &&
      vb !== null &&
      va > 0 &&
      vb > 0 &&
      Math.abs(va - vb) / Math.max(va, vb) > 0.01 &&
      !isConverter(a) &&
      !isConverter(b)
    ) {
      issues.push({
        level: "warning",
        message: `"${a.name}" (${fmt(va)} kV) and "${b.name}" (${fmt(vb)} kV) are joined without a transformer or substation.`,
        entryId: c.id,
      });
    }
    const rating = num(c.fields["ratingMw"]);
    if (rating !== null) {
      for (const end of [a, b]) {
        const load = isLoad(end) ? num(end.fields["loadMw"]) : null;
        if (load !== null && load > rating) {
          issues.push({
            level: "warning",
            message: `Connection "${c.name}" is rated ${fmt(rating)} MW, below the ${fmt(load)} MW load at "${end.name}".`,
            entryId: c.id,
          });
        }
      }
    }
  }

  const sources = assets.filter(isSource);
  const loads = assets.filter(isLoad);
  const reached = new Set<string>(sources.map((s) => s.id));
  const queue = [...reached];
  for (let i = 0; i < queue.length; i++) {
    for (const next of adjacency.get(queue[i] as string) ?? []) {
      if (!reached.has(next)) {
        reached.add(next);
        queue.push(next);
      }
    }
  }
  const unserved = loads.filter((l) => !reached.has(l.id));
  if (loads.length > 0 && sources.length === 0) {
    issues.push({
      level: "error",
      message: "There is no generation, solar or battery asset to supply the loads.",
    });
  } else {
    for (const l of unserved) {
      issues.push({
        level: "error",
        message: `"${l.name}" has no connection path to any generation, solar or battery asset.`,
        entryId: l.id,
      });
    }
  }

  const generationMw = sum(sources.map((s) => num(s.fields["capacityMw"])));
  const loadMw = sum(loads.map((l) => num(l.fields["loadMw"])));
  const unservedLoadMw = sum(unserved.map((l) => num(l.fields["loadMw"])));
  if (loadMw > 0) {
    if (generationMw < loadMw) {
      issues.push({
        level: "error",
        message: `Demand (${fmt(loadMw)} MW) exceeds generation capacity (${fmt(generationMw)} MW).`,
      });
    } else if (generationMw / loadMw < 1.15) {
      issues.push({
        level: "warning",
        message: "Reserve margin is under 15%, a common planning rule of thumb.",
      });
    }
  }
  return {
    generationMw,
    loadMw,
    unservedLoadMw,
    marginMw: generationMw - loadMw,
    reserveRatio: loadMw > 0 ? generationMw / loadMw : null,
    unservedLoadIds: unserved.map((l) => l.id),
    issues,
  };
}
