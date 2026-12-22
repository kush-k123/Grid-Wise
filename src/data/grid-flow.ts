import type { WorkspaceEntry } from "./workspace";
import {
  type DemandBreakdown,
  type GridIssue,
  addToBreakdown,
  emptyDemandBreakdown,
  hasField,
  isConventionalGenerator,
  isLoadAsset,
  isSolarAsset,
  isSourceAsset,
  isStorageAsset,
  isTransformerAsset,
  loadCategory,
  modelAssumptions,
  readFiniteNumber,
  readNonNegativeNumber,
  readPositiveNumber,
  validateGridEntries,
} from "./grid-validation";

export const FLOW_NOTE =
  "Simplified lossless DC power-flow approximation: branch susceptance is 1 / lengthKm (equal per-km reactance assumed), generation and solar dispatch respect availability, batteries obey MW, MWh, SOC and efficiency limits, and loads shed when supply is short. Voltage, reactive power, resistance and losses are ignored. A planning aid, not an AC utility study.";
export const NEAR_LIMIT_PCT = 80;
export const NUMERICAL_TOLERANCE_MW = 1e-6;
export const SUPPORTED_SCENARIO_TYPES = [
  "Heat wave",
  "Demand surge",
  "Increased EV adoption",
  "Increased solar generation",
  "Battery deployment",
  "Generator outage",
  "Battery outage",
  "Transmission line outage",
] as const;
export const DEFAULT_BATTERY_ENERGY_HOURS = 1;
export const DEFAULT_BATTERY_EFFICIENCY = 0.95;
export const DEFAULT_BATTERY_INITIAL_SOC = 1;
const EPSILON = 1e-9;
const MAX_SIMULATION_STEPS = 2000;

export { type GridIssue };

export type BranchStatus = "ok" | "near" | "overload" | "unrated";
export type FlowBranch = {
  id: string;
  name: string;
  fromId: string;
  toId: string;
  fromName: string;
  toName: string;
  flowMw: number;
  ratingMw: number | null;
  loadingPct: number | null;
  status: BranchStatus;
  lengthKm: number;
};

export type BatteryFlowResult = {
  id: string;
  name: string;
  powerCapacityMw: number;
  energyCapacityMwh: number;
  initialSocPct: number;
  finalSocPct: number;
  initialEnergyMwh: number;
  finalEnergyMwh: number;
  minSocPct: number;
  chargeEfficiency: number;
  dischargeEfficiency: number;
  maxChargeMw: number;
  maxDischargeMw: number;
  dischargeMw: number;
  chargeMw: number;
};

export type FlowResult = {
  branches: FlowBranch[];
  totalLoadMw: number;
  servedLoadMw: number;
  unservedLoadMw: number;
  unservedLoadIds: string[];
  loadByType: DemandBreakdown;
  dispatchMw: Record<string, number>;
  installedGenerationMw: number;
  availableGenerationMw: number;
  dispatchedGenerationMw: number;
  solarInstalledMw: number;
  solarAvailableMw: number;
  solarDispatchedMw: number;
  renewableCurtailmentMw: number;
  batteryPowerMw: number;
  batteryEnergyCapacityMwh: number;
  batteryDischargeMw: number;
  batteryChargeMw: number;
  batteries: BatteryFlowResult[];
  overloadCount: number;
  maxLoadingPct: number | null;
  lossesMw: number;
  balanceResidualMw: number;
  converged: boolean;
  numericalIssues: string[];
  assumptions: string[];
  toleranceMw: number;
  model: "lossless-dc";
};

export type SolveOptions = {
  durationHours?: number;
  batteryEnergyMwh?: Record<string, number>;
};

export type ContingencyKind = "line" | "generator" | "transformer" | "battery";
export type Contingency = {
  label: string;
  kind: ContingencyKind;
  componentId: string;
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

export type ScenarioApplication = {
  entries: WorkspaceEntry[];
  note: string;
  changed: boolean;
  type: string;
  intensityPct: number | null;
  scopeKind: "all" | "city" | "target" | "unresolved";
  targetIds: string[];
  validationIssue: string | null;
};

type SourceParams = {
  entry: WorkspaceEntry;
  installedMw: number;
  availability: number;
  availableMw: number;
  solar: boolean;
};

type BatteryParams = {
  entry: WorkspaceEntry;
  powerCapacityMw: number;
  energyCapacityMwh: number;
  minSocPct: number;
  initialSocPct: number;
  minEnergyMwh: number;
  initialEnergyMwh: number;
  chargeEfficiency: number;
  dischargeEfficiency: number;
  maxChargeMw: number;
  maxDischargeMw: number;
};

const fmt = (n: number) => Number(n.toFixed(2)).toString();

function parseAvailabilityFactor(entry: WorkspaceEntry): number {
  if (!hasField(entry, "availabilityPct")) return 1;
  const pct = readFiniteNumber(entry.fields["availabilityPct"]);
  if (pct === null || pct < 0 || pct > 100) return 0;
  return pct / 100;
}

function sourceParams(entry: WorkspaceEntry): SourceParams {
  const installedMw = readNonNegativeNumber(entry.fields["capacityMw"]) ?? 0;
  const availability = parseAvailabilityFactor(entry);
  return {
    entry,
    installedMw,
    availability,
    availableMw: installedMw * availability,
    solar: isSolarAsset(entry),
  };
}

function parseEfficiency(entry: WorkspaceEntry, key: string): number | null {
  if (!hasField(entry, key)) return null;
  const value = readFiniteNumber(entry.fields[key]);
  if (value === null || value <= 0 || value > 100) return 0;
  return value / 100;
}

function batteryParams(entry: WorkspaceEntry): BatteryParams {
  const powerCapacityMw = readNonNegativeNumber(entry.fields["capacityMw"]) ?? 0;
  let energyCapacityMwh: number;
  if (!hasField(entry, "energyCapacityMwh")) {
    energyCapacityMwh = powerCapacityMw * DEFAULT_BATTERY_ENERGY_HOURS;
  } else {
    const raw = readFiniteNumber(entry.fields["energyCapacityMwh"]);
    energyCapacityMwh = raw !== null && raw > 0 ? raw : 0;
  }

  let chargeEfficiency = parseEfficiency(entry, "chargeEfficiencyPct");
  let dischargeEfficiency = parseEfficiency(entry, "dischargeEfficiencyPct");
  const roundTrip = parseEfficiency(entry, "roundTripEfficiencyPct");
  if (chargeEfficiency === null && dischargeEfficiency === null && roundTrip !== null) {
    const oneWay = roundTrip > 0 ? Math.sqrt(roundTrip) : 0;
    chargeEfficiency = oneWay;
    dischargeEfficiency = oneWay;
  }
  if (chargeEfficiency === null) chargeEfficiency = DEFAULT_BATTERY_EFFICIENCY;
  if (dischargeEfficiency === null) dischargeEfficiency = DEFAULT_BATTERY_EFFICIENCY;

  const parseSoc = (key: string, fallback: number): number => {
    if (!hasField(entry, key)) return fallback;
    const raw = readFiniteNumber(entry.fields[key]);
    if (raw === null || raw < 0 || raw > 100) return 0;
    return raw / 100;
  };
  const minSocPct = parseSoc("minSocPct", 0);
  const initialSocPct = parseSoc("socPct", DEFAULT_BATTERY_INITIAL_SOC);
  const minEnergyMwh = energyCapacityMwh * minSocPct;
  const initialEnergyMwh = energyCapacityMwh * initialSocPct;
  const maxChargeField = hasField(entry, "maxChargeMw")
    ? readNonNegativeNumber(entry.fields["maxChargeMw"])
    : null;
  const maxDischargeField = hasField(entry, "maxDischargeMw")
    ? readNonNegativeNumber(entry.fields["maxDischargeMw"])
    : null;
  const maxChargeMw = Math.min(
    powerCapacityMw,
    maxChargeField === null ? powerCapacityMw : maxChargeField,
  );
  const maxDischargeMw = Math.min(
    powerCapacityMw,
    maxDischargeField === null ? powerCapacityMw : maxDischargeField,
  );
  return {
    entry,
    powerCapacityMw,
    energyCapacityMwh,
    minSocPct,
    initialSocPct,
    minEnergyMwh,
    initialEnergyMwh,
    chargeEfficiency,
    dischargeEfficiency,
    maxChargeMw,
    maxDischargeMw,
  };
}

function uniqueAssets(entries: WorkspaceEntry[]): WorkspaceEntry[] {
  const byId = new Map<string, WorkspaceEntry>();
  for (const entry of entries) {
    if (entry.kind !== "asset") continue;
    if (!byId.has(entry.id)) byId.set(entry.id, entry);
  }
  return [...byId.values()];
}

function initialBatteryEnergyMap(entries: WorkspaceEntry[]): Record<string, number> {
  const result: Record<string, number> = {};
  for (const asset of uniqueAssets(entries)) {
    if (!isStorageAsset(asset)) continue;
    const params = batteryParams(asset);
    result[asset.id] = params.initialEnergyMwh;
  }
  return result;
}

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
    const diagonal = row[r] ?? 0;
    if (!Number.isFinite(diagonal) || Math.abs(diagonal) < 1e-12) return null;
    x[r] = s / diagonal;
    if (!Number.isFinite(x[r] ?? NaN)) return null;
  }
  return x;
}

