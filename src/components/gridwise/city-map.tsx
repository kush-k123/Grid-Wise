import { lazy, Suspense, memo, useMemo, useRef, useState } from "react";
import { ClientOnly } from "@tanstack/react-router";
import {
  ExternalLink,
  Minus,
  Plus,
  RotateCcw,
  Play,
  Pause,
  Zap,
  FlaskConical,
  MapPin,
  X,
  Network,
} from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { projectPoint, type CityFeature, type CityDataset } from "@/data/city";
import { useCity } from "./city-store";
import { cityProviderOptions, flowerMoundProviderSource } from "@/data/city-providers";
import {
  checkGridSelection,
  flowStatistics,
  type CheckScope,
  type GridCheck,
} from "@/data/grid-checks";
import { GridSelectionChecks } from "./grid-selection-checks";
import { useWorkspace } from "./workspace-store";
import { selectedCityScenario, scenarioDisplay } from "@/data/scenario-display";
import {
  mappedOperators,
  powerDetails,
  illustrativeFlow,
  sourceCandidates,
  providerSource,
  providerSources,
} from "@/data/power-network";
const CityMapScene = lazy(() => import("./city-map-scene"));
function formatFeatureCounts(counts: Record<string, number>) {
  return (
    Object.entries(counts)
      .map(([kind, count]) => `${kind} ${count.toLocaleString()}`)
      .join(" · ") || "none"
  );
}
const BaseLayers = memo(function BaseLayers({
  features,
  paths,
  showRoads,
}: {
  features: CityFeature[];
  paths: Map<string, string>;
  showRoads: boolean;
}) {
  return (
    <>
      {features
        .filter((f) => f.kind === "water" || f.kind === "park")
        .map((f) => (
          <path
            key={f.id}
            d={`${paths.get(f.id) ?? ""} Z`}
            className={f.kind === "water" ? "map-water" : "map-park"}
          />
        ))}
      {showRoads &&
        features
          .filter((f) => f.kind === "road")
          .map((f) => <path key={f.id} d={paths.get(f.id) ?? ""} className="map-road" />)}
    </>
  );
});

const BuildingLayer = memo(function BuildingLayer({
  buildings,
  paths,
  onSelect,
}: {
  buildings: CityFeature[];
  paths: Map<string, string>;
  onSelect: (feature: CityFeature) => void;
}) {
  return (
    <>
      {buildings.map((f) => (
        <path
          key={f.id}
          d={`${paths.get(f.id) ?? ""} Z`}
          className="map-building"
          onClick={() => onSelect(f)}
        />
      ))}
    </>
  );
});

