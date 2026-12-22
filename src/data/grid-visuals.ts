import type { WorkspaceEntry } from "./workspace";
import { NUMERICAL_TOLERANCE_MW, type BranchStatus, type FlowResult } from "./grid-flow";
import {
  isLoadAsset,
  isSourceAsset,
  isStorageAsset,
  readNonNegativeNumber,
} from "./grid-validation";

export const FLOW_ANIMATION_BASE_SECONDS = 8;
export const FLOW_ANIMATION_MAX_SPEEDUP = 2;
export const FLOW_ANIMATION_REFERENCE_MW = 100;
export const LINE_WIDTH_BASE = 2;
export const LINE_WIDTH_OUTAGE = 1.5;
export const LINE_WIDTH_MAX_EXTRA = 3.5;

export type GridLineVisualStatus = BranchStatus | "outage";
export type GridFlowDirection = "forward" | "reverse" | "none";

export type GridLineVisual = {
  id: string;
  status: GridLineVisualStatus;
  flowMw: number;
  magnitudeMw: number;
  ratingMw: number | null;
  loadingPct: number | null;
  fromId: string;
  toId: string;
  inService: boolean;
  hasFlow: boolean;
  direction: GridFlowDirection;
  flowFromId: string | null;
  flowToId: string | null;
  animationSpeed: number;
  animationDurationSec: number | null;
  strokeWidth: number;
};

export type GridNodeVisualStatus = "ok" | "warning" | "overload" | "unserved" | "outage" | "idle";

export type GridNodeVisual = {
  id: string;
  status: GridNodeVisualStatus;
  detail: string;
};

export type GridVisualState = {
  lines: Record<string, GridLineVisual>;
  nodes: Record<string, GridNodeVisual>;
};

const fmt = (n: number) => Number(n.toFixed(1)).toString();
const round2 = (n: number) => Math.round(n * 100) / 100;

export function flowDirectionFor(flowMw: number): GridFlowDirection {
  if (Math.abs(flowMw) <= NUMERICAL_TOLERANCE_MW) return "none";
  return flowMw > 0 ? "forward" : "reverse";
}

export function flowAnimationFor(flowMw: number): {
  direction: GridFlowDirection;
  magnitudeMw: number;
  hasFlow: boolean;
  animationSpeed: number;
  animationDurationSec: number | null;
} {
  const direction = flowDirectionFor(flowMw);
  const magnitudeMw = Math.abs(flowMw);
  const hasFlow = direction !== "none";
  if (!hasFlow) {
    return {
      direction,
      magnitudeMw,
      hasFlow,
      animationSpeed: 0,
      animationDurationSec: null,
    };
  }
  const relative = magnitudeMw / (magnitudeMw + FLOW_ANIMATION_REFERENCE_MW);
  const animationSpeed = 1 + FLOW_ANIMATION_MAX_SPEEDUP * relative;
  return {
    direction,
    magnitudeMw,
    hasFlow,
    animationSpeed: round2(animationSpeed),
    animationDurationSec: round2(FLOW_ANIMATION_BASE_SECONDS / animationSpeed),
  };
}

export type GridLineTone = "primary" | "warning" | "destructive" | "muted";
export type GridLineEffect = "flow" | "no-flow" | "outage";
export type GridLinePresentation = {
  tone: GridLineTone;
  effect: GridLineEffect;
  animated: boolean;
  opacity: number;
};

export function orientedFlowEndpoints<T>(
  line: Pick<GridLineVisual, "direction">,
  from: T,
  to: T,
): { start: T; end: T } {
  return line.direction === "reverse" ? { start: to, end: from } : { start: from, end: to };
}

export function gridLinePresentation(line: GridLineVisual): GridLinePresentation {
  if (!line.inService || line.status === "outage") {
    return { tone: "muted", effect: "outage", animated: false, opacity: 0.35 };
  }
  if (!line.hasFlow) {
    return { tone: "muted", effect: "no-flow", animated: false, opacity: 0.45 };
  }
  if (line.status === "overload") {
    return { tone: "destructive", effect: "flow", animated: true, opacity: 1 };
  }
  if (line.status === "near") {
    return { tone: "warning", effect: "flow", animated: true, opacity: 0.95 };
  }
  if (line.status === "unrated") {
    return { tone: "muted", effect: "flow", animated: true, opacity: 0.75 };
  }
  return { tone: "primary", effect: "flow", animated: true, opacity: 0.95 };
}

export function gridLineStrokeWidth(
  status: GridLineVisualStatus,
  loadingPct: number | null,
): number {
  if (status === "outage") return LINE_WIDTH_OUTAGE;
  if (loadingPct === null) return LINE_WIDTH_BASE;
  return round2(LINE_WIDTH_BASE + Math.min(LINE_WIDTH_MAX_EXTRA, Math.max(0, loadingPct) / 40));
}