function allocateCapped<T>(
  items: T[],
  limits: number[],
  amount: number,
  assign: (item: T, value: number) => void,
): number {
  if (items.length === 0 || amount <= 0) return 0;
  const totalLimit = limits.reduce(
    (sum, limit) => sum + (Number.isFinite(limit) && limit > 0 ? limit : 0),
    0,
  );
  if (totalLimit <= 0) return 0;
  const target = Math.min(amount, totalLimit);
  const scale = target / totalLimit;
  for (let i = 0; i < items.length; i++) {
    const limit = limits[i];
    assign(items[i] as T, (Number.isFinite(limit) && limit && limit > 0 ? limit : 0) * scale);
  }
  return target;
}

export function solveFlow(entries: WorkspaceEntry[], options: SolveOptions = {}): FlowResult {
  const durationRaw = options.durationHours;
  const durationHours =
    durationRaw !== undefined && Number.isFinite(durationRaw) && durationRaw > 0 ? durationRaw : 1;
  const assets = uniqueAssets(entries);
  const byId = new Map(assets.map((asset) => [asset.id, asset] as const));

  type Branch = {
    entry: WorkspaceEntry;
    from: string;
    to: string;
    b: number;
    lengthKm: number;
  };
  const branches: Branch[] = [];
  const seenBranchIds = new Set<string>();
  for (const connection of entries) {
    if (connection.kind !== "connection") continue;
    if (seenBranchIds.has(connection.id)) continue;
    const from = connection.fields["from"] ?? "";
    const to = connection.fields["to"] ?? "";
    if (!from || !to || from === to || !byId.has(from) || !byId.has(to)) continue;
    const rawLength = connection.fields["lengthKm"];
    const parsedLength = readPositiveNumber(rawLength);
    const lengthKm = parsedLength ?? 1;
    const b = 1 / lengthKm;
    if (!Number.isFinite(b) || b <= 0) continue;
    seenBranchIds.add(connection.id);
    branches.push({ entry: connection, from, to, b, lengthKm });
  }

  const adjacency = new Map<string, string[]>(assets.map((asset) => [asset.id, []] as const));
  for (const branch of branches) {
    adjacency.get(branch.from)?.push(branch.to);
    adjacency.get(branch.to)?.push(branch.from);
  }

  const assetOrder = new Map(assets.map((asset, index) => [asset.id, index] as const));
  const sourceEntries = assets.filter(isSourceAsset);
  const batteryEntries = assets.filter(isStorageAsset);
  const sourceParamsById = new Map<string, SourceParams>();
  for (const source of sourceEntries) sourceParamsById.set(source.id, sourceParams(source));
  const batteryParamsById = new Map<string, BatteryParams>();
  for (const battery of batteryEntries) batteryParamsById.set(battery.id, batteryParams(battery));

  const installedGenerationMw = sourceEntries.reduce(
    (sum, entry) => sum + (sourceParamsById.get(entry.id)?.installedMw ?? 0),
    0,
  );
  const availableGenerationMw = sourceEntries.reduce(
    (sum, entry) => sum + (sourceParamsById.get(entry.id)?.availableMw ?? 0),
    0,
  );
  const solarInstalledMw = sourceEntries
    .filter(isSolarAsset)
    .reduce((sum, entry) => sum + (sourceParamsById.get(entry.id)?.installedMw ?? 0), 0);
  const solarAvailableMw = sourceEntries
    .filter(isSolarAsset)
    .reduce((sum, entry) => sum + (sourceParamsById.get(entry.id)?.availableMw ?? 0), 0);
  const batteryPowerMw = batteryEntries.reduce(
    (sum, entry) => sum + (batteryParamsById.get(entry.id)?.powerCapacityMw ?? 0),
    0,
  );
  const batteryEnergyCapacityMwh = batteryEntries.reduce(
    (sum, entry) => sum + (batteryParamsById.get(entry.id)?.energyCapacityMwh ?? 0),
    0,
  );

  const flowByBranch = new Map<string, number>();
  const dispatchMw: Record<string, number> = {};
  for (const source of sourceEntries) dispatchMw[source.id] = 0;
  const unservedLoadIds: string[] = [];
  const unservedSeen = new Set<string>();
  const loadByType = emptyDemandBreakdown();
  const batteries: BatteryFlowResult[] = [];
  const numericalIssues: string[] = [];
  let converged = true;

  let totalLoadMw = 0;
  let servedLoadMw = 0;
  let solarDispatchedMw = 0;
  let conventionalDispatchedMw = 0;
  let renewableCurtailmentMw = 0;
  let batteryDischargeMw = 0;
  let batteryChargeMw = 0;

  const visited = new Set<string>();
  for (const start of assets) {
    if (visited.has(start.id)) continue;
    const component: WorkspaceEntry[] = [];
    const stack = [start.id];
    visited.add(start.id);
    while (stack.length > 0) {
      const id = stack.pop() as string;
      const asset = byId.get(id);
      if (asset) component.push(asset);
      for (const next of adjacency.get(id) ?? []) {
        if (!visited.has(next)) {
          visited.add(next);
          stack.push(next);
        }
      }
    }
    const componentIds = new Set(component.map((asset) => asset.id));
    const insideBranches = branches.filter(
      (branch) => componentIds.has(branch.from) && componentIds.has(branch.to),
    );

    const sources = component.filter(isSourceAsset);
    const solarSources = sources.filter(isSolarAsset);
    const conventionalSources = sources.filter(isConventionalGenerator);
    const storageAssets = component.filter(isStorageAsset);
    const loads = component.filter(isLoadAsset);

    const loadDemands = loads.map((load) => readNonNegativeNumber(load.fields["loadMw"]) ?? 0);
    const demand = loadDemands.reduce((sum, value) => sum + value, 0);
    totalLoadMw += demand;
    loads.forEach((load, index) => {
      addToBreakdown(loadByType, loadCategory(load), loadDemands[index] ?? 0);
    });

    const solarParams = solarSources.map((entry) => sourceParamsById.get(entry.id) as SourceParams);
    const conventionalParams = conventionalSources.map(
      (entry) => sourceParamsById.get(entry.id) as SourceParams,
    );
    const solarAvailable = solarParams.reduce((sum, source) => sum + source.availableMw, 0);
    const conventionalAvailable = conventionalParams.reduce(
      (sum, source) => sum + source.availableMw,
      0,
    );

    type RuntimeBattery = {
      params: BatteryParams;
      currentEnergyMwh: number;
      dischargeLimitMw: number;
      chargeLimitMw: number;
      dischargeMw: number;
      chargeMw: number;
    };
    const runtimeBatteries: RuntimeBattery[] = storageAssets.map((asset) => {
      const params = batteryParamsById.get(asset.id) as BatteryParams;
      const override = options.batteryEnergyMwh?.[asset.id];
      const overrideEnergy =
        override !== undefined && Number.isFinite(override) && override >= 0
          ? override
          : params.initialEnergyMwh;
      const currentEnergyMwh = Math.min(params.energyCapacityMwh, Math.max(0, overrideEnergy));
      const usableEnergyMwh = Math.max(0, currentEnergyMwh - params.minEnergyMwh);
      const energyLimitedDischarge =
        params.dischargeEfficiency > 0 && durationHours > 0
          ? (usableEnergyMwh * params.dischargeEfficiency) / durationHours
          : 0;
      const dischargeLimitMw = Math.max(0, Math.min(params.maxDischargeMw, energyLimitedDischarge));
      const headroomMwh = Math.max(0, params.energyCapacityMwh - currentEnergyMwh);
      const energyLimitedCharge =
        params.chargeEfficiency > 0 && durationHours > 0
          ? headroomMwh / (params.chargeEfficiency * durationHours)
          : 0;
      const chargeLimitMw = Math.max(0, Math.min(params.maxChargeMw, energyLimitedCharge));
      return {
        params,
        currentEnergyMwh,
        dischargeLimitMw,
        chargeLimitMw,
        dischargeMw: 0,
        chargeMw: 0,
      };
    });

    const solarDispatchById = new Map<string, number>();
    const conventionalDispatchById = new Map<string, number>();
    let solarDispatched = 0;
    let conventionalDispatched = 0;
    let totalCharge = 0;
    let totalDischarge = 0;
    let curtailment = 0;
    let served = 0;

    if (solarAvailable >= demand) {
      const surplusSolar = solarAvailable - demand;
      totalCharge = allocateCapped(
        runtimeBatteries,
        runtimeBatteries.map((battery) => battery.chargeLimitMw),
        surplusSolar,
        (battery, value) => {
          battery.chargeMw = value;
        },
      );
      solarDispatched = demand + totalCharge;
      served = demand;
      curtailment = Math.max(0, solarAvailable - solarDispatched);
      allocateCapped(
        solarParams,
        solarParams.map((source) => source.availableMw),
        solarDispatched,
        (source, value) => solarDispatchById.set(source.entry.id, value),
      );
    } else {
      solarDispatched = solarAvailable;
      allocateCapped(
        solarParams,
        solarParams.map((source) => source.availableMw),
        solarDispatched,
        (source, value) => solarDispatchById.set(source.entry.id, value),
      );
      const afterSolar = Math.max(0, demand - solarDispatched);
      conventionalDispatched = allocateCapped(
        conventionalParams,
        conventionalParams.map((source) => source.availableMw),
        afterSolar,
        (source, value) => conventionalDispatchById.set(source.entry.id, value),
      );
      const afterConventional = Math.max(0, afterSolar - conventionalDispatched);
      totalDischarge = allocateCapped(
        runtimeBatteries,
        runtimeBatteries.map((battery) => battery.dischargeLimitMw),
        afterConventional,
        (battery, value) => {
          battery.dischargeMw = value;
        },
      );
      served = Math.max(0, demand - Math.max(0, afterConventional - totalDischarge));
      curtailment = 0;
    }

    solarDispatchedMw += solarDispatched;
    conventionalDispatchedMw += conventionalDispatched;
    renewableCurtailmentMw += curtailment;
    batteryChargeMw += totalCharge;
    batteryDischargeMw += totalDischarge;
    servedLoadMw += served;

    for (const [id, value] of solarDispatchById) dispatchMw[id] = value;
    for (const [id, value] of conventionalDispatchById) dispatchMw[id] = value;

    const servedFraction = demand > 0 ? Math.min(1, Math.max(0, served / demand)) : 0;
    if (servedFraction < 1 - 1e-9) {
      loads.forEach((load, index) => {
        if ((loadDemands[index] ?? 0) > 0 && !unservedSeen.has(load.id)) {
          unservedSeen.add(load.id);
          unservedLoadIds.push(load.id);
        }
      });
    }

    const injection = new Map<string, number>();
    for (const source of solarParams) {
      injection.set(source.entry.id, solarDispatchById.get(source.entry.id) ?? 0);
    }
    for (const source of conventionalParams) {
      injection.set(source.entry.id, conventionalDispatchById.get(source.entry.id) ?? 0);
    }
    loads.forEach((load, index) => {
      injection.set(load.id, -(loadDemands[index] ?? 0) * servedFraction);
    });
    for (const battery of runtimeBatteries) {
      const id = battery.params.entry.id;
      injection.set(id, battery.dischargeMw - battery.chargeMw);
      let finalEnergy = battery.currentEnergyMwh;
      if (battery.dischargeMw > 0) {
        finalEnergy =
          battery.currentEnergyMwh -
          (battery.dischargeMw * durationHours) / battery.params.dischargeEfficiency;
        finalEnergy = Math.max(battery.params.minEnergyMwh, finalEnergy);
      } else if (battery.chargeMw > 0) {
        finalEnergy =
          battery.currentEnergyMwh +
          battery.chargeMw * battery.params.chargeEfficiency * durationHours;
        finalEnergy = Math.min(battery.params.energyCapacityMwh, finalEnergy);
      }
      finalEnergy = Math.min(battery.params.energyCapacityMwh, Math.max(0, finalEnergy));
      const initialSocPct =
        battery.params.energyCapacityMwh > 0
          ? (battery.currentEnergyMwh / battery.params.energyCapacityMwh) * 100
          : 0;
      const finalSocPct =
        battery.params.energyCapacityMwh > 0
          ? (finalEnergy / battery.params.energyCapacityMwh) * 100
          : 0;
      batteries.push({
        id,
        name: battery.params.entry.name,
        powerCapacityMw: battery.params.powerCapacityMw,
        energyCapacityMwh: battery.params.energyCapacityMwh,
        initialSocPct,
        finalSocPct,
        initialEnergyMwh: battery.currentEnergyMwh,
        finalEnergyMwh: finalEnergy,
        minSocPct: battery.params.minSocPct * 100,
        chargeEfficiency: battery.params.chargeEfficiency,
        dischargeEfficiency: battery.params.dischargeEfficiency,
        maxChargeMw: battery.params.maxChargeMw,
        maxDischargeMw: battery.params.maxDischargeMw,
        dischargeMw: battery.dischargeMw,
        chargeMw: battery.chargeMw,
      });
    }

    const n = component.length;
    if (n < 2 || insideBranches.length === 0) continue;
    const index = new Map(component.map((asset, i) => [asset.id, i] as const));
    const laplacian = Array.from({ length: n }, () => new Array<number>(n).fill(0));
    for (const branch of insideBranches) {
      const i = index.get(branch.from);
      const j = index.get(branch.to);
      if (i === undefined || j === undefined) continue;
      const rowI = laplacian[i] as number[];
      const rowJ = laplacian[j] as number[];
      rowI[i] = (rowI[i] ?? 0) + branch.b;
      rowJ[j] = (rowJ[j] ?? 0) + branch.b;
      rowI[j] = (rowI[j] ?? 0) - branch.b;
      rowJ[i] = (rowJ[i] ?? 0) - branch.b;
    }
    const reduced = laplacian.slice(1).map((row) => row.slice(1));
    const rhs = component.slice(1).map((asset) => injection.get(asset.id) ?? 0);
    const solved = solveLinear(reduced, rhs);
    if (!solved) {
      converged = false;
      numericalIssues.push(
        `DC power-flow matrix could not be solved for component starting at "${start.name}" (singular or non-finite).`,
      );
      continue;
    }
    const theta = [0, ...solved];
    const componentFlows = new Map<string, number>();
    for (const branch of insideBranches) {
      const i = index.get(branch.from) as number;
      const j = index.get(branch.to) as number;
      const value = ((theta[i] ?? 0) - (theta[j] ?? 0)) * branch.b;
      if (!Number.isFinite(value)) {
        converged = false;
        numericalIssues.push(`Non-finite flow computed for branch "${branch.entry.name}".`);
        continue;
      }
      componentFlows.set(branch.entry.id, Math.abs(value) < EPSILON ? 0 : value);
      flowByBranch.set(branch.entry.id, Math.abs(value) < EPSILON ? 0 : value);
    }
    let maxResidual = 0;
    for (const asset of component) {
      const expected = injection.get(asset.id) ?? 0;
      let actual = 0;
      for (const branch of insideBranches) {
        const flow = componentFlows.get(branch.entry.id) ?? 0;
        if (branch.from === asset.id) actual += flow;
        else if (branch.to === asset.id) actual -= flow;
      }
      maxResidual = Math.max(maxResidual, Math.abs(expected - actual));
    }
    if (maxResidual > NUMERICAL_TOLERANCE_MW) {
      converged = false;
      numericalIssues.push(
        `DC power-flow residual ${maxResidual.toExponential(2)} MW exceeds tolerance ${NUMERICAL_TOLERANCE_MW} MW.`,
      );
    }
  }

  const resultBranches: FlowBranch[] = branches.map((branch) => {
    const raw = flowByBranch.get(branch.entry.id) ?? 0;
    const flowMw = Math.abs(raw) < EPSILON ? 0 : raw;
    const ratingRaw = branch.entry.fields["ratingMw"];
    const ratingParsed = readPositiveNumber(ratingRaw);
    const rating = ratingParsed !== null && ratingParsed > 0 ? ratingParsed : null;
    const loadingPct = rating === null ? null : (Math.abs(flowMw) / rating) * 100;
    const status: BranchStatus =
      loadingPct === null
        ? "unrated"
        : loadingPct > 100.0001
          ? "overload"
          : loadingPct >= NEAR_LIMIT_PCT
            ? "near"
            : "ok";
    return {
      id: branch.entry.id,
      name: branch.entry.name,
      fromId: branch.from,
      toId: branch.to,
      fromName: byId.get(branch.from)?.name ?? "",
      toName: byId.get(branch.to)?.name ?? "",
      flowMw,
      ratingMw: rating,
      loadingPct,
      status,
      lengthKm: branch.lengthKm,
    };
  });
  const loadings = resultBranches
    .map((branch) => branch.loadingPct)
    .filter((value): value is number => value !== null);
  const dispatchedGenerationMw = solarDispatchedMw + conventionalDispatchedMw;
  const balanceResidualMw =
    dispatchedGenerationMw + batteryDischargeMw - (servedLoadMw + batteryChargeMw);
  if (Math.abs(balanceResidualMw) > NUMERICAL_TOLERANCE_MW) {
    converged = false;
    numericalIssues.push(
      `Power conservation residual ${balanceResidualMw.toExponential(2)} MW exceeds tolerance ${NUMERICAL_TOLERANCE_MW} MW.`,
    );
  }
  for (const [id, value] of Object.entries(dispatchMw)) {
    if (!Number.isFinite(value)) {
      dispatchMw[id] = 0;
      converged = false;
      numericalIssues.push(`Non-finite dispatch computed for "${byId.get(id)?.name ?? id}".`);
    }
  }
  const assumptions = modelAssumptions(entries);
  if (durationRaw !== undefined && durationRaw !== durationHours) {
    assumptions.push("Invalid solver duration was replaced with 1 hour.");
  }

  return {
    branches: resultBranches,
    totalLoadMw,
    servedLoadMw,
    unservedLoadMw: Math.max(0, totalLoadMw - servedLoadMw),
    unservedLoadIds: [...unservedLoadIds].sort(
      (a, b) =>
        (assetOrder.get(a) ?? Number.MAX_SAFE_INTEGER) -
        (assetOrder.get(b) ?? Number.MAX_SAFE_INTEGER),
    ),
    loadByType,
    dispatchMw,
    installedGenerationMw,
    availableGenerationMw,
    dispatchedGenerationMw,
    solarInstalledMw,
    solarAvailableMw,
    solarDispatchedMw,
    renewableCurtailmentMw,
    batteryPowerMw,
    batteryEnergyCapacityMwh,
    batteryDischargeMw,
    batteryChargeMw,
    batteries,
    overloadCount: resultBranches.filter((branch) => branch.status === "overload").length,
    maxLoadingPct: loadings.length > 0 ? Math.max(...loadings) : null,
    lossesMw: 0,
    balanceResidualMw,
    converged,
    numericalIssues,
    assumptions: [...new Set(assumptions)],
    toleranceMw: NUMERICAL_TOLERANCE_MW,
    model: "lossless-dc",
  };
}

