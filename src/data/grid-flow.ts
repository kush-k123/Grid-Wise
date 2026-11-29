import { LOAD_TYPES, SOURCE_TYPES } from "./grid-balance";
import type { WorkspaceEntry } from "./workspace";

export const FLOW_NOTE =
  "DC power-flow approximation: every kilometre of line has the same impedance, and voltage, reactive power and losses are ignored. A planning aid, not a utility study.";
export const NEAR_LIMIT_PCT = 80;

export type BranchStatus = "ok" | "near" | "overload" | "unrated";
export type FlowBranch = {
  id: string;
  name: string;
  fromName: string;
  toName: string;
  flowMw: number;
  ratingMw: number | null;
  loadingPct: number | null;
  status: BranchStatus;
};
export type FlowResult = {
  branches: FlowBranch[];
  totalLoadMw: number;
  servedLoadMw: number;
  unservedLoadMw: number;
  unservedLoadIds: string[];
  dispatchMw: Record<string, number>;
  overloadCount: number;
  maxLoadingPct: number | null;
};

const num = (value: string | undefined): number | null => {
  if (value === undefined || value.trim() === "") return null;
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 ? n : null;
};
const typeOf = (e: WorkspaceEntry) => e.fields["type"] ?? "";
const isSource = (e: WorkspaceEntry) => SOURCE_TYPES.includes(typeOf(e));
const isLoad = (e: WorkspaceEntry) => LOAD_TYPES.includes(typeOf(e));
const sum = (values: (number | null)[]) => values.reduce<number>((s, v) => s + (v ?? 0), 0);

function solveLinear(a: number[][], b: number[]): number[] | null {
  const n = b.length;
  const rows = a.map((row, i) => [...row, b[i] ?? 0]);
  for (let col = 0; col < n; col++) {
    let pivot = col;
    for (let r = col + 1; r < n; r++) {
      if (Math.abs(rows[r]?.[col] ?? 0) > Math.abs(rows[pivot]?.[col] ?? 0)) pivot = r;
    }
    const pivotRow = rows[pivot];
    const colRow = rows[col];
    if (!pivotRow || !colRow || Math.abs(pivotRow[col] ?? 0) < 1e-12) return null;
    rows[pivot] = colRow;
    rows[col] = pivotRow;
    for (let r = col + 1; r < n; r++) {
      const row = rows[r];
      if (!row) continue;
      const factor = (row[col] ?? 0) / (pivotRow[col] ?? 1);
      if (factor === 0) continue;
      for (let c = col; c <= n; c++) row[c] = (row[c] ?? 0) - factor * (pivotRow[c] ?? 0);
    }
  }
  const x = new Array<number>(n).fill(0);
  for (let r = n - 1; r >= 0; r--) {
    const row = rows[r] as number[];
    let s = row[n] ?? 0;
    for (let c = r + 1; c < n; c++) s -= (row[c] ?? 0) * (x[c] ?? 0);
    x[r] = s / (row[r] ?? 1);
  }
  return x;
}