export function CityMap({ initial3D = false }: { initial3D?: boolean }) {
  const { dataset } = useCity();
  if (!dataset) return null;
  return (
    <CityElectricityMap
      key={`${dataset.city.id}:${dataset.center.lat}:${dataset.center.lon}`}
      dataset={dataset}
      initial3D={initial3D}
    />
  );
}
function CityElectricityMap({ dataset, initial3D }: { dataset: CityDataset; initial3D: boolean }) {
  const { state, activeScenarioId } = useWorkspace();
  const activeScenario = selectedCityScenario(state.entries, dataset.city.id, activeScenarioId);
  const [view, setView] = useState(initial3D ? "3D" : "2D");
  const [sourceId, setSourceId] = useState("illustrative");
  const [providerName, setProviderName] = useState("");
  const [providerChoice, setProviderChoice] = useState("none");
  const [testResult, setTestResult] = useState<{ signature: string; checks: GridCheck[] } | null>(
    null,
  );
  const [playing, setPlaying] = useState(true);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [cameraRevision, setCameraRevision] = useState(0);
  const [cameraZoom, setCameraZoom] = useState(0);
  const drag = useRef<{ x: number; y: number; moved: boolean } | null>(null);
  const [selected, setSelected] = useState<CityFeature | null>(null);
  const [layers, setLayers] = useState<Record<string, boolean>>({
    buildings: true,
    roads: true,
    power: true,
  });
  const powers = useMemo(() => dataset.features.filter((f) => f.kind === "power"), [dataset]);
  const buildings = useMemo(() => dataset.features.filter((f) => f.kind === "building"), [dataset]);
  const operators = mappedOperators(dataset.features);
  const providers = cityProviderOptions(dataset);
  const chosenProvider = providers.find((provider) => `mapped:${provider.name}` === providerChoice);
  const hasDirectory = providers.some((provider) => provider.provenance === "city-directory");
  const providerIndex = providers.findIndex((provider) => provider === chosenProvider);
  const baseline = useMemo(
    () => illustrativeFlow(dataset, sourceId, providerIndex),
    [dataset, sourceId, providerIndex],
  );
  const display = useMemo(
    () => scenarioDisplay(baseline, activeScenario),
    [baseline, activeScenario],
  );
  const flow = display.flow;
  const activeProviderName =
    providerChoice === "manual" ? providerName.trim() : chosenProvider?.name || "";
  const availableSources = activeProviderName
    ? providerSources(dataset, activeProviderName)
    : sourceCandidates(dataset);
  const stats = flowStatistics(flow);
  const signature = JSON.stringify([
    providerChoice,
    providerName,
    sourceId,
    layers,
    view,
    dataset.loadedAt,
    activeScenario,
  ]);
  const runTest = (scope: CheckScope) =>
    setTestResult({
      signature,
      checks: checkGridSelection({
        data: dataset,
        flow,
        provider: activeProviderName,
        sourceId,
        layers,
        scope,
      }),
    });
  const sourceName =
    (providerChoice === "manual" ? providerName.trim() : chosenProvider?.name) ||
    flow.sourceFeature?.tags["operator"] ||
    flow.sourceFeature?.name ||
    "Provider connection";
  const paths = useMemo(() => {
    const toPath = (f: CityFeature) =>
      f.points
        .map((p, i) => {
          const [x, y] = projectPoint(p, dataset.center);
          return `${i === 0 ? "M" : "L"}${x.toFixed(1)} ${y.toFixed(1)}`;
        })
        .join(" ");
    return new Map(dataset.features.map((f) => [f.id, toPath(f)] as const));
  }, [dataset]);
  const path = (f: CityFeature) => paths.get(f.id) ?? "";
  const flowLayer = useMemo(() => {
    if (!layers["power"]) return null;
    return (
      <g className="map-flow-layer">
        {flow.paths.map((p) => {
          const d = p.points.map(([x, y], i) => `${i ? "L" : "M"}${x} ${y}`).join(" ");
          return (
            <g key={p.id}>
              <path className="map-flow" d={d} />
              <path
                className="map-flow-pulse"
                style={{ animationDuration: `${2 / (flow.animationSpeed || 1)}s` }}
                d={d}
              />
            </g>
          );
        })}
      </g>
    );
  }, [flow, layers]);
  const scenarioLayer = useMemo(() => {
    const overlay = flow.scenarioOverlay;
    if (!layers["power"] || !overlay) return null;
    return (
      <g className="map-scenario-overlay" pointerEvents="none" aria-hidden="true">
        {overlay.paths.map((path) => {
          const d = path.points.map(([x, y], i) => `${i ? "L" : "M"}${x} ${y}`).join(" ");
          return (
            <g key={path.id}>
              <path
                d={d}
                fill="none"
                strokeWidth="8"
                vectorEffect="non-scaling-stroke"
                style={{ stroke: "var(--border)" }}
              />
              <path
                d={d}
                fill="none"
                stroke={overlay.color}
                strokeWidth="4.5"
                vectorEffect="non-scaling-stroke"
              />
              <path
                d={d}
                fill="none"
                strokeWidth="2.5"
                strokeDasharray={overlay.kind === "outage" ? "3 8" : "4 14"}
                vectorEffect="non-scaling-stroke"
                className={overlay.kind === "outage" ? undefined : "map-scenario-pulse"}
                style={{
                  stroke: "var(--foreground)",
                  animationDuration: `${1.5 / (flow.animationSpeed || 1)}s`,
                }}
              />
            </g>
          );
        })}
      </g>
    );
  }, [flow, layers]);
  return (
    <div className="engineering-map-dashboard">
      <div className="grid-map-stats" aria-label="Selection statistics">
        {[
          ["Mapped buildings", flow.mappedBuildings],
          ["Illustrated destinations", stats.destinations],
          ["Mapped power assets", powers.length],
          ["Illustrative paths hidden by scenario", display.disabled],
        ].map(([label, value]) => (
          <div key={label}>
            <strong>{value}</strong>
            <span>{label}</span>
          </div>
        ))}
      </div>
      <p className="grid-note" role="note" data-map-illustrative-note>
        Illustrative geographic map: feeder paths are conceptual, building links are not verified
        electrical connections, and building usage is unknown unless mapped. This map does not
        represent measured utility power flow or invent substations or consumption.
      </p>
      <div className="map-scenario-legend" role="status">
        <span
          className="map-scenario-swatch"
          style={{ background: flow.scenarioOverlay?.color ?? "var(--primary)" }}
        />
        <div>
          <strong>
            {activeScenario
              ? `${activeScenario.name} · ${activeScenario.fields["type"]}`
              : "Baseline"}
          </strong>
          {flow.scenarioOverlay && (
            <p>
              {flow.scenarioOverlay.paths.length} highlighted illustrative paths ·{" "}
              {layers["power"]
                ? "Thicker traces show the scenario effect."
                : "Enable Power paths to see the effect."}{" "}
              {flow.scenarioOverlay.kind === "outage"
                ? "Dashed traces mark affected paths."
                : "Moving pulses show the illustrated direction."}
            </p>
          )}
          <p aria-live="polite">{display.description}</p>
        </div>
      </div>
      <div className="grid-map-heading">
        <div>
          <h2>
            {dataset.city.name}{" "}
            <span className="text-muted-foreground font-normal">/ Geographic city map</span>
          </h2>
          <p>
            {((dataset.radius * 2) / 1000).toFixed(1)} km neighborhood · Public mapping ·
            Illustrative geography, not calculated power flow
          </p>
          {dataset.mapLoad?.simplified && (
            <p className="grid-map-simplification-note" role="status">
              Display simplified for performance: {dataset.features.length.toLocaleString()} of{" "}
              {Object.values(dataset.mapLoad.featuresAfterClip)
                .reduce((sum, count) => sum + count, 0)
                .toLocaleString()}{" "}
              clipped features shown; dense outlines are reduced.
            </p>
          )}
        </div>
        <div className="grid-view-tools">
          <div className="grid-segment" role="group" aria-label="Map view">
            <Button
              variant={view === "2D" ? "secondary" : "ghost"}
              aria-pressed={view === "2D"}
              onClick={() => setView("2D")}
            >
              2D map
            </Button>
            <Button
              variant={view === "3D" ? "secondary" : "ghost"}
              aria-pressed={view === "3D"}
              onClick={() => setView("3D")}
            >
              3D city
            </Button>
          </div>
          {(
            [
              ["roads", "Streets"],
              ["buildings", "Buildings"],
              ["power", "Power paths"],
            ] as const
          ).map(([key, label]) => (
            <Button
              key={key}
              variant={layers[key] ? "secondary" : "outline"}
              aria-pressed={!!layers[key]}
              onClick={() => setLayers((current) => ({ ...current, [key]: !current[key] }))}
            >
              {label}
            </Button>
          ))}
        </div>
      </div>
      <div className="workspace city-electricity-workspace">
        <section
          className="network-work"
          aria-label="City map"
          data-flow-source={flow.source.join(",")}
          data-active-scenario={activeScenario?.id || "baseline"}
        >
          <div className="grid-map-caption" role="status">
            <Zap size={16} />
            <div>
              <strong>{sourceName}</strong>
              <span>
                {activeScenario?.name || "Baseline"} · Illustrative path styling only, not
                calculated power flow
              </span>
            </div>
          </div>
          {dataset.features.length === 0 ? (
            <div className="grid-map-empty-state" role="status">
              <h3>Map data is unavailable</h3>
              <p>
                {dataset.sources.find((source) => source.name === "OpenStreetMap")?.detail ||
                  "No mapped geometry was returned for this area."}
              </p>
              <p>
                Try loading a smaller area or another location. Weather context may still be
                available.
              </p>
            </div>
          ) : view === "3D" ? (
            <ClientOnly fallback={<p className="p-10">Preparing map…</p>}>
              <Suspense fallback={<p className="p-10">Preparing map…</p>}>
                <CityMapScene
                  key={cameraRevision}
                  cameraZoom={cameraZoom}
                  data={dataset}
                  onSelect={setSelected}
                  layers={layers}
                  flow={flow}
                  playing={playing}
                />
              </Suspense>
            </ClientOnly>
          ) : (
            <svg
              className={`network-svg city-map-svg ${playing ? "" : "map-flow-paused"}`}
              viewBox={`${-dataset.radius} ${-dataset.radius} ${dataset.radius * 2} ${dataset.radius * 2}`}
              aria-label="Mapped city footprints"
              onPointerDown={(e) => {
                drag.current = { x: e.clientX, y: e.clientY, moved: false };
              }}
              onPointerUp={(e) => {
                if (e.currentTarget.hasPointerCapture(e.pointerId))
                  e.currentTarget.releasePointerCapture(e.pointerId);
                drag.current = null;
              }}
              onPointerCancel={() => {
                drag.current = null;
              }}
              onPointerMove={(e) => {
                const start = drag.current;
                if (!start || !e.buttons) return;
                if (!start.moved && Math.hypot(e.clientX - start.x, e.clientY - start.y) < 4)
                  return;
                start.moved = true;
                e.currentTarget.setPointerCapture(e.pointerId);
                const matrix = e.currentTarget.getScreenCTM();
                if (!matrix) return;
                const inverse = matrix.inverse();
                const a = new DOMPoint(start.x, start.y).matrixTransform(inverse);
                const b = new DOMPoint(e.clientX, e.clientY).matrixTransform(inverse);
                setPan((p) => ({ x: p.x + b.x - a.x, y: p.y + b.y - a.y }));
                start.x = e.clientX;
                start.y = e.clientY;
              }}
            >
              <g transform={`translate(${pan.x} ${pan.y}) scale(${zoom})`}>
                <BaseLayers
                  features={dataset.features}
                  paths={paths}
                  showRoads={!!layers["roads"]}
                />
                {flowLayer}
                {layers["buildings"] && (
                  <>
                    <BuildingLayer buildings={buildings} paths={paths} onSelect={setSelected} />
                    {selected?.kind === "building" && (
                      <path
                        d={`${path(selected)} Z`}
                        className="map-building map-feature-selected"
                        pointerEvents="none"
                      />
                    )}
                  </>
                )}
                {scenarioLayer}
                {layers["power"] &&
                  powers.map((f) => {
                    if (f.points.length > 1)
                      return (
                        <path
                          key={f.id}
                          d={path(f)}
                          className={`map-power ${selected?.id === f.id ? "map-feature-selected" : ""}`}
                          role="button"
                          tabIndex={0}
                          aria-label={`Inspect ${f.name}`}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" || e.key === " ") {
                              e.preventDefault();
                              setSelected(f);
                            }
                          }}
                          onClick={() => setSelected(f)}
                        >
                          <title>{f.name}</title>
                        </path>
                      );
                    const p = f.points[0];
                    if (!p) return null;
                    const [x, y] = projectPoint(p, dataset.center);
                    return (
                      <circle
                        key={f.id}
                        cx={x}
                        cy={y}
                        r="8"
                        className={`map-power-node ${selected?.id === f.id ? "map-feature-selected" : ""}`}
                        role="button"
                        tabIndex={0}
                        aria-label={`Inspect ${f.name}`}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            setSelected(f);
                          }
                        }}
                        onClick={() => setSelected(f)}
                      >
                        <title>{f.name}</title>
                      </circle>
                    );
                  })}
                {layers["power"] && (
                  <g transform={`translate(${flow.source[0]} ${flow.source[1]})`}>
                    <rect x="-14" y="-14" width="28" height="28" rx="3" className="map-source" />
                    <path d="M2 -9 L-6 1 H1 L-2 9 L7 -2 H1 Z" className="map-source-bolt" />
                    <text className="map-source-label" x="22" y="5">
                      {sourceName.length > 32 ? `${sourceName.slice(0, 29)}…` : sourceName}
                    </text>
                  </g>
                )}
              </g>
            </svg>
          )}
          <div className="grid-map-controls">
            <Button
              variant="secondary"
              size="icon"
              aria-label="Zoom in"
              title="Zoom in"
              onClick={() =>
                view === "2D" ? setZoom((z) => Math.min(5, z + 0.25)) : setCameraZoom((z) => z + 1)
              }
            >
              <Plus />
            </Button>
            <Button
              variant="secondary"
              size="icon"
              aria-label="Zoom out"
              title="Zoom out"
              onClick={() =>
                view === "2D"
                  ? setZoom((z) => Math.max(0.5, z - 0.25))
                  : setCameraZoom((z) => z - 1)
              }
            >
              <Minus />
            </Button>
            <Button
              variant="secondary"
              size="icon"
              aria-label="Reset view"
              title="Reset view"
              onClick={() => {
                setZoom(1);
                setPan({ x: 0, y: 0 });
                setCameraZoom(0);
                setCameraRevision((n) => n + 1);
              }}
            >
              <RotateCcw />
            </Button>
            <span className="grid-control-divider" />
            <Button
              variant="secondary"
              size="icon"
              aria-label={playing ? "Pause electricity animation" : "Play electricity animation"}
              title={playing ? "Pause electricity animation" : "Play electricity animation"}
              onClick={() => setPlaying((p) => !p)}
            >
              {playing ? <Pause /> : <Play />}
            </Button>
          </div>
          {selected && (
            <div className="grid-map-inspector" aria-live="polite">
              <div className="flex justify-between gap-2 items-center">
                <h3 className="text-sm break-words">{selected.name}</h3>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label="Close asset details"
                  onClick={() => setSelected(null)}
                >
                  <X />
                </Button>
              </div>
              <p>
                {selected.kind === "building"
                  ? `${selected.height} m · ${selected.heightEstimated ? "Estimated" : "Mapped"} height`
                  : selected.tags["power"] || selected.kind}
              </p>
              {selected.kind === "power" &&
                powerDetails(selected).map(([label, value]) => (
                  <div className="analysis-metric" key={label}>
                    <span>{label}</span>
                    <strong>{value}</strong>
                  </div>
                ))}
              <a
                className="text-primary text-xs inline-flex gap-1 items-center mt-3"
                href={`https://www.openstreetmap.org/${selected.id}`}
                target="_blank"
                rel="noreferrer"
              >
                Open map record <ExternalLink size={12} />
              </a>
            </div>
          )}
          <a
            className="grid-map-credit"
            href="https://www.openstreetmap.org/copyright"
            target="_blank"
            rel="noreferrer"
          >
            © OpenStreetMap contributors
          </a>
        </section>
        <aside className="analysis-panel grid-control-panel">
          <Tabs defaultValue="connection">
            <TabsList className="grid w-full grid-cols-3">
              <TabsTrigger value="connection">Setup</TabsTrigger>
              <TabsTrigger value="checks">Checks</TabsTrigger>
              <TabsTrigger value="data">Map data</TabsTrigger>
            </TabsList>
            <TabsContent value="connection" className="space-y-5 mt-6">
              <div>
                <h3 className="grid-section-title">
                  <Zap size={16} />
                  Electricity provider
                </h3>
                <div className="flex gap-2 mt-3">
                  <Select
                    value={providerChoice}
                    onValueChange={(value) => {
                      setProviderChoice(value);
                      setSourceId(
                        value.startsWith("mapped:")
                          ? providerSource(dataset, value.slice(7))
                          : "illustrative",
                      );
                      setSelected(null);
                    }}
                  >
                    <SelectTrigger
                      id="city-provider"
                      aria-label="Electricity provider"
                      className="min-w-0 flex-1"
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="dark grid-theme">
                      <SelectItem value="none">Choose a provider</SelectItem>
                      {providers.map((provider) => (
                        <SelectItem key={provider.name} value={`mapped:${provider.name}`}>
                          {provider.name}
                        </SelectItem>
                      ))}
                      <SelectItem value="manual">Other / enter a name</SelectItem>
                    </SelectContent>
                  </Select>
                  <Button
                    variant="outline"
                    size="icon"
                    aria-label="Test provider"
                    title="Test provider"
                    onClick={() => {
                      runTest("provider");
                    }}
                  >
                    <FlaskConical />
                  </Button>
                </div>
                {providerChoice === "manual" && (
                  <label className="block text-xs mt-3">
                    Provider name
                    <input
                      className="w-full mt-2"
                      aria-label="Provider name"
                      value={providerName}
                      placeholder="Enter provider name"
                      maxLength={80}
                      onChange={(e) => setProviderName(e.target.value)}
                    />
                  </label>
                )}
                <p className="grid-note">
                  {hasDirectory
                    ? "City-listed delivery utilities; service depends on your address."
                    : operators.length
                      ? "Operators from mapped infrastructure; not a complete supplier list."
                      : "No sourced providers found for this city. You can enter a name."}
                </p>
                {chosenProvider && (
                  <a
                    href={chosenProvider.url}
                    target="_blank"
                    rel="noreferrer"
                    className="grid-source-link"
                  >
                    {chosenProvider.role} <ExternalLink size={12} />
                  </a>
                )}
                {hasDirectory && (
                  <a
                    href={flowerMoundProviderSource}
                    target="_blank"
                    rel="noreferrer"
                    className="grid-source-link"
                  >
                    City utility reference <ExternalLink size={12} />
                  </a>
                )}
              </div>
              <div>
                <label className="grid-section-title" htmlFor="connection-origin">
                  <Network size={16} />
                  Connection origin
                </label>
                <div className="flex gap-2 mt-3">
                  <Select value={sourceId} onValueChange={setSourceId}>
                    <SelectTrigger
                      id="connection-origin"
                      aria-label="Connection origin"
                      className="min-w-0 flex-1"
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="dark grid-theme">
                      <SelectItem value="illustrative">Conceptual entry point</SelectItem>
                      {availableSources.map((f) => (
                        <SelectItem key={f.id} value={f.id}>
                          {f.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Button
                    variant="outline"
                    size="icon"
                    aria-label="Test connection"
                    title="Test connection"
                    onClick={() => runTest("connection")}
                  >
                    <FlaskConical />
                  </Button>
                </div>
                <p className="grid-note">
                  {flow.sourceFeature
                    ? "Origin follows the mapped asset’s coordinates."
                    : "Illustrative origin, not a verified provider location."}
                </p>
              </div>
              <div className="grid-panel-section">
                <h3 className="grid-section-title">Drawn connections</h3>
                {[
                  ["Mapped buildings", String(flow.mappedBuildings)],
                  ["Illustrated destinations", String(stats.destinations)],
                  ["Total path length", `${(stats.totalMeters / 1000).toFixed(2)} km`],
                  ["Average path", `${Math.round(stats.averageMeters)} m`],
                ].map(([label, value]) => (
                  <div className="analysis-metric" key={label}>
                    <span>{label}</span>
                    <strong>{value}</strong>
                  </div>
                ))}
                <p className="grid-note">
                  Paths illustrate connections, not verified wiring or measured energy.{" "}
                  {flow.paths.length === 0
                    ? "No suitable footprints here; try another neighborhood."
                    : flow.homes.length
                      ? "House architecture is representative."
                      : "Building use is unknown."}
                </p>
              </div>
              {testResult && (
                <GridSelectionChecks
                  results={testResult.checks}
                  stale={testResult.signature !== signature}
                  onTest={() => runTest("settings")}
                />
              )}
            </TabsContent>
            <TabsContent value="checks" className="mt-6">
              <h3 className="grid-section-title">Map & connection checks</h3>
              <p className="grid-note">
                Geometry and selected settings only. No electrical safety or power-flow
                calculations.
              </p>
              <GridSelectionChecks
                results={testResult?.checks || null}
                stale={Boolean(testResult && testResult.signature !== signature)}
                onTest={() => runTest("settings")}
              />
            </TabsContent>
            <TabsContent value="data" className="mt-6 space-y-5">
              <div>
                <h3 className="grid-section-title">
                  <MapPin size={16} />
                  Mapped neighborhood
                </h3>
                <p className="grid-note">
                  {dataset.center.lat.toFixed(4)}, {dataset.center.lon.toFixed(4)} ·{" "}
                  {((dataset.radius * 2) / 1000).toFixed(1)} km across
                </p>
                <p className="grid-note">
                  Public coverage may be incomplete. Heights are estimated where absent. No live
                  provider feed is connected.
                </p>
              </div>
              <div className="grid-panel-section">
                <h3 className="grid-section-title">Electrical assets ({powers.length})</h3>
                <div className="max-h-60 overflow-y-auto mt-3">
                  {powers.length ? (
                    powers.map((f) => (
                      <Button
                        key={f.id}
                        variant={selected?.id === f.id ? "secondary" : "ghost"}
                        className="w-full h-auto text-left justify-start whitespace-normal py-3"
                        onClick={() => {
                          setSelected(f);
                          const point = f.points[0];
                          if (point && view === "2D") {
                            const [x, y] = projectPoint(point, dataset.center);
                            setZoom(2);
                            setPan({ x: -x * 2, y: -y * 2 });
                          }
                        }}
                      >
                        <span className="min-w-0">
                          <span className="block text-xs break-words">{f.name}</span>
                          <span className="block text-xs text-muted-foreground mt-1">
                            {f.tags["power"]} ·{" "}
                            {f.tags["operator"] || f.tags["owner"] || "Operator unknown"}
                          </span>
                        </span>
                      </Button>
                    ))
                  ) : (
                    <p className="grid-note">No electrical assets tagged in this neighborhood.</p>
                  )}
                </div>
              </div>
              <div className="grid-panel-section">
                <h3 className="grid-section-title">Sources</h3>
                {dataset.sources.map((source) => (
                  <div key={source.name} className="mt-4">
                    <a
                      href={source.url}
                      target="_blank"
                      rel="noreferrer"
                      className="grid-source-link"
                    >
                      {source.name}
                      <ExternalLink size={12} />
                    </a>
                    <span className={`badge ml-2 ${source.status === "loaded" ? "good" : "warn"}`}>
                      {source.status}
                    </span>
                    <p className="grid-note">{source.detail}</p>
                    {source.name === "OpenStreetMap" && dataset.mapLoad && (
                      <>
                        <p className="grid-note">
                          Bounds: {dataset.mapLoad.bbox} · HTTP {dataset.mapLoad.status} ·{" "}
                          {Object.entries(dataset.mapLoad.elementsByType)
                            .map(([type, count]) => `${type} ${count.toLocaleString()}`)
                            .join(" · ")}
                        </p>
                        <p className="grid-note">
                          Parsed features by type:{" "}
                          {formatFeatureCounts(dataset.mapLoad.featuresBeforeClip)}
                          <br />
                          After clipping: {formatFeatureCounts(dataset.mapLoad.featuresAfterClip)}
                          <br />
                          Geometry points: {dataset.mapLoad.pointsBeforeSimplify.toLocaleString()} →{" "}
                          {dataset.mapLoad.pointsAfterSimplify.toLocaleString()} · request/read{" "}
                          {dataset.mapLoad.responseMs} ms
                        </p>
                      </>
                    )}
                  </div>
                ))}
                <p className="grid-note">Loaded {new Date(dataset.loadedAt).toLocaleString()}</p>
              </div>
            </TabsContent>
          </Tabs>
        </aside>
      </div>
      <div className="grid-map-legend">
        <span>
          <i className="legend-building" />
          Mapped buildings
        </span>
        <span>
          <i className="legend-flow" />
          Illustrative feeder
        </span>
        <span>
          <i className="legend-source" />
          Provider origin
        </span>
        <span className="text-muted-foreground">Not a live electrical simulation</span>
      </div>
    </div>
  );
}
