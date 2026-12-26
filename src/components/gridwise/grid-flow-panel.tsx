import { useMemo, useState } from "react";
import { AlertTriangle, CheckCircle2, RotateCcw, XCircle } from "lucide-react";
import { FLOW_NOTE, NUMERICAL_TOLERANCE_MW, runN1, type FlowBranch } from "@/data/grid-flow";
import { Button } from "@/components/ui/button";
import { PanelTitle } from "./shared";
import { summarizeScenarioImpact } from "@/data/grid-scenario";
import { useGridScenario } from "./use-grid-scenario";

const fmt = (n: number) => Number(n.toFixed(1)).toString();
const fmt2 = (n: number) => Number(n.toFixed(2)).toString();
const BAR: Record<FlowBranch["status"], string> = {
  ok: "bg-primary",
  near: "bg-amber-500",
  overload: "bg-destructive",
  unrated: "bg-muted-foreground",
};
const STATUS_LABEL: Record<FlowBranch["status"], string> = {
  ok: "within limit",
  near: "near limit",
  overload: "overloaded",
  unrated: "no rating set",
};

export function GridFlowPanel({ showScenarioReset = true }: { showScenarioReset?: boolean }) {
  const [showAll, setShowAll] = useState(false);
  const {
    grid,
    assets,
    connections,
    scenarios,
    scenario,
    baselineFlow,
    baselineSimulation,
    applied,
    flow: current,
    balance: currentBalance,
    simulation,
    selectedStepIndex,
    setSelectedStepIndex,
    selectedStep,
    setActiveScenarioId,
    resetScenario,
  } = useGridScenario();
  const report = useMemo(() => runN1(applied.entries), [applied.entries]);
  const impact = useMemo(
    () =>
      summarizeScenarioImpact(
        { grid, applied, baselineFlow, flow: current, simulation, baselineSimulation },
        scenario,
      ),
    [grid, applied, baselineFlow, current, simulation, baselineSimulation, scenario],
  );
  const noBranches = current.branches.length === 0;
  const validationIssues = currentBalance.issues;

  const rows = [...current.branches].sort((a, b) => (b.loadingPct ?? -1) - (a.loadingPct ?? -1));
  const shown = showAll ? rows : rows.slice(0, 8);
  const problems = report.items.filter((item) => !item.secure);
  const extraUnserved = current.unservedLoadMw - baselineFlow.unservedLoadMw;
  const batteryPowerMw = current.batteries.reduce(
    (sum, battery) => sum + battery.powerCapacityMw,
    0,
  );
  const batteryEnergyMwh = current.batteries.reduce(
    (sum, battery) => sum + battery.energyCapacityMwh,
    0,
  );
  const stats: [string, string][] = [
    ["Demand served", `${fmt2(current.servedLoadMw)} of ${fmt2(current.totalLoadMw)} MW`],
    ["Unserved demand", `${fmt2(current.unservedLoadMw)} MW`],
    [
      "Available / dispatched generation",
      `${fmt2(current.availableGenerationMw)} / ${fmt2(current.dispatchedGenerationMw)} MW`,
    ],
    ["Renewable curtailment", `${fmt2(current.renewableCurtailmentMw)} MW`],
    ["Battery power / energy", `${fmt2(batteryPowerMw)} MW / ${fmt2(batteryEnergyMwh)} MWh`],
    [
      "Battery discharge / charge",
      `${fmt2(current.batteryDischargeMw)} / ${fmt2(current.batteryChargeMw)} MW`,
    ],
    ["Lines over limit", String(current.overloadCount)],
    [
      "Highest line loading",
      current.maxLoadingPct === null ? "n/a" : `${Math.round(current.maxLoadingPct)}%`,
    ],
  ];

  return (
    <section className="mt-10">
      <PanelTitle title="Power flow and N-1 security" description={FLOW_NOTE} />

      {noBranches && (
        <div
          className="mb-4 rounded-md border border-border p-4 text-xs"
          role="status"
          data-flow-diagnostics="no-valid-branches"
        >
          <h3 className="text-sm">No valid branches to solve</h3>
          <p className="mt-1 text-muted-foreground">
            {assets.length === 0
              ? "No grid assets are loaded in this city context, so there is no network to calculate."
              : connections.length === 0
                ? "No connections have been added, so no power-flow branches exist. Add connections between existing assets to calculate flow and line loading."
                : "Connections exist, but none join two existing assets in this network, so the solver has no valid branches. Fix or add connections to calculate flow and line loading."}
          </p>
          {validationIssues.length > 0 && (
            <ul className="mt-2 space-y-1 text-muted-foreground">
              {validationIssues.slice(0, 8).map((issue, index) => (
                <li key={`${issue.entryId ?? "grid"}-${issue.code ?? "issue"}-${index}`}>
                  {issue.message}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      <div className="mb-4 flex flex-wrap items-center gap-3 text-xs">
        <label htmlFor="flow-scenario" className="text-muted-foreground">
          Active scenario
        </label>
        <select
          id="flow-scenario"
          className="rounded border bg-background px-2 py-1"
          value={scenario?.id ?? ""}
          onChange={(event) => setActiveScenarioId(event.target.value || null)}
        >
          <option value="">Baseline (no scenario)</option>
          {scenarios.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
        {showScenarioReset && scenarios.length > 0 && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            title="Reset active scenario"
            data-reset-scenario
            onClick={resetScenario}
          >
            <RotateCcw />
            Reset
          </Button>
        )}
        <span className="text-muted-foreground">{applied.note}</span>
        <span className="text-muted-foreground">
          Lossless DC model · modeled losses {fmt2(current.lossesMw)} MW · balance residual{" "}
          {current.balanceResidualMw.toExponential(2)} MW
        </span>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {stats.map(([label, value]) => (
          <div className="panel" key={label}>
            <p className="text-xs text-muted-foreground">{label}</p>
            <p className="mt-1 text-lg">{value}</p>
          </div>
        ))}
      </div>
      {scenario && (
        <p
          className="mt-2 text-xs text-muted-foreground"
          data-scenario-impact-summary
          data-supported={String(impact.supported)}
          data-changed={String(impact.changed)}
        >
          Active scenario {scenario.name} ({impact.type}
          {impact.supported ? "" : ", no electrical model"}): demand {fmt2(impact.before.demandMw)}{" "}
          → {fmt2(impact.after.demandMw)} MW · available generation{" "}
          {fmt2(impact.before.availableGenerationMw)} → {fmt2(impact.after.availableGenerationMw)}{" "}
          MW · dispatched {fmt2(impact.before.dispatchedGenerationMw)} →{" "}
          {fmt2(impact.after.dispatchedGenerationMw)} MW · served {fmt2(impact.before.servedMw)} →{" "}
          {fmt2(impact.after.servedMw)} MW · unserved {fmt2(impact.before.unservedMw)} →{" "}
          {fmt2(impact.after.unservedMw)} MW
          {extraUnserved > 0.01 ? ` (${fmt2(extraUnserved)} MW more unserved)` : ""} · overloaded
          lines {impact.before.overloadCount} → {impact.after.overloadCount}
          {impact.overloadedLineNames.length > 0
            ? ` (${impact.overloadedLineNames.join(", ")})`
            : ""}
          {impact.changed
            ? ` · ${impact.lineChanges.length} line flow/state changes`
            : ` · ${impact.note}`}
        </p>
      )}
      {impact.validationIssue && (
        <p className="mt-2 text-xs text-destructive" role="alert" data-scenario-validation>
          Scenario scope validation: {impact.validationIssue}
        </p>
      )}
      {scenario && simulation && (
        <div className="mt-4 rounded-md border border-border p-4 text-xs">
          <h3 className="text-sm">Scenario timeline (calculated)</h3>
          <p className="mt-1 text-muted-foreground">
            Snapshot power values in the cards above are a one-hour operating point at initial
            battery state. This timeline integrates the configured duration with battery SOC
            evolving between steps; demand and availability are held constant within each step.
          </p>
          <p className="mt-1 text-muted-foreground" data-timeline-summary>
            {simulation.durationHours} hours simulated in{" "}
            {simulation.steps.length === 1
              ? "1 step"
              : `${simulation.steps.length} steps of ${fmt2(simulation.timeStepHours)} h`}
            {" · "}demand {fmt2(simulation.totals.demandMwh)} MWh · served{" "}
            {fmt2(simulation.totals.servedMwh)} MWh · unserved {fmt2(simulation.totals.unservedMwh)}{" "}
            MWh
            {" · "}battery discharge {fmt2(simulation.totals.batteryDischargeMwh)} MWh / charge{" "}
            {fmt2(simulation.totals.batteryChargeMwh)} MWh
            {" · "}curtailment {fmt2(simulation.totals.curtailmentMwh)} MWh
            {" · "}peak unserved {fmt2(simulation.maxUnservedMw)} MW
            {Object.keys(simulation.finalSocPct).length > 0 &&
              ` · final SOC ${Object.entries(simulation.finalSocPct)
                .map(([id, soc]) => `${id}: ${fmt2(soc)}%`)
                .join(", ")}`}
            {". "}
            {simulation.converged
              ? "Solver checks passed."
              : "Solver reported a numerical convergence issue."}
          </p>
          {simulation.steps.length > 0 && (
            <div className="mt-3 space-y-2" data-timeline-step-controls>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setSelectedStepIndex(selectedStepIndex - 1)}
                  disabled={selectedStepIndex <= 0}
                >
                  Previous step
                </Button>
                <label className="flex items-center gap-2 text-muted-foreground">
                  Timeline step
                  <select
                    aria-label="Scenario timeline step"
                    className="rounded border bg-background px-2 py-1 text-foreground"
                    value={selectedStepIndex}
                    onChange={(event) => setSelectedStepIndex(Number(event.target.value))}
                  >
                    {simulation.steps.map((step, index) => (
                      <option key={step.index} value={index}>
                        Step {index + 1} · hour {fmt2(step.hour)}–
                        {fmt2(step.hour + step.durationHours)}
                      </option>
                    ))}
                  </select>
                </label>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setSelectedStepIndex(selectedStepIndex + 1)}
                  disabled={selectedStepIndex >= simulation.steps.length - 1}
                >
                  Next step
                </Button>
              </div>
              {selectedStep && (
                <p
                  className="text-muted-foreground"
                  data-selected-timeline-step={selectedStep.index}
                >
                  Selected step {selectedStepIndex + 1} of {simulation.steps.length} · hour{" "}
                  {fmt2(selectedStep.hour)}–{fmt2(selectedStep.hour + selectedStep.durationHours)} ·{" "}
                  demand {fmt2(selectedStep.flow.totalLoadMw)} MW · served{" "}
                  {fmt2(selectedStep.flow.servedLoadMw)} MW · unserved{" "}
                  {fmt2(selectedStep.flow.unservedLoadMw)} MW · dispatch{" "}
                  {fmt2(selectedStep.flow.dispatchedGenerationMw)} MW
                  {Object.keys(selectedStep.batterySocPct).length > 0 &&
                    ` · battery SOC ${Object.entries(selectedStep.batterySocPct)
                      .map(([id, soc]) => {
                        const name = grid.find((entry) => entry.id === id)?.name ?? id;
                        return `${name}: ${fmt2(soc)}%`;
                      })
                      .join(", ")}`}
                </p>
              )}
            </div>
          )}
          {simulation.validationIssues.length > 0 && (
            <ul className="mt-2 space-y-1 text-muted-foreground">
              {simulation.validationIssues.slice(0, 5).map((issue, index) => (
                <li key={`${issue.entryId ?? "grid"}-${index}`}>{issue.message}</li>
              ))}
            </ul>
          )}
        </div>
      )}
      {current.assumptions.length > 0 && (
        <details className="mt-3 text-xs text-muted-foreground">
          <summary className="cursor-pointer">Model assumptions and defaults</summary>
          <ul className="mt-2 list-disc space-y-1 pl-5">
            {current.assumptions.map((assumption) => (
              <li key={assumption}>{assumption}</li>
            ))}
          </ul>
        </details>
      )}

      <h3 className="mt-6 text-sm">Line loading</h3>
      {noBranches ? (
        <p className="mt-2 text-xs text-muted-foreground">
          No valid lines are available to show loading or flow. See the network diagnostics above.
        </p>
      ) : (
        <ul className="mt-2 space-y-3">
          {shown.map((b) => {
            const zeroFlow = Math.abs(b.flowMw) <= NUMERICAL_TOLERANCE_MW;
            const forward = b.flowMw > 0;
            return (
              <li
                key={b.id}
                data-line-id={b.id}
                data-flow-mw={b.flowMw.toFixed(3)}
                data-status={b.status}
                data-loading-pct={b.loadingPct === null ? "" : b.loadingPct.toFixed(1)}
              >
                <div className="flex items-baseline justify-between gap-3 text-xs">
                  <span>
                    {b.name}{" "}
                    <span className="text-muted-foreground">
                      {zeroFlow
                        ? "(no calculated flow)"
                        : `(${forward ? b.fromName : b.toName} → ${forward ? b.toName : b.fromName})`}
                    </span>
                  </span>
                  <span className="shrink-0">
                    {fmt(Math.abs(b.flowMw))} MW
                    {b.ratingMw !== null && ` of ${fmt(b.ratingMw)}`} · {STATUS_LABEL[b.status]}
                  </span>
                </div>
                <div
                  className="mt-1 h-2 w-full rounded bg-muted"
                  role="img"
                  aria-label={`${b.name} is ${STATUS_LABEL[b.status]}${b.loadingPct === null ? "" : ` at ${Math.round(b.loadingPct)} percent`}`}
                >
                  <div
                    className={`h-2 rounded ${BAR[b.status]}`}
                    style={{ width: `${Math.min(100, b.loadingPct ?? 0)}%` }}
                  />
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {rows.length > 8 && (
        <button
          type="button"
          className="mt-3 text-xs text-primary"
          onClick={() => setShowAll((value) => !value)}
        >
          {showAll ? "Show fewer lines" : `Show all ${rows.length} lines`}
        </button>
      )}

      <h3 className="mt-8 text-sm">N-1 security</h3>
      {report.total === 0 ? (
        <p className="mt-1 text-xs text-muted-foreground">
          No lines, generators, transformers or batteries are available for N-1 checks in this
          network.
        </p>
      ) : (
        <>
          <p className="mt-1 text-xs text-muted-foreground">
            Each single line, generator, transformer or battery outage is tested on its own from the
            same baseline. {report.total - report.insecureCount} of {report.total} cause no extra
            unserved demand and no new overload. Battery outages are checked separately from
            generators.
          </p>
          <ul className="mt-3 space-y-2">
            {problems.length === 0 ? (
              <li className="flex items-center gap-2 text-xs text-muted-foreground">
                <CheckCircle2 size={14} aria-hidden /> Every single outage is covered.
              </li>
            ) : (
              problems.slice(0, 8).map((item) => (
                <li className="flex items-start gap-2 text-xs" key={`${item.kind}-${item.label}`}>
                  {item.extraUnservedMw >= 0.01 ? (
                    <XCircle
                      size={14}
                      className="mt-0.5 shrink-0 text-destructive"
                      aria-label="Fails"
                    />
                  ) : (
                    <AlertTriangle size={14} className="mt-0.5 shrink-0" aria-label="Overloads" />
                  )}
                  <span>
                    {item.label}:{" "}
                    {[
                      item.extraUnservedMw >= 0.01
                        ? `${fmt2(item.extraUnservedMw)} MW more demand unserved`
                        : "",
                      item.newOverloads.length > 0
                        ? `overloads ${item.newOverloads.join(", ")}`
                        : "",
                    ]
                      .filter(Boolean)
                      .join("; ")}
                  </span>
                </li>
              ))
            )}
          </ul>
        </>
      )}
      {problems.length > 8 && (
        <p className="mt-2 text-xs text-muted-foreground">
          {problems.length - 8} more outages are not shown.
        </p>
      )}
    </section>
  );
}