export function solveFlow(entries: WorkspaceEntry[]): FlowResult {
  const assets = entries.filter((e) => e.kind === "asset");
  const byId = new Map(assets.map((a) => [a.id, a] as const));
  type Branch = { entry: WorkspaceEntry; from: string; to: string; b: number };
  const branches: Branch[] = [];
  for (const c of entries) {
    if (c.kind !== "connection") continue;
    const from = c.fields["from"] ?? "";
    const to = c.fields["to"] ?? "";
    if (from === to || !byId.has(from) || !byId.has(to)) continue;
    const length = num(c.fields["lengthKm"]);
    branches.push({ entry: c, from, to, b: 1 / (length !== null && length > 0 ? length : 1) });
  }
  const adjacency = new Map<string, string[]>(assets.map((a) => [a.id, []] as const));
  for (const br of branches) {
    adjacency.get(br.from)?.push(br.to);
    adjacency.get(br.to)?.push(br.from);
  }

  const seen = new Set<string>();
  const flows = new Map<string, number>();
  const dispatchMw: Record<string, number> = {};
  const unservedLoadIds: string[] = [];
  let totalLoadMw = 0;
  let servedLoadMw = 0;

  for (const start of assets) {
    if (seen.has(start.id)) continue;
    const component: WorkspaceEntry[] = [];
    const stack = [start.id];
    seen.add(start.id);
    while (stack.length > 0) {
      const id = stack.pop() as string;
      const asset = byId.get(id);
      if (asset) component.push(asset);
      for (const next of adjacency.get(id) ?? []) {
        if (!seen.has(next)) {
          seen.add(next);
          stack.push(next);
        }
      }
    }
    const sources = component.filter(isSource);
    const loads = component.filter(isLoad);
    const capacity = sum(sources.map((s) => num(s.fields["capacityMw"])));
    const demand = sum(loads.map((l) => num(l.fields["loadMw"])));
    const served = capacity > 0 ? Math.min(demand, capacity) : 0;
    const fraction = demand > 0 ? served / demand : 0;
    totalLoadMw += demand;
    servedLoadMw += served;

    const injection = new Map<string, number>();
    for (const s of sources) {
      const dispatch = capacity > 0 ? (num(s.fields["capacityMw"]) ?? 0) * (served / capacity) : 0;
      dispatchMw[s.id] = dispatch;
      injection.set(s.id, dispatch);
    }
    for (const l of loads) {
      injection.set(l.id, -(num(l.fields["loadMw"]) ?? 0) * fraction);
      if (fraction < 1 - 1e-9 && (num(l.fields["loadMw"]) ?? 0) > 0) unservedLoadIds.push(l.id);
    }

    const index = new Map(component.map((a, i) => [a.id, i] as const));
    const inside = branches.filter((br) => index.has(br.from) && index.has(br.to));
    const n = component.length;
    if (n < 2 || inside.length === 0) continue;
    const laplacian = Array.from({ length: n }, () => new Array<number>(n).fill(0));
    for (const br of inside) {
      const i = index.get(br.from) as number;
      const j = index.get(br.to) as number;
      (laplacian[i] as number[])[i] = ((laplacian[i] as number[])[i] ?? 0) + br.b;
      (laplacian[j] as number[])[j] = ((laplacian[j] as number[])[j] ?? 0) + br.b;
      (laplacian[i] as number[])[j] = ((laplacian[i] as number[])[j] ?? 0) - br.b;
      (laplacian[j] as number[])[i] = ((laplacian[j] as number[])[i] ?? 0) - br.b;
    }
    const reduced = laplacian.slice(1).map((row) => row.slice(1));
    const rhs = component.slice(1).map((a) => injection.get(a.id) ?? 0);
    const solved = solveLinear(reduced, rhs);
    if (!solved) continue;
    const theta = [0, ...solved];
    for (const br of inside) {
      const i = index.get(br.from) as number;
      const j = index.get(br.to) as number;
      flows.set(br.entry.id, ((theta[i] ?? 0) - (theta[j] ?? 0)) * br.b);
    }
  }

  const result: FlowBranch[] = branches.map((br) => {
    const raw = flows.get(br.entry.id) ?? 0;
    const flowMw = Math.abs(raw) < 1e-9 ? 0 : raw;
    const rating = num(br.entry.fields["ratingMw"]);
    const rated = rating !== null && rating > 0 ? rating : null;
    const loadingPct = rated === null ? null : (Math.abs(flowMw) / rated) * 100;
    const status: BranchStatus =
      loadingPct === null
        ? "unrated"
        : loadingPct > 100.0001
          ? "overload"
          : loadingPct >= NEAR_LIMIT_PCT
            ? "near"
            : "ok";
    return {
      id: br.entry.id,
      name: br.entry.name,
      fromName: byId.get(br.from)?.name ?? "",
      toName: byId.get(br.to)?.name ?? "",
      flowMw,
      ratingMw: rated,
      loadingPct,
      status,
    };
  });
  const loadings = result.map((b) => b.loadingPct).filter((p): p is number => p !== null);
  return {
    branches: result,
    totalLoadMw,
    servedLoadMw,
    unservedLoadMw: Math.max(0, totalLoadMw - servedLoadMw),
    unservedLoadIds,
    dispatchMw,
    overloadCount: result.filter((b) => b.status === "overload").length,
    maxLoadingPct: loadings.length > 0 ? Math.max(...loadings) : null,
  };
}

export type Contingency = {
  label: string;
  kind: "line" | "generator";
  extraUnservedMw: number;
  newOverloads: string[];
  maxLoadingPct: number | null;
  secure: boolean;
};
export type N1Report = {
  base: FlowResult;
  items: Contingency[];
  insecureCount: number;
  total: number;
};

export function runN1(entries: WorkspaceEntry[]): N1Report {
  const base = solveFlow(entries);
  const baseOverloaded = new Set(
    base.branches.filter((b) => b.status === "overload").map((b) => b.id),
  );
  const items: Contingency[] = [];
  const evaluate = (label: string, kind: Contingency["kind"], variant: WorkspaceEntry[]) => {
    const res = solveFlow(variant);
    const extraUnservedMw = Math.max(0, res.unservedLoadMw - base.unservedLoadMw);
    const newOverloads = res.branches
      .filter((b) => b.status === "overload" && !baseOverloaded.has(b.id))
      .map((b) => b.name);
    items.push({
      label,
      kind,
      extraUnservedMw,
      newOverloads,
      maxLoadingPct: res.maxLoadingPct,
      secure: extraUnservedMw < 0.01 && newOverloads.length === 0,
    });
  };
  for (const branch of base.branches) {
    evaluate(
      `Lose line "${branch.name}"`,
      "line",
      entries.filter((e) => e.id !== branch.id),
    );
  }
  for (const entry of entries) {
    if (entry.kind !== "asset" || !isSource(entry) || (num(entry.fields["capacityMw"]) ?? 0) <= 0) {
      continue;
    }
    evaluate(
      `Lose "${entry.name}"`,
      "generator",
      entries.map((e) =>
        e.id === entry.id ? { ...e, fields: { ...e.fields, capacityMw: "0" } } : e,
      ),
    );
  }
  items.sort(
    (a, b) =>
      Number(a.secure) - Number(b.secure) ||
      b.extraUnservedMw - a.extraUnservedMw ||
      b.newOverloads.length - a.newOverloads.length,
  );
  return { base, items, insecureCount: items.filter((i) => !i.secure).length, total: items.length };
}

