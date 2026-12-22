import { useMemo, useState } from "react";
import { AlertTriangle, CheckCircle2, XCircle } from "lucide-react";
import {
  applyScenario,
  FLOW_NOTE,
  runN1,
  simulateScenario,
  solveFlow,
  type FlowBranch,
} from "@/data/grid-flow";
import type { WorkspaceEntry } from "@/data/workspace";
import { PanelTitle } from "./shared";
import { useCity } from "./city-store";
import { useWorkspace } from "./workspace-store";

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

export function GridFlowPanel() {
  const { state } = useWorkspace();
  const { dataset } = useCity();
  const [scenarioId, setScenarioId] = useState("");
  const [showAll, setShowAll] = useState(false);

  const { grid, scenarios } = useMemo(() => {
    const inCity = (e: WorkspaceEntry) =>
      !dataset ? !e.fields["cityId"] : e.fields["cityId"] === String(dataset.city.id);
    const scoped = state.entries.filter(inCity);
    return {
      grid: scoped.filter((e) => e.kind === "asset" || e.kind === "connection"),
      scenarios: scoped.filter((e) => e.kind === "scenario"),
    };
  }, [state.entries, dataset]);

  const scenario = scenarios.find((s) => s.id === scenarioId) ?? null;
  const baseline = useMemo(() => solveFlow(grid), [grid]);
  const applied = useMemo(() => applyScenario(grid, scenario), [grid, scenario]);
  const report = useMemo(() => runN1(applied.entries), [applied.entries]);
  const simulation = useMemo(
    () => (scenario ? simulateScenario(grid, scenario) : null),
    [grid, scenario],
  );
  const current = report.base;

  if (baseline.branches.length === 0) return null;

  const rows = [...current.branches].sort((a, b) => (b.loadingPct ?? -1) - (a.loadingPct ?? -1));
  const shown = showAll ? rows : rows.slice(0, 8);
  const problems = report.items.filter((item) => !item.secure);
  const extraUnserved = current.unservedLoadMw - baseline.unservedLoadMw;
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

      <div className="mb-4 flex flex-wrap items-center gap-3 text-xs">
        <label htmlFor="flow-scenario" className="text-muted-foreground">
          Scenario
        </label>
        <select
          id="flow-scenario"
          className="rounded border bg-background px-2 py-1"
          value={scenarioId}
          onChange={(event) => setScenarioId(event.target.value)}
        >
          <option value="">Baseline (no scenario)</option>
          {scenarios.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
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
      {scenario && applied.changed && (
        <p className="mt-2 text-xs text-muted-foreground">
          Compared with the baseline:{" "}
          {extraUnserved > 0.01 ? `${fmt2(extraUnserved)} MW more demand unserved, ` : ""}
          {current.overloadCount - baseline.overloadCount >= 0
            ? `${current.overloadCount - baseline.overloadCount} more`
            : `${baseline.overloadCount - current.overloadCount} fewer`}{" "}
          overloaded lines.
        </p>
      )}
      {simulation && (
        <div className="mt-4 rounded-md border border-border p-4 text-xs">
          <h3 className="text-sm">Scenario timeline (calculated)</h3>
          <p className="mt-1 text-muted-foreground">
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
      <ul className="mt-2 space-y-3">
        {shown.map((b) => {
          const forward = b.flowMw >= 0;
          return (
            <li key={b.id}>
              <div className="flex items-baseline justify-between gap-3 text-xs">
                <span>
                  {b.name}{" "}
                  <span className="text-muted-foreground">
                    ({forward ? b.fromName : b.toName} → {forward ? b.toName : b.fromName})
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
      <p className="mt-1 text-xs text-muted-foreground">
        Each single line, generator, transformer or battery outage is tested on its own from the
        same baseline. {report.total - report.insecureCount} of {report.total} cause no extra
        unserved demand and no new overload. Battery outages are checked separately from generators.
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
                  item.newOverloads.length > 0 ? `overloads ${item.newOverloads.join(", ")}` : "",
                ]
                  .filter(Boolean)
                  .join("; ")}
              </span>
            </li>
          ))
        )}
      </ul>
      {problems.length > 8 && (
        <p className="mt-2 text-xs text-muted-foreground">
          {problems.length - 8} more outages are not shown.
        </p>
      )}
    </section>
  );
}