function contingencyVariant(
  entries: WorkspaceEntry[],
  predicate: (entry: WorkspaceEntry) => boolean,
  patch: (entry: WorkspaceEntry) => WorkspaceEntry,
): WorkspaceEntry[] {
  return entries.map((entry) =>
    entry.kind === "asset" && predicate(entry) ? patch(entry) : entry,
  );
}

export function runN1(entries: WorkspaceEntry[]): N1Report {
  const base = solveFlow(entries);
  const baseOverloaded = new Set(
    base.branches.filter((branch) => branch.status === "overload").map((branch) => branch.id),
  );
  const items: Contingency[] = [];
  const evaluate = (
    label: string,
    kind: ContingencyKind,
    componentId: string,
    variant: WorkspaceEntry[],
  ) => {
    const res = solveFlow(variant);
    const extraUnservedMw = Math.max(0, res.unservedLoadMw - base.unservedLoadMw);
    const newOverloads = res.branches
      .filter((branch) => branch.status === "overload" && !baseOverloaded.has(branch.id))
      .map((branch) => branch.name);
    items.push({
      label,
      kind,
      componentId,
      extraUnservedMw,
      newOverloads,
      maxLoadingPct: res.maxLoadingPct,
      secure: extraUnservedMw < 0.01 && newOverloads.length === 0 && res.converged,
    });
  };

  for (const branch of base.branches) {
    evaluate(
      `Lose line "${branch.name}"`,
      "line",
      branch.id,
      entries.filter((entry) => entry.id !== branch.id),
    );
  }
  for (const entry of uniqueAssets(entries)) {
    if (!isSourceAsset(entry)) continue;
    const params = sourceParams(entry);
    if (params.installedMw <= 0) continue;
    evaluate(
      `Lose "${entry.name}"`,
      "generator",
      entry.id,
      contingencyVariant(
        entries,
        (asset) => asset.id === entry.id,
        (asset) => ({ ...asset, fields: { ...asset.fields, capacityMw: "0" } }),
      ),
    );
  }
  for (const entry of uniqueAssets(entries)) {
    if (!isStorageAsset(entry)) continue;
    const params = batteryParams(entry);
    if (params.powerCapacityMw <= 0 && params.energyCapacityMwh <= 0) continue;
    evaluate(
      `Lose battery "${entry.name}"`,
      "battery",
      entry.id,
      contingencyVariant(
        entries,
        (asset) => asset.id === entry.id,
        (asset) => ({
          ...asset,
          fields: {
            ...asset.fields,
            capacityMw: "0",
            energyCapacityMwh: "0",
            maxChargeMw: "0",
            maxDischargeMw: "0",
          },
        }),
      ),
    );
  }
  for (const entry of uniqueAssets(entries)) {
    if (!isTransformerAsset(entry)) continue;
    const incident = (candidate: WorkspaceEntry) =>
      candidate.kind === "connection" &&
      (candidate.fields["from"] === entry.id || candidate.fields["to"] === entry.id);
    evaluate(
      `Lose transformer "${entry.name}"`,
      "transformer",
      entry.id,
      entries.filter((candidate) => candidate.id !== entry.id && !incident(candidate)),
    );
  }

  items.sort(
    (a, b) =>
      Number(a.secure) - Number(b.secure) ||
      b.extraUnservedMw - a.extraUnservedMw ||
      b.newOverloads.length - a.newOverloads.length,
  );
  return {
    base,
    items,
    insecureCount: items.filter((item) => !item.secure).length,
    total: items.length,
  };
}