export type ScenarioApplication = { entries: WorkspaceEntry[]; note: string; changed: boolean };

export function applyScenario(
  entries: WorkspaceEntry[],
  scenario: WorkspaceEntry | null,
): ScenarioApplication {
  if (!scenario) return { entries, note: "Baseline: no scenario applied.", changed: false };
  const type = scenario.fields["type"] ?? "";
  const scope = (scenario.fields["scope"] ?? "").trim().toLowerCase();
  const rawIntensity = Number(scenario.fields["intensity"]);
  const hasIntensity = Number.isFinite(rawIntensity) && rawIntensity > 0;
  const percent = (fallback: number, max: number) =>
    Math.min(max, hasIntensity ? rawIntensity : fallback);
  const scaled = (e: WorkspaceEntry, key: string, factor: number): WorkspaceEntry => {
    const v = num(e.fields[key]);
    return v === null
      ? e
      : { ...e, fields: { ...e.fields, [key]: String(Math.round(v * factor * 1000) / 1000) } };
  };
  const assets = entries.filter((e) => e.kind === "asset");
  const unchanged = (note: string): ScenarioApplication => ({ entries, note, changed: false });
  const scaleWhere = (
    test: (e: WorkspaceEntry) => boolean,
    key: string,
    factor: number,
  ): WorkspaceEntry[] =>
    entries.map((e) => (e.kind === "asset" && test(e) ? scaled(e, key, factor) : e));

  if (type === "Heat wave" || type === "Demand surge") {
    const p = percent(20, 300);
    return {
      entries: scaleWhere(isLoad, "loadMw", 1 + p / 100),
      note: `All loads raised by ${p}%.`,
      changed: true,
    };
  }
  if (type === "Increased EV adoption") {
    const p = percent(20, 300);
    return {
      entries: scaleWhere((e) => typeOf(e) === "Residential", "loadMw", 1 + p / 100),
      note: `Residential loads raised by ${p}%.`,
      changed: true,
    };
  }
  if (type === "Increased solar generation" || type === "Battery deployment") {
    const kind = type === "Battery deployment" ? "Battery" : "Solar";
    const p = percent(25, 300);
    if (!assets.some((a) => typeOf(a) === kind)) {
      return unchanged(`No ${kind.toLowerCase()} assets in this grid, so nothing changes.`);
    }
    return {
      entries: scaleWhere((e) => typeOf(e) === kind, "capacityMw", 1 + p / 100),
      note: `${kind} capacity raised by ${p}%.`,
      changed: true,
    };
  }
  if (type === "Generator outage") {
    const p = percent(100, 100);
    const gens = assets.filter((a) => typeOf(a) === "Generation");
    const target =
      (scope ? gens.find((g) => g.name.toLowerCase().includes(scope)) : undefined) ??
      [...gens].sort(
        (a, b) => (num(b.fields["capacityMw"]) ?? 0) - (num(a.fields["capacityMw"]) ?? 0),
      )[0];
    if (!target) return unchanged("No generation asset to take offline.");
    return {
      entries: entries.map((e) => (e.id === target.id ? scaled(e, "capacityMw", 1 - p / 100) : e)),
      note: `"${target.name}" loses ${p}% of its capacity.`,
      changed: true,
    };
  }
  if (type === "Transmission line outage") {
    const base = solveFlow(entries);
    const matches = scope
      ? base.branches.find((b) =>
          [b.name, b.fromName, b.toName].some((n) => n.toLowerCase().includes(scope)),
        )
      : undefined;
    const target =
      matches ?? [...base.branches].sort((a, b) => Math.abs(b.flowMw) - Math.abs(a.flowMw))[0];
    if (!target) return unchanged("No connection to take out of service.");
    return {
      entries: entries.filter((e) => e.id !== target.id),
      note: `Line "${target.name}" is out of service.`,
      changed: true,
    };
  }
  return unchanged(
    `"${type || "This scenario"}" has no electrical model yet, so the grid is unchanged.`,
  );
}
