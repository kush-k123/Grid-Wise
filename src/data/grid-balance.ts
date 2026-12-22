import type { WorkspaceEntry } from "./workspace";
import {
  LOAD_TYPES,
  SOURCE_TYPES,
  STORAGE_TYPES,
  CONVERTER_TYPES,
  type GridIssue,
  type DemandBreakdown,
  isLoadAsset,
  isSourceAsset,
  isStorageAsset,
  isConverterAsset,
  readFiniteNumber,
  validateGridEntries,
  modelAssumptions,
} from "./grid-validation";
import { solveFlow } from "./grid-flow";

export {
  LOAD_TYPES,
  SOURCE_TYPES,
  STORAGE_TYPES,
  CONVERTER_TYPES,
  type GridIssue,
  type DemandBreakdown,
};

export const ANALYSIS_NOTE =
  "Topology, capacity, storage, and a lossless DC power-flow approximation. Installed capacity is separate from available and dispatched output; battery MW is not counted as permanent generation, and battery MWh limits energy over time.";

export type GridBalance = {
  generationMw: number;
  installedGenerationMw: number;
  availableGenerationMw: number;
  dispatchedGenerationMw: number;
  solarMw: number;
  solarAvailableMw: number;
  solarDispatchedMw: number;
  renewableCurtailmentMw: number;
  batteryPowerMw: number;
  batteryEnergyMwh: number;
  batteryDischargeMw: number;
  batteryChargeMw: number;
  loadMw: number;
  servedLoadMw: number;
  unservedLoadMw: number;
  loadByType: DemandBreakdown;
  unservedLoadIds: string[];
  marginMw: number;
  netMarginMw: number;
  reserveRatio: number | null;
  lossesMw: number;
  balanceResidualMw: number;
  converged: boolean;
  assumptions: string[];
  issues: GridIssue[];
};

const fmt = (n: number) => Number(n.toFixed(2)).toString();

export function analyzeGrid(entries: WorkspaceEntry[]): GridBalance {
  const assets = entries.filter((entry) => entry.kind === "asset");
  const connections = entries.filter((entry) => entry.kind === "connection");
  const issues = validateGridEntries(entries);
  const byId = new Map<string, WorkspaceEntry>();
  for (const asset of assets) if (!byId.has(asset.id)) byId.set(asset.id, asset);

  const adjacency = new Map<string, Set<string>>(
    assets.map((asset) => [asset.id, new Set<string>()] as const),
  );
  for (const connection of connections) {
    const from = connection.fields["from"] ?? "";
    const to = connection.fields["to"] ?? "";
    if (!from || !to || from === to || !byId.has(from) || !byId.has(to)) continue;
    adjacency.get(from)?.add(to);
    adjacency.get(to)?.add(from);
  }

  const supplyAssets = assets.filter((asset) => isSourceAsset(asset) || isStorageAsset(asset));
  const loads = assets.filter(isLoadAsset);
  const reached = new Set<string>(supplyAssets.map((asset) => asset.id));
  const queue = [...reached];
  for (let i = 0; i < queue.length; i++) {
    for (const next of adjacency.get(queue[i] as string) ?? []) {
      if (!reached.has(next)) {
        reached.add(next);
        queue.push(next);
      }
    }
  }
  const disconnected = loads.filter((load) => !reached.has(load.id));
  if (loads.length > 0 && supplyAssets.length === 0) {
    issues.push({
      level: "error",
      code: "no-supply",
      message: "There is no generation, solar or battery asset to supply the loads.",
    });
  } else {
    for (const load of disconnected) {
      issues.push({
        level: "error",
        code: "islanded-load",
        message: `"${load.name}" has no connection path to any generation, solar or battery asset.`,
        entryId: load.id,
      });
    }
  }

  const flow = solveFlow(entries);
  const loadMw = flow.totalLoadMw;
  const availableGenerationMw = flow.availableGenerationMw;
  const batteryPowerMw = flow.batteryPowerMw;
  const combinedSupply = availableGenerationMw + batteryPowerMw;
  if (loadMw > 0) {
    if (combinedSupply < loadMw - 1e-9) {
      issues.push({
        level: "error",
        code: "capacity-shortfall",
        message:
          batteryPowerMw > 0
            ? `Demand (${fmt(loadMw)} MW) exceeds generation capacity (${fmt(availableGenerationMw)} MW) plus ${fmt(batteryPowerMw)} MW of battery power.`
            : `Demand (${fmt(loadMw)} MW) exceeds generation capacity (${fmt(availableGenerationMw)} MW).`,
      });
    } else if (availableGenerationMw < loadMw - 1e-9) {
      issues.push({
        level: "warning",
        code: "storage-dependent",
        message: `Demand (${fmt(loadMw)} MW) exceeds available generation capacity (${fmt(availableGenerationMw)} MW); ${fmt(loadMw - availableGenerationMw)} MW of battery discharge is needed. Storage is not counted as permanent generation.`,
      });
    } else if (availableGenerationMw / loadMw < 1.15 - 1e-9) {
      issues.push({
        level: "warning",
        code: "thin-reserve",
        message: "Reserve margin is under 15%, a common planning rule of thumb.",
      });
    }
  }

  const assumptions = [...modelAssumptions(entries), ...flow.assumptions];
  return {
    generationMw: flow.installedGenerationMw,
    installedGenerationMw: flow.installedGenerationMw,
    availableGenerationMw: flow.availableGenerationMw,
    dispatchedGenerationMw: flow.dispatchedGenerationMw,
    solarMw: flow.solarInstalledMw,
    solarAvailableMw: flow.solarAvailableMw,
    solarDispatchedMw: flow.solarDispatchedMw,
    renewableCurtailmentMw: flow.renewableCurtailmentMw,
    batteryPowerMw,
    batteryEnergyMwh: flow.batteryEnergyCapacityMwh,
    batteryDischargeMw: flow.batteryDischargeMw,
    batteryChargeMw: flow.batteryChargeMw,
    loadMw,
    servedLoadMw: flow.servedLoadMw,
    unservedLoadMw: flow.unservedLoadMw,
    loadByType: flow.loadByType,
    unservedLoadIds: flow.unservedLoadIds,
    marginMw: availableGenerationMw - loadMw,
    netMarginMw: hypotheticalNetMargin(availableGenerationMw, batteryPowerMw, loadMw),
    reserveRatio: loadMw > 0 ? availableGenerationMw / loadMw : null,
    lossesMw: flow.lossesMw,
    balanceResidualMw: flow.balanceResidualMw,
    converged: flow.converged,
    assumptions: [...new Set(assumptions)],
    issues,
  };
}

function hypotheticalNetMargin(
  availableGenerationMw: number,
  batteryPowerMw: number,
  loadMw: number,
): number {
  return availableGenerationMw + batteryPowerMw - loadMw;
}

export function analyzeGridForEntries(entries: WorkspaceEntry[]): GridBalance {
  return analyzeGrid(
    entries.filter((entry) => entry.kind === "asset" || entry.kind === "connection"),
  );
}

export { readFiniteNumber };
