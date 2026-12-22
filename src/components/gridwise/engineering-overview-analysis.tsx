import { useMemo } from "react";
import { Cpu, FileText, Link2, XCircle } from "lucide-react";
import { runN1 } from "@/data/grid-flow";
import { isSourceAsset, isStorageAsset, readNonNegativeNumber } from "@/data/grid-validation";
import { useCity } from "./city-store";
import { useGridScenario } from "./use-grid-scenario";
import { EntriesList } from "./user-entries";
import { GridBalancePanel } from "./grid-balance-panel";
import { GridFlowPanel } from "./grid-flow-panel";
import { ScenarioImpactPanel } from "./scenario-impact";
import { CityScenarios } from "./city-scenarios";

const format = (value: number) => Number(value.toFixed(2)).toString();

export function EngineeringOverviewAnalysis() {
  const { dataset } = useCity();
  const { assets, connections, applied, flow, simulation, scenario } = useGridScenario();
  const security = useMemo(() => runN1(applied.entries), [applied.entries]);
  const supplies = assets.filter((asset) => isSourceAsset(asset) || isStorageAsset(asset));
  const failures = security.items.filter((item) => !item.secure);
  const covered = security.total - security.insecureCount;

  return (
    <section className="engineering-analysis" aria-label="Network analysis">
      <div className="engineering-analysis-heading">
        <h2>Network analysis</h2>
        <p>
          {assets.length
            ? `Calculated from your network${scenario ? ` · ${scenario.name}` : " · baseline"}.`
            : "Load the sample grid or add assets and connections to calculate results."}
        </p>
      </div>
      {assets.length > 0 && (
        <div className="engineering-analysis-grid">
          <article className="engineering-analysis-card">
            <div className="engineering-card-heading">
              <h3>N-1 security</h3>
              <span>One outage at a time</span>
            </div>
            <p className="engineering-analysis-number">
              {covered} <small>of {security.total} outages covered</small>
            </p>
            {failures.length ? (
              <ul className="engineering-outage-list">
                {failures.slice(0, 6).map((item) => (
                  <li key={`${item.kind}-${item.componentId}`}>
                    <XCircle size={15} aria-hidden />
                    <div>
                      <strong>{item.label}</strong>
                      <span>
                        {item.extraUnservedMw > 0
                          ? `${format(item.extraUnservedMw)} MW more demand unserved`
                          : item.newOverloads.length
                            ? `${item.newOverloads.length} new overloaded lines`
                            : "Solver did not converge"}
                      </span>
                    </div>
                  </li>
                ))}
                {failures.length > 6 && (
                  <li className="engineering-more">{failures.length - 6} more outages not shown</li>
                )}
              </ul>
            ) : (
              <p className="engineering-card-note">
                {security.total
                  ? "No additional outages failed the current checks."
                  : "No contingencies to evaluate."}
              </p>
            )}
          </article>
          <article className="engineering-analysis-card">
            <div className="engineering-card-heading">
              <h3>Grid balance</h3>
              <span>{format(flow.dispatchedGenerationMw)} MW dispatched</span>
            </div>
            <div className="engineering-supply-list">
              {supplies.map((asset) => {
                const battery = flow.batteries.find((item) => item.id === asset.id);
                const output = battery?.dischargeMw ?? flow.dispatchMw[asset.id] ?? 0;
                const capacity = readNonNegativeNumber(asset.fields["capacityMw"]) ?? 0;
                return (
                  <div key={asset.id} className="engineering-supply-row">
                    <div>
                      <strong>{asset.name}</strong>
                      <span>
                        {format(output)} of {format(capacity)} MW
                      </span>
                    </div>
                    <div className="engineering-supply-track">
                      <i
                        style={{
                          width: `${capacity > 0 ? Math.min(100, (output / capacity) * 100) : 0}%`,
                        }}
                      />
                    </div>
                  </div>
                );
              })}
              {!supplies.length && (
                <p className="engineering-card-note">No generation or storage assets.</p>
              )}
            </div>
            <div className="engineering-timeline-summary">
              <span>Scenario timeline · {format(simulation.durationHours)} h</span>
              <strong>{format(simulation.totals.unservedMwh)} MWh unserved</strong>
              <small>
                {format(simulation.totals.servedMwh)} of {format(simulation.totals.demandMwh)} MWh
                served
              </small>
            </div>
          </article>
        </div>
      )}
      <details className="engineering-disclosure">
        <summary>Calculated power flow</summary>
        <p className="engineering-card-note">
          Full DC power-flow details: per-line flow, loading and status, plus the grid balance.
        </p>
        <GridBalancePanel />
        <GridFlowPanel showScenarioReset={false} />
      </details>
      <details className="engineering-disclosure">
        <summary>Scenario impact</summary>
        <ScenarioImpactPanel />
      </details>
      {dataset && <CityScenarios />}
      <details className="engineering-disclosure">
        <summary>
          Reports <span>your own notes</span>
        </summary>
        <EntriesList
          kind="report"
          icon={FileText}
          title="Reports"
          description="Keep your own engineering notes."
        />
      </details>
      <details className="engineering-disclosure">
        <summary>
          Assets and connections{" "}
          <span>
            {assets.length} assets · {connections.length} connections
          </span>
        </summary>
        <EntriesList
          kind="asset"
          icon={Cpu}
          title="Assets"
          description="Manage grid assets for this city."
        />
        <EntriesList
          kind="connection"
          icon={Link2}
          title="Connections"
          description="Manage connections between assets."
        />
      </details>
      {dataset && (
        <details className="engineering-disclosure">
          <summary>Mapped power infrastructure</summary>
          <p className="engineering-card-note">
            Read-only mapped power features for this city. They are not a utility inventory and not
            calculated power flow.
          </p>
          {dataset.features.filter((f) => f.kind === "power").length ? (
            <ul className="space-y-2">
              {dataset.features
                .filter((f) => f.kind === "power")
                .map((f) => (
                  <li key={f.id} className="text-xs">
                    <strong>{f.name}</strong>
                    <span className="block text-muted-foreground">
                      {f.tags["power"] ?? "power tag missing"} ·{" "}
                      {f.tags["voltage"] ? `${f.tags["voltage"]} V (mapped)` : "Voltage not mapped"}
                    </span>
                  </li>
                ))}
            </ul>
          ) : (
            <p className="engineering-card-note">
              No power infrastructure is tagged in this mapped neighborhood.
            </p>
          )}
        </details>
      )}
      <p className="engineering-card-note">
        Calculated results use the lossless DC model. Geographic paths are illustrative.
      </p>
    </section>
  );
}