export type ScenarioSimulationStep = {
  index: number;
  hour: number;
  durationHours: number;
  flow: FlowResult;
  batterySocPct: Record<string, number>;
};

export type ScenarioSimulation = {
  scenarioId: string | null;
  scenarioName: string;
  scenarioType: string;
  changed: boolean;
  note: string;
  durationHours: number;
  timeStepHours: number;
  steps: ScenarioSimulationStep[];
  totals: {
    demandMwh: number;
    servedMwh: number;
    unservedMwh: number;
    availableGenerationMwh: number;
    dispatchedGenerationMwh: number;
    solarMwh: number;
    curtailmentMwh: number;
    batteryDischargeMwh: number;
    batteryChargeMwh: number;
    lossesMwh: number;
    balanceResidualMwh: number;
  };
  maxUnservedMw: number;
  minSocPct: Record<string, number>;
  finalSocPct: Record<string, number>;
  converged: boolean;
  assumptions: string[];
  validationIssues: GridIssue[];
};

const ALL_SCOPE_TOKENS = [
  "all",
  "all areas",
  "whole grid",
  "entire grid",
  "system",
  "grid",
  "network",
  "all loads",
];

type ParsedScope =
  | { kind: "all" }
  | { kind: "city"; cityId: string }
  | { kind: "asset"; id: string }
  | { kind: "connection"; id: string }
  | { kind: "legacy"; text: string };

