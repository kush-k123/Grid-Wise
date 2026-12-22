import type { WorkspaceEntry } from "./workspace";
import { analyzeGrid, type GridBalance } from "./grid-balance";
import {
  NUMERICAL_TOLERANCE_MW,
  SUPPORTED_SCENARIO_TYPES,
  applyScenario,
  simulateScenario,
  solveFlow,
  type BranchStatus,
  type FlowResult,
  type ScenarioApplication,
  type ScenarioSimulation,
} from "./grid-flow";
import { flowDirectionFor, type GridFlowDirection } from "./grid-visuals";
import { isSourceAsset, isStorageAsset, readFiniteNumber } from "./grid-validation";

export type GridScenarioBaseline = {
  entries: WorkspaceEntry[];
  flow: FlowResult;
  balance: GridBalance;
};

export type GridScenarioModel = {
  grid: WorkspaceEntry[];
  baseline: GridScenarioBaseline;
  applied: ScenarioApplication;
  baselineFlow: FlowResult;
  flow: FlowResult;
  balance: GridBalance;
  simulation: ScenarioSimulation;
  baselineSimulation: ScenarioSimulation;
  timeStepHours: number;
};

export type ScenarioMetrics = {
  demandMw: number;
  installedGenerationMw: number;
  availableGenerationMw: number;
  dispatchedGenerationMw: number;
  servedMw: number;
  unservedMw: number;
  overloadCount: number;
  maxLoadingPct: number | null;
};

export type ScenarioLineChange = {
  id: string;
  name: string;
  fromName: string;
  toName: string;
  inService: boolean;
  beforeFlowMw: number;
  afterFlowMw: number;
  deltaMw: number;
  beforeLoadingPct: number | null;
  afterLoadingPct: number | null;
  beforeStatus: BranchStatus | "outage";
  afterStatus: BranchStatus | "outage";
  beforeDirection: GridFlowDirection;
  afterDirection: GridFlowDirection;
};

export type ScenarioGenerationChange = {
  id: string;
  name: string;
  beforeMw: number;
  afterMw: number;
  deltaMw: number;
};

export type ScenarioImpact = {
  scenarioId: string | null;
  scenarioName: string;
  type: string;
  scope: string;
  intensityPct: number | null;
  durationHours: number | null;
  supported: boolean;
  changed: boolean;
  note: string;
  validationIssue: string | null;
  environmental: {
    modeled: boolean;
    note: string;
  };
  before: ScenarioMetrics;
  after: ScenarioMetrics;
  overloadedLineNames: string[];
  lineChanges: ScenarioLineChange[];
  generationChanges: ScenarioGenerationChange[];
  simulation: {
    durationHours: number;
    timeStepHours: number;
    stepCount: number;
    before: ScenarioSimulation["totals"];
    after: ScenarioSimulation["totals"];
    maxUnservedMwAfter: number;
    finalSocPctAfter: Record<string, number>;
    converged: boolean;
    assumptions: string[];
  };
};

export function resolveScenario(
  entries: WorkspaceEntry[],
  activeScenarioId: string | null,
): WorkspaceEntry | null {
  if (!activeScenarioId) return null;
  return (
    entries.find((entry) => entry.kind === "scenario" && entry.id === activeScenarioId) ?? null
  );
}

export function deriveGridScenario(
  entries: WorkspaceEntry[],
  scenario: WorkspaceEntry | null,
  options: { timeStepHours?: number } = {},
): GridScenarioModel {
  const timeStepHours = options.timeStepHours ?? 1;
  const grid = entries.filter((entry) => entry.kind === "asset" || entry.kind === "connection");
  const baselineFlow = solveFlow(grid);
  const baselineBalance = analyzeGrid(grid);
  const baseline: GridScenarioBaseline = {
    entries: grid,
    flow: baselineFlow,
    balance: baselineBalance,
  };
  const applied = applyScenario(grid, scenario);
  const flow = scenario ? solveFlow(applied.entries) : baselineFlow;
  const balance = scenario ? analyzeGrid(applied.entries) : baselineBalance;
  const simulation = simulateScenario(grid, scenario, { timeStepHours });
  const baselineSimulation = scenario
    ? simulateScenario(grid, null, {
        durationHours: simulation.durationHours,
        timeStepHours,
      })
    : simulation;
  return {
    grid,
    baseline,
    applied,
    baselineFlow,
    flow,
    balance,
    simulation,
    baselineSimulation,
    timeStepHours,
  };
}

function metricsFor(flow: FlowResult): ScenarioMetrics {
  return {
    demandMw: flow.totalLoadMw,
    installedGenerationMw: flow.installedGenerationMw,
    availableGenerationMw: flow.availableGenerationMw,
    dispatchedGenerationMw: flow.dispatchedGenerationMw,
    servedMw: flow.servedLoadMw,
    unservedMw: flow.unservedLoadMw,
    overloadCount: flow.overloadCount,
    maxLoadingPct: flow.maxLoadingPct,
  };
}

function environmentNote(scenario: WorkspaceEntry | null, applied: ScenarioApplication): string {
  if (!scenario) return "Baseline: no scenario or environmental input is applied.";
  const appliedBy = ["Heat wave", "Demand surge"].includes(applied.type)
    ? "The scenario uses the configured intensity and scope directly."
    : "The scenario uses its configured electrical fields directly.";
  return `${appliedBy} No temperature, wind speed or precipitation input is stored or converted by the solver, and there is no wind-generation model. Public weather remains location context only.`;
}