export function gridVisualState(
  assets: WorkspaceEntry[],
  connections: WorkspaceEntry[],
  appliedEntries: WorkspaceEntry[],
  flow: FlowResult,
): GridVisualState {
  const appliedById = new Map(appliedEntries.map((entry) => [entry.id, entry] as const));
  const branchById = new Map(flow.branches.map((branch) => [branch.id, branch] as const));
  const lines: Record<string, GridLineVisual> = {};
  const incident = new Map<string, GridLineVisual[]>();

  for (const connection of connections) {
    const fromId = connection.fields["from"] ?? "";
    const toId = connection.fields["to"] ?? "";
    const branch = branchById.get(connection.id);
    const inService = appliedById.has(connection.id);
    const status: GridLineVisualStatus = !inService ? "outage" : branch ? branch.status : "unrated";
    const rawFlowMw = inService && branch ? branch.flowMw : 0;
    const flowMw = Math.abs(rawFlowMw) <= NUMERICAL_TOLERANCE_MW ? 0 : rawFlowMw;
    const animation = flowAnimationFor(flowMw);
    const hasFlow = inService && branch !== undefined && animation.hasFlow;
    const direction = hasFlow ? animation.direction : "none";
    const visual: GridLineVisual = {
      id: connection.id,
      status,
      flowMw,
      magnitudeMw: animation.magnitudeMw,
      ratingMw: branch?.ratingMw ?? null,
      loadingPct: branch?.loadingPct ?? null,
      fromId,
      toId,
      inService,
      hasFlow,
      direction,
      flowFromId: !hasFlow ? null : direction === "forward" ? fromId : toId,
      flowToId: !hasFlow ? null : direction === "forward" ? toId : fromId,
      animationSpeed: hasFlow ? animation.animationSpeed : 0,
      animationDurationSec: hasFlow ? animation.animationDurationSec : null,
      strokeWidth: gridLineStrokeWidth(status, branch?.loadingPct ?? null),
    };
    lines[connection.id] = visual;
    for (const id of [fromId, toId]) {
      if (!id) continue;
      const list = incident.get(id) ?? [];
      list.push(visual);
      incident.set(id, list);
    }
  }

  const unserved = new Set(flow.unservedLoadIds);
  const batteries = new Map(flow.batteries.map((battery) => [battery.id, battery] as const));
  const nodes: Record<string, GridNodeVisual> = {};

  for (const asset of assets) {
    const applied = appliedById.get(asset.id) ?? asset;
    const connected = incident.get(asset.id) ?? [];
    const originalCapacity = readNonNegativeNumber(asset.fields["capacityMw"]);
    const appliedCapacity = readNonNegativeNumber(applied.fields["capacityMw"]);
    const capacityOutage =
      (isSourceAsset(asset) || isStorageAsset(asset)) &&
      originalCapacity !== null &&
      originalCapacity > 0 &&
      appliedCapacity !== null &&
      appliedCapacity <= 0;
    const overloaded = connected.some((line) => line.status === "overload");
    const nearLimit = connected.some((line) => line.status === "near");
    const lineOutage = connected.some((line) => line.status === "outage");
    const battery = batteries.get(asset.id);
    const dispatched = flow.dispatchMw[asset.id] ?? 0;
    const load = readNonNegativeNumber(applied.fields["loadMw"]) ?? 0;

    let status: GridNodeVisualStatus;
    let detail: string;
    if (capacityOutage) {
      status = "outage";
      detail = "Taken out of service by the active scenario";
    } else if (isLoadAsset(asset) && unserved.has(asset.id)) {
      status = "unserved";
      detail = "Demand is not fully served in the calculated flow";
    } else if (overloaded) {
      status = "overload";
      detail = "Connected to an overloaded line";
    } else if (nearLimit) {
      status = "warning";
      detail = "Connected to a line near its limit";
    } else if (lineOutage) {
      status = "warning";
      detail = "Connected to a line out of service";
    } else if (battery && battery.dischargeMw > 0) {
      status = "ok";
      detail = `Discharging ${fmt(battery.dischargeMw)} MW`;
    } else if (battery && battery.chargeMw > 0) {
      status = "ok";
      detail = `Charging ${fmt(battery.chargeMw)} MW`;
    } else if (isSourceAsset(asset) && dispatched > 0) {
      status = "ok";
      detail = `Dispatched ${fmt(dispatched)} MW`;
    } else if (isLoadAsset(asset) && load > 0) {
      status = "ok";
      detail = "Demand is served in the calculated flow";
    } else if (connected.some((line) => line.status !== "outage")) {
      status = "ok";
      detail = "Connected in the calculated flow";
    } else {
      status = "idle";
      detail = "No calculated flow";
    }
    nodes[asset.id] = { id: asset.id, status, detail };
  }

  return { lines, nodes };
}
