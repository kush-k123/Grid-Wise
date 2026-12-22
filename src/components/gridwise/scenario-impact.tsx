import { Link } from "@tanstack/react-router";
import { ArrowRight, Network, Zap } from "lucide-react";
import { Button } from "@/components/ui/button";
import { NUMERICAL_TOLERANCE_MW } from "@/data/grid-flow";
import { summarizeScenarioImpact, type ScenarioLineChange } from "@/data/grid-scenario";
import { PanelTitle } from "./shared";
import { ScenarioSelector } from "./scenario-selector";
import { useGridScenario } from "./use-grid-scenario";

const fmt2 = (n: number) => Number(n.toFixed(2)).toString();
const fmtSigned = (n: number) => `${n > 0 ? "+" : ""}${fmt2(n)}`;
const STATUS_LABEL: Record<ScenarioLineChange["beforeStatus"], string> = {
  ok: "within limit",
  near: "near limit",
  overload: "overloaded",
  unrated: "no rating set",
  outage: "out of service",
};

function lineFlow(flowMw: number, line: ScenarioLineChange, inService: boolean): string {
  if (!inService) return "out of service";
  if (Math.abs(flowMw) <= NUMERICAL_TOLERANCE_MW) return "no calculated flow";
  const from = flowMw > 0 ? line.fromName : line.toName;
  const to = flowMw > 0 ? line.toName : line.fromName;
  return `${Math.abs(flowMw).toFixed(2)} MW ${from} → ${to}`;
}

function loadingText(loadingPct: number | null): string {
  return loadingPct === null ? "n/a" : `${fmt2(loadingPct)}%`;
}

function ChangeMetric({
  label,
  before,
  after,
  unit,
  digits = 2,
}: {
  label: string;
  before: number;
  after: number;
  unit: string;
  digits?: number;
}) {
  const changed = Math.abs(after - before) > NUMERICAL_TOLERANCE_MW;
  const value = (n: number) => (digits === 0 ? String(Math.round(n)) : n.toFixed(digits));
  return (
    <div
      className="panel"
      data-metric={label}
      data-before={value(before)}
      data-after={value(after)}
    >
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-1 text-lg">
        {changed ? `${value(before)} → ${value(after)} ${unit}` : `${value(after)} ${unit}`}
      </p>
      {changed && (
        <p className="mt-1 text-[11px] text-muted-foreground">
          Change {fmtSigned(after - before)} {unit}
        </p>
      )}
    </div>
  );
}