type ScopeResolution = {
  kind: "all" | "city" | "target" | "unresolved";
  entries: WorkspaceEntry[];
  targetIds: string[];
  validationIssue: string | null;
};

function isAllScope(scope: string): boolean {
  const normalized = scope.trim().toLowerCase();
  return !normalized || ALL_SCOPE_TOKENS.includes(normalized);
}

function parseScope(scope: string): ParsedScope {
  const trimmed = scope.trim();
  if (isAllScope(trimmed)) return { kind: "all" };
  const lower = trimmed.toLowerCase();
  if (lower.startsWith("city:")) return { kind: "city", cityId: trimmed.slice(5).trim() };
  if (lower.startsWith("asset:")) return { kind: "asset", id: trimmed.slice(6).trim() };
  if (lower.startsWith("connection:")) {
    return { kind: "connection", id: trimmed.slice(11).trim() };
  }
  return { kind: "legacy", text: trimmed };
}

function unresolvedScope(message: string): ScopeResolution {
  return { kind: "unresolved", entries: [], targetIds: [], validationIssue: message };
}

function resolveScope(
  entries: WorkspaceEntry[],
  rawScope: string,
  candidates: WorkspaceEntry[],
  noun: string,
): ScopeResolution {
  const parsed = parseScope(rawScope);
  if (parsed.kind === "all") {
    return {
      kind: "all",
      entries: candidates,
      targetIds: candidates.map((entry) => entry.id),
      validationIssue: null,
    };
  }
  if (parsed.kind === "city") {
    if (!parsed.cityId) return unresolvedScope("City scope must include a city id, e.g. city:123.");
    const matched = candidates.filter(
      (entry) => (entry.fields["cityId"]?.trim() ?? "") === parsed.cityId,
    );
    if (matched.length === 0) {
      return unresolvedScope(
        `Scope city:${parsed.cityId} did not match any ${noun} in this network.`,
      );
    }
    return {
      kind: "city",
      entries: matched,
      targetIds: matched.map((entry) => entry.id),
      validationIssue: null,
    };
  }
  if (parsed.kind === "asset" || parsed.kind === "connection") {
    const expectedKind = parsed.kind;
    const target = entries.find((entry) => entry.id === parsed.id && entry.kind === expectedKind);
    if (!target) {
      return unresolvedScope(
        `Target ${expectedKind} "${parsed.id}" was not found in this network.`,
      );
    }
    if (!candidates.some((entry) => entry.id === target.id)) {
      return unresolvedScope(
        `Target "${target.name}" exists but cannot be affected as a ${noun} by this scenario.`,
      );
    }
    return {
      kind: "target",
      entries: [target],
      targetIds: [target.id],
      validationIssue: null,
    };
  }

  const needle = parsed.text.toLowerCase();
  const exact = entries.filter(
    (entry) => entry.id === parsed.text || entry.name.trim().toLowerCase() === needle,
  );
  const matched = candidates.filter(
    (entry) => entry.id === parsed.text || entry.name.trim().toLowerCase() === needle,
  );
  if (matched.length === 1) {
    const target = matched[0] as WorkspaceEntry;
    return {
      kind: "target",
      entries: [target],
      targetIds: [target.id],
      validationIssue: null,
    };
  }
  if (matched.length > 1) {
    return unresolvedScope(
      `Scope "${parsed.text}" matches multiple ${noun} entries; use asset:<id> or connection:<id>.`,
    );
  }
  if (exact.length > 0 && exact.every((entry) => !candidates.some((c) => c.id === entry.id))) {
    const target = exact[0] as WorkspaceEntry;
    return unresolvedScope(
      `Target "${target.name}" exists but cannot be affected as a ${noun} by this scenario.`,
    );
  }
  return unresolvedScope(
    `No ${noun} exactly matches scope "${parsed.text}". Use "all", city:<id>, asset:<id>, or connection:<id>.`,
  );
}