function assetOutput(flow: FlowResult, asset: WorkspaceEntry): number {
  if (isSourceAsset(asset)) return flow.dispatchMw[asset.id] ?? 0;
  if (!isStorageAsset(asset)) return 0;
  const battery = flow.batteries.find((candidate) => candidate.id === asset.id);
  return (battery?.dischargeMw ?? 0) - (battery?.chargeMw ?? 0);
}

export function summarizeScenarioImpact(
  model: Pick<
    GridScenarioModel,
    "grid" | "applied" | "baselineFlow" | "flow" | "simulation" | "baselineSimulation"
  >,
  scenario: WorkspaceEntry | null,
): ScenarioImpact {
  const { applied, baselineFlow, flow, grid } = model;
  const type = scenario ? applied.type : "Baseline";
  const supported =
    scenario === null || (SUPPORTED_SCENARIO_TYPES as readonly string[]).includes(type);
  const rawDuration = readFiniteNumber(scenario?.fields["duration"]);
  const durationHours = rawDuration !== null && rawDuration > 0 ? rawDuration : null;

  const beforeBranches = new Map(baselineFlow.branches.map((branch) => [branch.id, branch]));
  const afterBranches = new Map(flow.branches.map((branch) => [branch.id, branch]));
  const connections = new Map(
    grid.filter((entry) => entry.kind === "connection").map((entry) => [entry.id, entry] as const),
  );
  const appliedIds = new Set(model.applied.entries.map((entry) => entry.id));
  const ids = new Set([...beforeBranches.keys(), ...afterBranches.keys()]);
  const lineChanges: ScenarioLineChange[] = [];

  for (const id of ids) {
    const before = beforeBranches.get(id);
    const after = afterBranches.get(id);
    const connection = connections.get(id);
    const inService = connection ? appliedIds.has(connection.id) : Boolean(after);
    const beforeFlowMw = before?.flowMw ?? 0;
    const afterFlowMw = inService ? (after?.flowMw ?? 0) : 0;
    const beforeStatus: BranchStatus | "outage" = before?.status ?? "outage";
    const afterStatus: BranchStatus | "outage" = !inService
      ? "outage"
      : (after?.status ?? "outage");
    const beforeLoadingPct = before?.loadingPct ?? null;
    const afterLoadingPct = inService ? (after?.loadingPct ?? null) : null;
    const beforeDirection = flowDirectionFor(beforeFlowMw);
    const afterDirection = inService ? flowDirectionFor(afterFlowMw) : "none";
    const flowDelta = Math.abs(afterFlowMw - beforeFlowMw);
    const loadingDelta =
      beforeLoadingPct !== null && afterLoadingPct !== null
        ? Math.abs(afterLoadingPct - beforeLoadingPct)
        : afterLoadingPct === null
          ? 0
          : Math.abs(afterLoadingPct);
    const changed =
      !inService ||
      flowDelta > NUMERICAL_TOLERANCE_MW ||
      beforeDirection !== afterDirection ||
      beforeStatus !== afterStatus ||
      loadingDelta > 0.01;
    if (!changed) continue;
    lineChanges.push({
      id,
      name: connection?.name ?? before?.name ?? after?.name ?? id,
      fromName: after?.fromName ?? before?.fromName ?? "",
      toName: after?.toName ?? before?.toName ?? "",
      inService,
      beforeFlowMw,
      afterFlowMw,
      deltaMw: afterFlowMw - beforeFlowMw,
      beforeLoadingPct,
      afterLoadingPct,
      beforeStatus,
      afterStatus,
      beforeDirection,
      afterDirection,
    });
  }
  lineChanges.sort(
    (a, b) =>
      Number(a.inService) - Number(b.inService) ||
      Math.abs(b.deltaMw) - Math.abs(a.deltaMw) ||
      a.name.localeCompare(b.name),
  );

  const generationChanges: ScenarioGenerationChange[] = [];
  for (const asset of grid) {
    if (asset.kind !== "asset") continue;
    if (!isSourceAsset(asset) && !isStorageAsset(asset)) continue;
    const beforeMw = assetOutput(baselineFlow, asset);
    const afterMw = assetOutput(flow, asset);
    const deltaMw = afterMw - beforeMw;
    if (Math.abs(deltaMw) <= NUMERICAL_TOLERANCE_MW) continue;
    generationChanges.push({
      id: asset.id,
      name: asset.name,
      beforeMw,
      afterMw,
      deltaMw,
    });
  }
  generationChanges.sort((a, b) => Math.abs(b.deltaMw) - Math.abs(a.deltaMw));

  const before = metricsFor(baselineFlow);
  const after = metricsFor(flow);
  return {
    scenarioId: scenario?.id ?? null,
    scenarioName: scenario?.name ?? "Baseline",
    type,
    scope: scenario?.fields["scope"]?.trim() ?? "",
    intensityPct: applied.intensityPct,
    durationHours,
    supported,
    changed: applied.changed,
    note: applied.note,
    validationIssue: applied.validationIssue,
    environmental: {
      modeled: false,
      note: environmentNote(scenario, applied),
    },
    before,
    after,
    overloadedLineNames: flow.branches
      .filter((branch) => branch.status === "overload")
      .map((branch) => branch.name),
    lineChanges,
    generationChanges,
    simulation: {
      durationHours: model.simulation.durationHours,
      timeStepHours: model.simulation.timeStepHours,
      stepCount: model.simulation.steps.length,
      before: model.baselineSimulation.totals,
      after: model.simulation.totals,
      maxUnservedMwAfter: model.simulation.maxUnservedMw,
      finalSocPctAfter: model.simulation.finalSocPct,
      converged: model.simulation.converged,
      assumptions: model.simulation.assumptions,
    },
  };
}