export function ScenarioImpactPanel() {
  const {
    grid,
    applied,
    baselineFlow,
    baselineSimulation,
    flow,
    simulation,
    scenario,
    scenarios,
    assets,
  } = useGridScenario();
  const impact = summarizeScenarioImpact(
    { grid, applied, baselineFlow, flow, simulation, baselineSimulation },
    scenario,
  );
  const hasScenario = scenario !== null;

  return (
    <section
      className="mt-8"
      aria-label="Calculated scenario impact"
      data-active-scenario={impact.scenarioId ?? "baseline"}
    >
      <PanelTitle
        title="Calculated scenario impact"
        description="Electrical results from your grid entries and the lossless DC solver. The geographic city map is illustrative and is not an electrical measurement."
        action={
          <div className="flex flex-wrap gap-2">
            <Button asChild variant="outline" size="sm">
              <Link to="/engineer/power-flow">
                <Zap />
                Open Power Flow
              </Link>
            </Button>
            <Button asChild variant="outline" size="sm">
              <Link to="/engineer/topology">
                <Network />
                Open 2D / 3D network
              </Link>
            </Button>
          </div>
        }
      />
      {scenarios.length > 0 && <ScenarioSelector />}
      {assets.length === 0 && (
        <p className="grid-note" role="status">
          No grid assets are loaded for this city. Load the sample grid in Assets or add your own
          assets and connections to calculate scenario impacts.
        </p>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mt-4">
        <div className="panel">
          <h3 className="text-sm">Scenario inputs (configured)</h3>
          {scenario ? (
            <>
              <div className="analysis-metric">
                <span>Active scenario</span>
                <strong>{impact.scenarioName}</strong>
              </div>
              <div className="analysis-metric">
                <span>Type</span>
                <strong>{impact.type}</strong>
              </div>
              <div className="analysis-metric">
                <span>Scope</span>
                <strong>{impact.scope || "Whole grid"}</strong>
              </div>
              <div className="analysis-metric">
                <span>Intensity</span>
                <strong>
                  {impact.intensityPct === null ? "Not set" : `${impact.intensityPct}%`}
                </strong>
              </div>
              <div className="analysis-metric">
                <span>Duration</span>
                <strong>
                  {impact.durationHours === null
                    ? "Not set (solver defaults to 1 h)"
                    : `${impact.durationHours} h integrated in ${impact.simulation.stepCount} × ${fmt2(impact.simulation.timeStepHours)} h steps`}
                </strong>
              </div>
              <p className="grid-note" data-scenario-rule>
                Applied rule: {impact.note}
              </p>
            </>
          ) : (
            <p className="grid-note">Baseline selected: no scenario is applied.</p>
          )}
          <p className="grid-note" data-environmental-inputs>
            Environmental inputs: {impact.environmental.note}
          </p>
        </div>

        <div className="panel">
          <h3 className="text-sm">Calculated electrical outputs</h3>
          {hasScenario && !impact.supported && (
            <p className="grid-note" role="alert" data-unsupported-scenario>
              “{impact.type}” has no electrical model in this workspace. {impact.note} Electrical
              results remain at baseline; no arbitrary change is applied.
            </p>
          )}
          {impact.validationIssue && (
            <p className="grid-note" role="alert" data-scenario-validation>
              Scenario scope validation: {impact.validationIssue}
            </p>
          )}
          {hasScenario && impact.supported && !impact.changed && (
            <p className="grid-note" role="status" data-unchanged-scenario>
              {impact.note}
            </p>
          )}
          <h4 className="mt-4 text-xs text-muted-foreground">
            Instantaneous power snapshot (one-hour operating point at initial battery state)
          </h4>
          <div className="grid grid-cols-2 md:grid-cols-3 gap-3 mt-2">
            <ChangeMetric
              label="Demand"
              before={impact.before.demandMw}
              after={impact.after.demandMw}
              unit="MW"
            />
            <ChangeMetric
              label="Available generation"
              before={impact.before.availableGenerationMw}
              after={impact.after.availableGenerationMw}
              unit="MW"
            />
            <ChangeMetric
              label="Dispatched generation"
              before={impact.before.dispatchedGenerationMw}
              after={impact.after.dispatchedGenerationMw}
              unit="MW"
            />
            <ChangeMetric
              label="Served load"
              before={impact.before.servedMw}
              after={impact.after.servedMw}
              unit="MW"
            />
            <ChangeMetric
              label="Unserved load"
              before={impact.before.unservedMw}
              after={impact.after.unservedMw}
              unit="MW"
            />
            <ChangeMetric
              label="Overloaded lines"
              before={impact.before.overloadCount}
              after={impact.after.overloadCount}
              unit=""
              digits={0}
            />
          </div>
          {scenario && (
            <>
              <h4 className="mt-5 text-xs text-muted-foreground">
                Duration simulation ({fmt2(impact.simulation.durationHours)} h, {impact.simulation.stepCount}{" "}
                {impact.simulation.stepCount === 1 ? "step" : "steps"} of{" "}
                {fmt2(impact.simulation.timeStepHours)} h)
              </h4>
              <div className="grid grid-cols-2 md:grid-cols-3 gap-3 mt-2">
                <ChangeMetric
                  label={`Demand energy (${fmt2(impact.simulation.durationHours)} h)`}
                  before={impact.simulation.before.demandMwh}
                  after={impact.simulation.after.demandMwh}
                  unit="MWh"
                />
                <ChangeMetric
                  label={`Served energy (${fmt2(impact.simulation.durationHours)} h)`}
                  before={impact.simulation.before.servedMwh}
                  after={impact.simulation.after.servedMwh}
                  unit="MWh"
                />
                <ChangeMetric
                  label={`Unserved energy (${fmt2(impact.simulation.durationHours)} h)`}
                  before={impact.simulation.before.unservedMwh}
                  after={impact.simulation.after.unservedMwh}
                  unit="MWh"
                />
                <ChangeMetric
                  label={`Available generation energy (${fmt2(impact.simulation.durationHours)} h)`}
                  before={impact.simulation.before.availableGenerationMwh}
                  after={impact.simulation.after.availableGenerationMwh}
                  unit="MWh"
                />
                <ChangeMetric
                  label={`Dispatched energy (${fmt2(impact.simulation.durationHours)} h)`}
                  before={impact.simulation.before.dispatchedGenerationMwh}
                  after={impact.simulation.after.dispatchedGenerationMwh}
                  unit="MWh"
                />
                <ChangeMetric
                  label={`Battery discharge energy (${fmt2(impact.simulation.durationHours)} h)`}
                  before={impact.simulation.before.batteryDischargeMwh}
                  after={impact.simulation.after.batteryDischargeMwh}
                  unit="MWh"
                />
              </div>
              <p className="grid-note" data-duration-simulation>
                Duration {fmt2(impact.simulation.durationHours)} h · peak unserved{" "}
                {fmt2(impact.simulation.maxUnservedMwAfter)} MW · battery SOC evolves between
                steps
                {Object.keys(impact.simulation.finalSocPctAfter).length > 0 &&
                  ` · final SOC ${Object.entries(impact.simulation.finalSocPctAfter)
                    .map(([id, soc]) => `${id}: ${fmt2(soc)}%`)
                    .join(", ")}`}
                . Average demand is {fmt2(impact.simulation.after.demandMwh / impact.simulation.durationHours)}{" "}
                MW over this duration.
              </p>
            </>
          )}
          {impact.overloadedLineNames.length > 0 && (
            <p className="grid-note">
              Overloaded in this calculation: {impact.overloadedLineNames.join(", ")}.
            </p>
          )}
          <p className="grid-note">
            Snapshot outputs come from calculated power flow and entered line ratings. Duration
            outputs integrate the same solver across equal steps; demand and availability are held
            constant within each step while battery SOC evolves. Installed capacity, loads and
            limits are configured inputs; served, unserved, dispatch, loading and flow are
            calculated. Zero flow is a calculated result, not missing data.
          </p>
        </div>
      </div>

      {scenario && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mt-4">
          <div className="panel" data-line-changes>
            <h3 className="text-sm">Calculated line flow changes</h3>
            {impact.lineChanges.length === 0 ? (
              <p className="grid-note">
                No individual line flow, loading or service-state change from baseline.
              </p>
            ) : (
              <ul className="mt-3 space-y-3">
                {impact.lineChanges.map((line) => (
                  <li
                    key={line.id}
                    data-line-change={line.id}
                    data-before-flow-mw={line.beforeFlowMw.toFixed(3)}
                    data-after-flow-mw={line.afterFlowMw.toFixed(3)}
                    data-after-status={line.afterStatus}
                  >
                    <div className="flex items-baseline justify-between gap-3 text-xs">
                      <strong className="font-medium">{line.name}</strong>
                      <span className="shrink-0 text-muted-foreground">
                        {STATUS_LABEL[line.beforeStatus]} → {STATUS_LABEL[line.afterStatus]}
                      </span>
                    </div>
                    <p className="grid-note !mt-1">
                      {lineFlow(line.beforeFlowMw, line, line.beforeStatus !== "outage")} →{" "}
                      {lineFlow(line.afterFlowMw, line, line.inService)}
                    </p>
                    <p className="text-[11px] text-muted-foreground mt-1">
                      Loading {loadingText(line.beforeLoadingPct)} →{" "}
                      {loadingText(line.afterLoadingPct)}
                      {line.beforeDirection !== line.afterDirection &&
                        ` · direction ${line.beforeDirection} → ${line.afterDirection}`}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div className="panel" data-generation-changes>
            <h3 className="text-sm">Generator and storage output changes</h3>
            {impact.generationChanges.length === 0 ? (
              <p className="grid-note">No dispatch or battery power output change from baseline.</p>
            ) : (
              <ul className="mt-3 space-y-2 text-xs">
                {impact.generationChanges.map((change) => (
                  <li
                    key={change.id}
                    className="flex items-baseline justify-between gap-3"
                    data-generation-change={change.id}
                    data-before-mw={change.beforeMw.toFixed(3)}
                    data-after-mw={change.afterMw.toFixed(3)}
                  >
                    <span>{change.name}</span>
                    <strong className="shrink-0">
                      {fmt2(change.beforeMw)} → {fmt2(change.afterMw)} MW
                    </strong>
                  </li>
                ))}
              </ul>
            )}
            <p className="grid-note">
              Output changes are calculated dispatch; battery values are net discharge minus charge.
              Weather inputs do not create generation because no wind or weather-to-generation model
              exists.
            </p>
            <Button asChild variant="ghost" size="sm" className="mt-2">
              <Link to="/engineer/power-flow">
                Inspect full power flow
                <ArrowRight />
              </Link>
            </Button>
          </div>
        </div>
      )}
    </section>
  );
}