function scopeLabel(resolution: ScopeResolution, rawScope: string): string {
  if (resolution.kind === "all") return "all";
  if (resolution.kind === "city") return `city:${rawScope.trim().slice(5).trim()}`;
  if (resolution.entries.length === 1) return `"${resolution.entries[0]?.name ?? ""}"`;
  return `${resolution.entries.length} matched assets`;
}

export function applyScenario(
  entries: WorkspaceEntry[],
  scenario: WorkspaceEntry | null,
): ScenarioApplication {
  if (!scenario) {
    return {
      entries,
      note: "Baseline: no scenario applied.",
      changed: false,
      type: "Baseline",
      intensityPct: null,
      scopeKind: "all",
      targetIds: [],
      validationIssue: null,
    };
  }
  const type = scenario.fields["type"] ?? "";
  const scope = (scenario.fields["scope"] ?? "").trim();
  const rawIntensity = readFiniteNumber(scenario.fields["intensity"]);
  const intensityPct = rawIntensity !== null && rawIntensity >= 0 ? rawIntensity : null;
  const percent = (fallback: number, max: number) => Math.min(max, intensityPct ?? fallback);
  const scaled = (entry: WorkspaceEntry, key: string, factor: number): WorkspaceEntry => {
    const value = readNonNegativeNumber(entry.fields[key]);
    return value === null
      ? entry
      : {
          ...entry,
          fields: {
            ...entry.fields,
            [key]: String(Math.round(value * factor * 1000) / 1000),
          },
        };
  };
  const assets = uniqueAssets(entries);
  const unchanged = (note: string, resolution?: ScopeResolution): ScenarioApplication => ({
    entries,
    note,
    changed: false,
    type: type || "Other",
    intensityPct,
    scopeKind: resolution?.kind ?? "unresolved",
    targetIds: resolution?.targetIds ?? [],
    validationIssue: resolution?.validationIssue ?? null,
  });
  if (intensityPct === 0) return unchanged("Scenario intensity is 0%; the grid is unchanged.");
  const scaleSelected = (
    selected: WorkspaceEntry[],
    key: string,
    factor: number,
  ): { entries: WorkspaceEntry[]; count: number } => {
    let count = 0;
    const selectedIds = new Set(selected.map((entry) => entry.id));
    const next = entries.map((entry) => {
      if (entry.kind !== "asset" || !selectedIds.has(entry.id)) return entry;
      const scaledEntry = scaled(entry, key, factor);
      if (scaledEntry !== entry) count++;
      return scaledEntry;
    });
    return { entries: next, count };
  };
  const resolved = (resolution: ScopeResolution, note: string): ScenarioApplication => ({
    entries: resolution.entries.length ? entriesForResolution() : entries,
    note,
    changed: resolution.entries.length > 0,
    type,
    intensityPct,
    scopeKind: resolution.kind,
    targetIds: resolution.targetIds,
    validationIssue: resolution.validationIssue,
  });
  let pendingEntries = entries;
  const entriesForResolution = () => pendingEntries;

  if (type === "Heat wave" || type === "Demand surge") {
    const p = percent(20, 300);
    const resolution = resolveScope(entries, scope, assets.filter(isLoadAsset), "load");
    if (resolution.kind === "unresolved")
      return unchanged(resolution.validationIssue ?? "", resolution);
    if (resolution.entries.length === 0) {
      return unchanged("No loads with a demand value to scale.", resolution);
    }
    const result = scaleSelected(resolution.entries, "loadMw", 1 + p / 100);
    if (result.count === 0) {
      return unchanged("No selected loads have a demand value to scale.", resolution);
    }
    pendingEntries = result.entries;
    return resolved(
      resolution,
      resolution.kind === "all"
        ? `All loads raised by ${p}%.`
        : `Loads matching ${scopeLabel(resolution, scope)} raised by ${p}%.`,
    );
  }
  if (type === "Increased EV adoption") {
    const p = percent(20, 300);
    const resolution = resolveScope(
      entries,
      scope,
      assets.filter((entry) => loadCategory(entry) === "residential"),
      "residential load",
    );
    if (resolution.kind === "unresolved")
      return unchanged(resolution.validationIssue ?? "", resolution);
    if (resolution.entries.length === 0) {
      return unchanged("No residential loads to scale.", resolution);
    }
    const result = scaleSelected(resolution.entries, "loadMw", 1 + p / 100);
    if (result.count === 0) {
      return unchanged("No selected residential loads have a demand value to scale.", resolution);
    }
    pendingEntries = result.entries;
    return resolved(
      resolution,
      resolution.kind === "all"
        ? `Residential loads raised by ${p}%.`
        : `Residential loads matching ${scopeLabel(resolution, scope)} raised by ${p}%.`,
    );
  }
  if (type === "Increased solar generation") {
    const p = percent(25, 300);
    const resolution = resolveScope(entries, scope, assets.filter(isSolarAsset), "solar asset");
    if (resolution.kind === "unresolved")
      return unchanged(resolution.validationIssue ?? "", resolution);
    if (resolution.entries.length === 0) {
      return unchanged("No solar assets in this grid, so nothing changes.", resolution);
    }
    const result = scaleSelected(resolution.entries, "capacityMw", 1 + p / 100);
    if (result.count === 0) {
      return unchanged("No selected solar assets have a capacity value to scale.", resolution);
    }
    pendingEntries = result.entries;
    return resolved(
      resolution,
      resolution.kind === "all"
        ? `Solar installed capacity raised by ${p}%.`
        : `Solar capacity matching ${scopeLabel(resolution, scope)} raised by ${p}%.`,
    );
  }
  if (type === "Battery deployment") {
    const p = percent(25, 300);
    const resolution = resolveScope(entries, scope, assets.filter(isStorageAsset), "battery");
    if (resolution.kind === "unresolved")
      return unchanged(resolution.validationIssue ?? "", resolution);
    if (resolution.entries.length === 0) {
      return unchanged("No battery assets in this grid, so nothing changes.", resolution);
    }
    const selectedIds = new Set(resolution.entries.map((entry) => entry.id));
    let batteryCount = 0;
    pendingEntries = entries.map((entry) => {
      if (entry.kind !== "asset" || !selectedIds.has(entry.id)) return entry;
      let nextEntry = entry;
      for (const key of ["capacityMw", "energyCapacityMwh"]) {
        const scaledEntry = scaled(nextEntry, key, 1 + p / 100);
        if (scaledEntry !== nextEntry) {
          batteryCount++;
          nextEntry = scaledEntry;
        }
      }
      return nextEntry;
    });
    if (batteryCount === 0) {
      return unchanged("No selected battery capacity or energy values to scale.", resolution);
    }
    return resolved(
      resolution,
      resolution.kind === "all"
        ? `Battery power and entered energy capacity raised by ${p}%.`
        : `Battery power and entered energy capacity for ${scopeLabel(resolution, scope)} raised by ${p}%.`,
    );
  }
  if (type === "Generator outage") {
    const p = percent(100, 100);
    const resolution = resolveScope(
      entries,
      scope,
      assets.filter(isSourceAsset),
      "generation asset",
    );
    if (resolution.kind === "unresolved")
      return unchanged(resolution.validationIssue ?? "", resolution);
    if (resolution.entries.length === 0) {
      return unchanged("No generation assets to take offline.", resolution);
    }
    const result = scaleSelected(resolution.entries, "capacityMw", 1 - p / 100);
    if (result.count === 0) {
      return unchanged(
        "No selected generation assets have a capacity value to reduce.",
        resolution,
      );
    }
    pendingEntries = result.entries;
    return resolved(
      resolution,
      resolution.entries.length === 1
        ? `"${resolution.entries[0]?.name ?? ""}" loses ${p}% of its capacity.`
        : `${resolution.entries.length} generation assets lose ${p}% of their capacity.`,
    );
  }
  if (type === "Battery outage") {
    const p = percent(100, 100);
    const resolution = resolveScope(entries, scope, assets.filter(isStorageAsset), "battery");
    if (resolution.kind === "unresolved")
      return unchanged(resolution.validationIssue ?? "", resolution);
    if (resolution.entries.length === 0) {
      return unchanged("No battery assets to take offline.", resolution);
    }
    const selectedIds = new Set(resolution.entries.map((entry) => entry.id));
    pendingEntries = entries.map((entry) => {
      if (entry.kind !== "asset" || !selectedIds.has(entry.id)) return entry;
      const remaining = 1 - p / 100;
      const battery = batteryParams(entry);
      const scaledPower = (value: number) => String(Math.round(value * remaining * 1000) / 1000);
      return {
        ...entry,
        fields: {
          ...entry.fields,
          capacityMw: scaledPower(battery.powerCapacityMw),
          energyCapacityMwh: scaledPower(battery.energyCapacityMwh),
          maxChargeMw: scaledPower(battery.maxChargeMw),
          maxDischargeMw: scaledPower(battery.maxDischargeMw),
        },
      };
    });
    return resolved(
      resolution,
      resolution.entries.length === 1
        ? `Battery "${resolution.entries[0]?.name ?? ""}" loses ${p}% of its power capacity.`
        : `${resolution.entries.length} batteries lose ${p}% of their power capacity.`,
    );
  }
  if (type === "Transmission line outage") {
    const base = solveFlow(entries);
    const validIds = new Set(base.branches.map((branch) => branch.id));
    const validConnections = entries.filter(
      (entry) => entry.kind === "connection" && validIds.has(entry.id),
    );
    const resolution = resolveScope(entries, scope, validConnections, "connection");
    if (resolution.kind === "unresolved")
      return unchanged(resolution.validationIssue ?? "", resolution);
    if (resolution.entries.length === 0) {
      return unchanged("No connection to take out of service.", resolution);
    }
    const targetIds = new Set(resolution.targetIds);
    pendingEntries = entries.filter((entry) => !targetIds.has(entry.id));
    return resolved(
      resolution,
      resolution.entries.length === 1
        ? `Line "${resolution.entries[0]?.name ?? ""}" is out of service.`
        : `${resolution.entries.length} lines are out of service: ${resolution.entries
            .map((entry) => `"${entry.name}"`)
            .join(", ")}.`,
    );
  }
  return unchanged(
    `"${type || "This scenario"}" has no electrical model yet, so the grid is unchanged.`,
  );
}

