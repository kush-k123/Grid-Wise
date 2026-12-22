import { lazy, Suspense, useMemo, useState } from "react";
import { ClientOnly } from "@tanstack/react-router";
import {
  ArrowRight,
  Box,
  Cpu,
  FileText,
  Gauge,
  Link2,
  Minus,
  Network,
  Plus,
  RotateCcw,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { AppShell, PageHeading, PanelTitle } from "./shared";
import { EntryDialog } from "./entry-dialog";
import { EmptyState, EntriesList, EntryActions } from "./user-entries";
import { GridBalancePanel } from "./grid-balance-panel";
import { GridFlowPanel } from "./grid-flow-panel";
import { SampleGridButton } from "./sample-grid-button";
import { useGridScenario } from "./use-grid-scenario";
import type { EntryKind, WorkspaceEntry } from "@/data/workspace";
import { gridLinePresentation, gridVisualState, orientedFlowEndpoints } from "@/data/grid-visuals";
import { useCity } from "./city-store";
import { CitySearch } from "./city-search";
import { CityMap } from "./city-map";
import { CityScenarios } from "./city-scenarios";
import { ScenarioImpactPanel } from "./scenario-impact";
import { ScenarioSelector } from "./scenario-selector";
import { EngineeringOverviewAnalysis } from "./engineering-overview-analysis";
const UserGridScene = lazy(() => import("./user-grid-scene"));
export function EngineeringWorkspace({
  type = "overview",
}: {
  type?: "overview" | "topology" | "power-flow" | "city";
}) {
  const { dataset } = useCity();
  const {
    assets,
    connections,
    scenarios,
    scenario,
    applied,
    flow,
    setActiveScenarioId,
    resetScenario,
  } = useGridScenario();
  const visualState = useMemo(
    () => gridVisualState(assets, connections, applied.entries, flow),
    [assets, connections, applied.entries, flow],
  );
  const [networkView, setNetworkView] = useState(
    type === "topology" || type === "power-flow" ? "user" : "mapped",
  );
  const [dialog, setDialog] = useState<EntryKind | WorkspaceEntry | null>(null);
  const [selected, setSelected] = useState<WorkspaceEntry | null>(null);
  const [view, setView] = useState(type === "city" ? "3D" : "2D");
  const [zoom, setZoom] = useState(1);
  const title =
    type === "city"
      ? "City visualization"
      : type === "topology"
        ? "Network editor"
        : type === "power-flow"
          ? "Power flow"
          : "Electricity map";
  const position = (i: number) => ({ x: 160 + (i % 3) * 330, y: 210 + Math.floor(i / 3) * 180 });
  const height = Math.max(650, Math.ceil(assets.length / 3) * 180 + 190);
  const selectedAsset = selected ? (assets.find((a) => a.id === selected.id) ?? null) : null;
  const fmt = (n: number) => Number(n.toFixed(2)).toString();
  return (
    <AppShell mode="engineer" title={title}>
      <div className="engineering-dashboard">
        <div className="page-content pb-4">
          <PageHeading
            title={title}
            description={
              dataset
                ? "Explore mapped connections or build your own network."
                : "Choose a city to explore, or start with your own grid assets."
            }
            action={
              <div className="flex flex-wrap gap-2">
                <SampleGridButton />
                <Button
                  variant="outline"
                  disabled={assets.length < 2}
                  onClick={() => setDialog("connection")}
                >
                  <Link2 />
                  Add connection
                </Button>
                <Button onClick={() => setDialog("asset")}>
                  <Plus />
                  Add grid asset
                </Button>
              </div>
            }
          />
          <div className="engineering-location-controls">
            {dataset && (
              <div className="engineering-network-switch" role="group" aria-label="Network view">
                <Button
                  variant={networkView === "mapped" ? "secondary" : "ghost"}
                  onClick={() => setNetworkView("mapped")}
                >
                  Mapped electricity network
                </Button>
                <Button
                  variant={networkView === "user" ? "secondary" : "ghost"}
                  onClick={() => setNetworkView("user")}
                >
                  Your network ({assets.length})
                </Button>
              </div>
            )}
            <CitySearch />
          </div>
          {type === "overview" && (
            <section className="panel mt-4" aria-label="Manage scenarios">
              <PanelTitle
                title="Scenarios"
                description="Select, create or delete a scenario for the current city."
                action={
                  <Button onClick={() => setDialog("scenario")}>
                    <Plus /> Create scenario
                  </Button>
                }
              />
              <ScenarioSelector allowDelete />
            </section>
          )}
        </div>
        {dataset && networkView === "mapped" ? (
          <CityMap key={`${dataset.loadedAt}-${type}`} initial3D={type === "city"} />
        ) : (
          <div className="workspace">
            <section className="network-work network-grid">
              {assets.length === 0 ? (
                <div className="grid-empty-network">
                  <EmptyState
                    icon={Network}
                    title="Your grid is empty"
                    description="Add a generator, substation, transformer, or another asset to get started."
                    action={
                      <Button onClick={() => setDialog("asset")}>
                        <Plus />
                        Add grid asset
                      </Button>
                    }
                  />
                </div>
              ) : (
                <>
                  <div className="workspace-head">
                    <div>
                      <h1>Your network</h1>
                      <p>
                        {assets.length} assets · {connections.length} connections ·{" "}
                        {scenario ? `Scenario: ${scenario.name}` : "Baseline"}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center justify-end gap-2">
                      {scenarios.length > 0 && (
                        <label className="flex items-center gap-2 text-[10px] text-muted-foreground">
                          Scenario
                          <select
                            aria-label="Active scenario"
                            className="rounded border bg-background px-2 py-1 text-[10px]"
                            value={scenario?.id ?? ""}
                            onChange={(event) => setActiveScenarioId(event.target.value || null)}
                          >
                            <option value="">Baseline (no scenario)</option>
                            {scenarios.map((entry) => (
                              <option key={entry.id} value={entry.id}>
                                {entry.name}
                              </option>
                            ))}
                          </select>
                        </label>
                      )}
                      {scenarios.length > 0 && (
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
                      <Button
                        variant={view === "2D" ? "secondary" : "ghost"}
                        size="sm"
                        onClick={() => setView("2D")}
                      >
                        2D
                      </Button>
                      <Button
                        variant={view === "3D" ? "secondary" : "ghost"}
                        size="sm"
                        onClick={() => setView("3D")}
                      >
                        3D
                      </Button>
                    </div>
                  </div>
                  {view === "3D" ? (
                    <ClientOnly
                      fallback={<p className="p-10 text-muted-foreground">Loading view…</p>}
                    >
                      <Suspense
                        fallback={<p className="p-10 text-muted-foreground">Loading view…</p>}
                      >
                        <UserGridScene
                          assets={assets}
                          connections={connections}
                          visualState={visualState}
                          onSelect={setSelected}
                        />
                      </Suspense>
                    </ClientOnly>
                  ) : (
                    <svg
                      viewBox={`0 0 1050 ${height}`}
                      className="network-svg"
                      aria-label="Your grid power-flow diagram"
                    >
                      <g
                        transform={`translate(${525 - 525 * zoom} ${height / 2 - (height / 2) * zoom}) scale(${zoom})`}
                      >
                        {connections.map((c) => {
                          const i = assets.findIndex((a) => a.id === c.fields["from"]);
                          const j = assets.findIndex((a) => a.id === c.fields["to"]);
                          if (i < 0 || j < 0) return null;
                          const from = position(i);
                          const to = position(j);
                          const state = visualState.lines[c.id];
                          if (!state) return null;
                          const presentation = gridLinePresentation(state);
                          const status = state.status;
                          const hasFlow = presentation.effect === "flow";
                          const { start, end } = orientedFlowEndpoints(state, from, to);
                          const angle =
                            (Math.atan2(end.y - start.y, end.x - start.x) * 180) / Math.PI;
                          const midX = (start.x + end.x) / 2;
                          const midY = (start.y + end.y) / 2;
                          const route =
                            state.flowFromId && state.flowToId
                              ? `${assets.find((a) => a.id === state.flowFromId)?.name ?? state.flowFromId} → ${assets.find((a) => a.id === state.flowToId)?.name ?? state.flowToId}`
                              : "";
                          const flowDetail =
                            presentation.effect === "outage"
                              ? "out of service"
                              : hasFlow
                                ? `${state.magnitudeMw.toFixed(2)} MW ${route}${state.ratingMw !== null ? ` of ${state.ratingMw} MW` : ""}${state.loadingPct !== null ? ` (${state.loadingPct.toFixed(1)}% loaded)` : ""}`
                                : "no calculated flow";
                          const lineClass = presentation.effect;
                          return (
                            <g
                              key={c.id}
                              className={`network-edge ${hasFlow ? "has-flow" : "no-flow-edge"}`}
                              data-line-id={c.id}
                              data-status={status}
                              data-has-flow={String(hasFlow)}
                              data-flow-direction={state.direction}
                              data-flow-from-id={state.flowFromId ?? ""}
                              data-flow-to-id={state.flowToId ?? ""}
                              data-tone={presentation.tone}
                              data-animated={String(presentation.animated)}
                            >
                              <title>{`${c.name}: ${flowDetail}`}</title>
                              <line
                                x1={start.x}
                                y1={start.y}
                                x2={end.x}
                                y2={end.y}
                                className={`network-line ${lineClass} status-${status}`}
                                data-line-id={c.id}
                                data-status={status}
                                data-flow-mw={state.flowMw.toFixed(3)}
                                data-flow-magnitude-mw={state.magnitudeMw.toFixed(3)}
                                data-flow-direction={state.direction}
                                data-has-flow={String(hasFlow)}
                                data-flow-from-id={state.flowFromId ?? ""}
                                data-flow-to-id={state.flowToId ?? ""}
                                data-rating-mw={state.ratingMw ?? ""}
                                data-loading-pct={
                                  state.loadingPct === null ? "" : state.loadingPct.toFixed(1)
                                }
                                data-flow-animation-sec={
                                  state.animationDurationSec === null
                                    ? ""
                                    : state.animationDurationSec.toFixed(2)
                                }
                                style={{
                                  strokeWidth: state.strokeWidth,
                                  opacity: presentation.opacity,
                                  animationDuration:
                                    state.animationDurationSec !== null
                                      ? `${state.animationDurationSec}s`
                                      : undefined,
                                }}
                              />
                              {hasFlow && (
                                <polygon
                                  className={`network-flow-arrow status-${status}`}
                                  points="-5,-4 6,0 -5,4"
                                  transform={`translate(${midX} ${midY}) rotate(${angle})`}
                                  aria-hidden="true"
                                />
                              )}
                            </g>
                          );
                        })}
                        {assets.map((a, i) => {
                          const p = position(i);
                          const node = visualState.nodes[a.id];
                          const status = node?.status ?? "idle";
                          const detail = node?.detail ?? "No calculated status";
                          return (
                            <g
                              key={a.id}
                              className={`grid-node status-${status}`}
                              role="button"
                              tabIndex={0}
                              aria-label={`Inspect ${a.name}: ${detail}`}
                              data-status={status}
                              transform={`translate(${p.x} ${p.y})`}
                              onClick={() => setSelected(a)}
                              onKeyDown={(e) => {
                                if (e.key === "Enter") setSelected(a);
                              }}
                            >
                              <title>{detail}</title>
                              <rect
                                x="-110"
                                y="-25"
                                width="220"
                                height="100"
                                fill="transparent"
                                pointerEvents="all"
                              />
                              <circle className="node-ring" r="19" />
                              <circle className="node-center" r="6" />
                              <text textAnchor="middle" y="42" className="node-label">
                                {a.name.length > 30 ? `${a.name.slice(0, 27)}…` : a.name}
                              </text>
                              <text textAnchor="middle" y="58" className="node-sub">
                                {a.fields["type"]}
                              </text>
                            </g>
                          );
                        })}
                      </g>
                    </svg>
                  )}
                  <div className="network-controls">
                    {view === "2D" && (
                      <>
                        <Button
                          variant="secondary"
                          size="icon"
                          aria-label="Zoom in"
                          title="Zoom in"
                          onClick={() => setZoom((z) => Math.min(2, z + 0.2))}
                        >
                          <Plus />
                        </Button>
                        <Button
                          variant="secondary"
                          size="icon"
                          aria-label="Zoom out"
                          title="Zoom out"
                          onClick={() => setZoom((z) => Math.max(0.5, z - 0.2))}
                        >
                          <Minus />
                        </Button>
                        <Button
                          variant="secondary"
                          size="icon"
                          aria-label="Reset view"
                          title="Reset view"
                          onClick={() => setZoom(1)}
                        >
                          <RotateCcw />
                        </Button>
                      </>
                    )}
                    <span className="badge bg-card">{view}</span>
                  </div>
                  <div className="network-legend" aria-label="Calculated flow legend">
                    <span>
                      <i className="network-swatch ok" />
                      Within limit
                    </span>
                    <span>
                      <i className="network-swatch near" />
                      Near limit
                    </span>
                    <span>
                      <i className="network-swatch overload" />
                      Overloaded
                    </span>
                    <span>
                      <i className="network-swatch no-flow" />
                      No calculated flow
                    </span>
                    <span>
                      <i className="network-swatch outage" />
                      Out of service
                    </span>
                  </div>
                </>
              )}
            </section>
            <aside className="analysis-panel">
              <div>
                <PanelTitle title="Your grid" />
                {[
                  ["Assets", String(assets.length)],
                  ["Connections", String(connections.length)],
                  ["Unserved demand", `${fmt(flow.unservedLoadMw)} MW`],
                  ["Overloaded lines", String(flow.overloadCount)],
                ].map(([label, value]) => (
                  <div className="analysis-metric" key={label}>
                    <span>{label}</span>
                    <strong>{value}</strong>
                  </div>
                ))}
                <p className="text-[10px] leading-6 text-muted-foreground mt-6">
                  Line color and thickness show calculated loading against rating; moving dashes and
                  arrows show calculated flow direction, with faster movement for larger MW flow. No
                  calculated flow or an out-of-service line is not animated. No live measurements;
                  electrical values use a lossless DC approximation from your own entries and
                  defaults are assumptions.
                </p>
              </div>
              <div className="analysis-block">
                {selectedAsset ? (
                  <>
                    <div className="flex justify-between items-center gap-2">
                      <h2 className="break-words">{selectedAsset.name}</h2>
                      <EntryActions entry={selectedAsset} onEdit={setDialog} />
                    </div>
                    {visualState.nodes[selectedAsset.id] && (
                      <div className="analysis-metric">
                        <span>Calculated status</span>
                        <strong className="break-words">
                          {visualState.nodes[selectedAsset.id]?.detail}
                        </strong>
                      </div>
                    )}
                    {Object.entries(selectedAsset.fields)
                      .filter(
                        ([key, value]) => !["notes", "cityId", "cityName"].includes(key) && value,
                      )
                      .map(([key, value]) => (
                        <div className="analysis-metric" key={key}>
                          <span className="capitalize">{key}</span>
                          <strong className="break-words">{value}</strong>
                        </div>
                      ))}
                  </>
                ) : (
                  <>
                    <h2>Asset details</h2>
                    <p className="text-xs text-muted-foreground leading-6">
                      {assets.length === 0
                        ? "No assets added."
                        : "Select an asset to see its details."}
                    </p>
                  </>
                )}
              </div>
            </aside>
          </div>
        )}
        {type === "overview" && <EngineeringOverviewAnalysis />}
        {type === "power-flow" && (
          <div className="page-content">
            <GridBalancePanel />
            <GridFlowPanel showScenarioReset={false} />
          </div>
        )}
        {dialog && (
          <EntryDialog
            kind={typeof dialog === "string" ? dialog : dialog.kind}
            {...(typeof dialog === "string" ? {} : { entry: dialog })}
            onClose={() => setDialog(null)}
          />
        )}
      </div>
    </AppShell>
  );
}
export function AssetsPage() {
  const { dataset } = useCity();
  return (
    <AppShell mode="engineer" title="Assets">
      <div className="page-content">
        <PageHeading
          title="Grid assets"
          description="Build your own inventory of grid infrastructure."
        />
        <CitySearch />
        <div className="mb-6">
          <SampleGridButton />
        </div>
        {dataset && (
          <section className="mb-8">
            <PanelTitle
              title={`${dataset.city.name} · mapped power infrastructure`}
              description="Read-only OpenStreetMap records; not a complete utility inventory."
            />
            {dataset.features.filter((f) => f.kind === "power").length ? (
              <div className="space-y-3">
                {dataset.features
                  .filter((f) => f.kind === "power")
                  .map((f) => (
                    <article className="panel" key={f.id}>
                      <h3 className="text-sm">{f.name}</h3>
                      <p className="text-xs text-muted-foreground mt-2">
                        {f.tags["power"]} ·{" "}
                        {f.tags["voltage"]
                          ? `${f.tags["voltage"]} V (mapped)`
                          : "Voltage not mapped"}
                      </p>
                      <a
                        className="text-xs text-primary inline-block mt-3"
                        target="_blank"
                        rel="noreferrer"
                        href={`https://www.openstreetmap.org/${f.id}`}
                      >
                        View source ↗
                      </a>
                    </article>
                  ))}
              </div>
            ) : (
              <p className="text-xs text-muted-foreground py-6">
                No power infrastructure is tagged in this mapped neighborhood. This does not mean
                there is no grid.
              </p>
            )}
          </section>
        )}
        <EntriesList
          kind="asset"
          icon={Cpu}
          title="Your assets"
          description="Generators, substations, transformers, storage and more."
        />
        <div className="mt-10">
          <EntriesList
            kind="connection"
            icon={Link2}
            title="Connections"
            description="Connect the assets in your grid."
          />
        </div>
        <GridBalancePanel />
        <GridFlowPanel />
      </div>
    </AppShell>
  );
}
export function ReportsPage() {
  return (
    <AppShell mode="engineer" title="Reports">
      <div className="page-content">
        <PageHeading
          title="Reports"
          description="Keep your own engineering notes and assessments."
        />
        <CitySearch />
        <EntriesList
          kind="report"
          icon={FileText}
          title="Your reports"
          description="No reports are generated automatically."
        />
      </div>
    </AppShell>
  );
}
export function ScenarioPage() {
  return (
    <AppShell mode="engineer" title="Scenario Testing">
      <div className="page-content">
        <PageHeading
          title="Scenarios"
          description="Configure user-authored scenarios and inspect their calculated electrical impact on your own grid. The geographic city map below remains illustrative."
        />
        <CitySearch />
        <ScenarioImpactPanel />
        <EntriesList
          kind="scenario"
          icon={Gauge}
          title="Your scenarios"
          description="Supported types change loads, generation, storage or lines in the lossless DC calculation. Transformer overload and Other have no electrical model yet and leave the grid unchanged. Compare results in Power Flow and the 2D / 3D Network editor."
        />
        <CityScenarios />
      </div>
    </AppShell>
  );
}