export function simulateScenario(
  entries: WorkspaceEntry[],
  scenario: WorkspaceEntry | null,
  options: { timeStepHours?: number; durationHours?: number } = {},
): ScenarioSimulation {
  const applied = applyScenario(entries, scenario);
  const assumptions: string[] = [...modelAssumptions(applied.entries)];
  let durationHours = 1;
  if (options.durationHours !== undefined) {
    if (Number.isFinite(options.durationHours) && options.durationHours > 0) {
      durationHours = options.durationHours;
    } else {
      assumptions.push("Invalid requested duration; using 1 hour.");
    }
  } else if (scenario) {
    const raw = scenario.fields["duration"];
    if (raw === undefined || raw.trim() === "") {
      assumptions.push("Scenario duration was not entered; using 1 hour.");
    } else {
      const parsed = readFiniteNumber(raw);
      if (parsed !== null && parsed > 0) {
        durationHours = parsed;
      } else {
        assumptions.push("Invalid scenario duration; using 1 hour.");
      }
    }
  }
  let requestedStep = 1;
  if (options.timeStepHours !== undefined) {
    if (Number.isFinite(options.timeStepHours) && options.timeStepHours > 0) {
      requestedStep = options.timeStepHours;
    } else {
      assumptions.push("Invalid time step; using 1 hour.");
    }
  }
  const stepCount = Math.max(
    1,
    Math.min(MAX_SIMULATION_STEPS, Math.ceil(durationHours / requestedStep - 1e-9)),
  );
  const timeStepHours = durationHours / stepCount;
  if (stepCount === MAX_SIMULATION_STEPS && durationHours / requestedStep > MAX_SIMULATION_STEPS) {
    assumptions.push(
      `Duration was divided into ${MAX_SIMULATION_STEPS} equal steps of ${fmt(timeStepHours)} hours.`,
    );
  }
  assumptions.push(
    "Demand, availability and dispatch are held constant within each time step; battery SOC evolves between steps.",
  );

  let batteryState = initialBatteryEnergyMap(applied.entries);
  const steps: ScenarioSimulationStep[] = [];
  const totals = {
    demandMwh: 0,
    servedMwh: 0,
    unservedMwh: 0,
    availableGenerationMwh: 0,
    dispatchedGenerationMwh: 0,
    solarMwh: 0,
    curtailmentMwh: 0,
    batteryDischargeMwh: 0,
    batteryChargeMwh: 0,
    lossesMwh: 0,
    balanceResidualMwh: 0,
  };
  let maxUnservedMw = 0;
  const minSocPct: Record<string, number> = {};
  let finalSocPct: Record<string, number> = {};
  let converged = true;
  let hour = 0;
  const stepAssumptions = new Set<string>(assumptions);

  for (let index = 0; index < stepCount; index++) {
    const dt = timeStepHours;
    const flow = solveFlow(applied.entries, {
      durationHours: dt,
      batteryEnergyMwh: batteryState,
    });
    converged &&= flow.converged;
    for (const assumption of flow.assumptions) stepAssumptions.add(assumption);
    const nextState: Record<string, number> = { ...batteryState };
    const stepSoc: Record<string, number> = {};
    for (const battery of flow.batteries) {
      nextState[battery.id] = battery.finalEnergyMwh;
      stepSoc[battery.id] = battery.finalSocPct;
      minSocPct[battery.id] =
        minSocPct[battery.id] === undefined
          ? battery.initialSocPct < battery.finalSocPct
            ? battery.initialSocPct
            : battery.finalSocPct
          : Math.min(minSocPct[battery.id] as number, battery.initialSocPct, battery.finalSocPct);
    }
    batteryState = nextState;
    finalSocPct = stepSoc;
    steps.push({
      index,
      hour,
      durationHours: dt,
      flow,
      batterySocPct: stepSoc,
    });
    totals.demandMwh += flow.totalLoadMw * dt;
    totals.servedMwh += flow.servedLoadMw * dt;
    totals.unservedMwh += flow.unservedLoadMw * dt;
    totals.availableGenerationMwh += flow.availableGenerationMw * dt;
    totals.dispatchedGenerationMwh += flow.dispatchedGenerationMw * dt;
    totals.solarMwh += flow.solarDispatchedMw * dt;
    totals.curtailmentMwh += flow.renewableCurtailmentMw * dt;
    totals.batteryDischargeMwh += flow.batteryDischargeMw * dt;
    totals.batteryChargeMwh += flow.batteryChargeMw * dt;
    totals.lossesMwh += flow.lossesMw * dt;
    totals.balanceResidualMwh += flow.balanceResidualMw * dt;
    maxUnservedMw = Math.max(maxUnservedMw, flow.unservedLoadMw);
    hour += dt;
  }
  const validationIssues = validateGridEntries(entries);
  if (scenario) validationIssues.push(...validateGridEntries([scenario]));
  if (applied.validationIssue && scenario) {
    validationIssues.push({
      level: "warning",
      code: "scenario-validation",
      message: applied.validationIssue,
      entryId: scenario.id,
      field: "scope",
      provenance: "user-provided",
    });
  }
  return {
    scenarioId: scenario?.id ?? null,
    scenarioName: scenario?.name ?? "Baseline",
    scenarioType: scenario?.fields["type"] ?? "Baseline",
    changed: applied.changed,
    note: applied.note,
    durationHours,
    timeStepHours,
    steps,
    totals,
    maxUnservedMw,
    minSocPct,
    finalSocPct,
    converged,
    assumptions: [...stepAssumptions],
    validationIssues,
  };
}
