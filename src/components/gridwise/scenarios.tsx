import { useState } from "react";
import {
  Activity,
  ArrowRight,
  Check,
  CircleAlert,
  Clock,
  Gauge,
  LoaderCircle,
  Play,
  RotateCcw,
  ThermometerSun,
  Zap,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { scenarios } from "@/data/gridwise";
import { AppShell, Metric, PageHeading, PanelTitle } from "./shared";
import { LoadingChart, VoltageChart } from "./charts";
import { NetworkView } from "./network";
export function ScenarioPage() {
  const [selected, setSelected] = useState("heat");
  const [intensity, setIntensity] = useState(35);
  const [duration, setDuration] = useState("24");
  const [scope, setScope] = useState("Entire city");
  const [state, setState] = useState<"idle" | "running" | "done">("idle");
  const scenario = scenarios.find((s) => s.id === selected);
  const [asset, setAsset] = useState<string | null>(null);
  function run() {
    setState("running");
    window.setTimeout(() => {
      setState("done");
      toast.success("Demonstration results ready — no calculations performed");
    }, 1500);
  }
  return (
    <AppShell mode="engineer" title="Scenario Testing">
      <div className="page-content">
        <PageHeading
          title="Explore the what-ifs."
          description="Configure a scenario and inspect a predetermined network response."
          action={<span className="badge">FRONTEND DEMONSTRATION</span>}
        />
        <div className="scenario-layout">
          <div>
            <PanelTitle
              title="Select a scenario"
              description="Eight perspectives on network resilience"
            />
            <div className="scenario-grid">
              {scenarios.map((s) => (
                <Button
                  key={s.id}
                  variant="ghost"
                  className={`scenario-option ${selected === s.id ? "selected" : ""}`}
                  onClick={() => {
                    setSelected(s.id);
                    setState("idle");
                  }}
                >
                  <s.icon
                    size={21}
                    className={selected === s.id ? "text-primary" : "text-muted-foreground"}
                  />
                  <div>
                    <h3>{s.name}</h3>
                    <p>{s.description}</p>
                  </div>
                  {selected === s.id && <Check size={14} className="text-primary ml-auto" />}
                </Button>
              ))}
            </div>
          </div>
          <section className="panel scenario-config">
            <PanelTitle
              title="Scenario configuration"
              description="Adjust the demonstration settings"
            />
            <div className="flex items-center gap-3 text-primary text-sm mb-7">
              <ThermometerSun size={22} />
              {scenario?.name}
            </div>
            <div className="config-field">
              <label htmlFor="intensity">
                Intensity <span className="text-primary font-mono">+{intensity}%</span>
              </label>
              <input
                id="intensity"
                type="range"
                min="5"
                max="80"
                value={intensity}
                onChange={(e) => setIntensity(Number(e.target.value))}
              />
              <div className="flex justify-between text-[9px] text-muted-foreground mt-2">
                <span>Low impact</span>
                <span>High impact</span>
              </div>
            </div>
            <div className="config-field">
              <label htmlFor="scope">Affected area</label>
              <select id="scope" value={scope} onChange={(e) => setScope(e.target.value)}>
                <option>Entire city</option>
                <option>East corridor</option>
                <option>Residential districts</option>
                <option>Central business district</option>
              </select>
            </div>
            <div className="config-field">
              <label htmlFor="duration">Duration (hours)</label>
              <input
                id="duration"
                type="number"
                min="1"
                max="168"
                value={duration}
                onChange={(e) => setDuration(e.target.value)}
              />
            </div>
            <div className="config-field">
              <label htmlFor="baseline">Baseline model</label>
              <select id="baseline">
                <option>November weekday · NH-01</option>
                <option>November weekend · NH-01</option>
              </select>
            </div>
            <Button className="w-full" disabled={state === "running"} onClick={run}>
              {state === "running" ? <LoaderCircle className="animate-spin" /> : <Play />}
              {state === "running" ? "Preparing demo…" : "Run Simulation"}
            </Button>
            <p className="text-[9px] text-muted-foreground leading-5 mt-4">
              This displays fixed sample results. Settings do not run an electrical simulation or
              change the sample metrics.
            </p>
          </section>
        </div>
        {state === "done" && (
          <section className="mt-10" aria-label="Simulation results">
            <PanelTitle
              title="Scenario results"
              description={`${scenario?.name} · ${scope} · ${duration} hours · +${intensity}% configured intensity`}
              action={
                <span className="badge good">
                  <Check size={12} />
                  MOCK RESULTS READY
                </span>
              }
            />
            <div className="metric-grid">
              <Metric
                label="Demand comparison"
                value="287.4"
                unit="MW"
                foot="Baseline 248.6 MW · +15.6%"
                icon={Zap}
              />
              <Metric
                label="Peak asset loading"
                value="96%"
                foot="East corridor · Baseline 71%"
                icon={Gauge}
              />
              <Metric
                label="Minimum voltage"
                value="0.95"
                unit="p.u."
                foot="Baseline 0.98 p.u."
                icon={Activity}
              />
              <Metric
                label="Loss comparison"
                value="7.2%"
                foot="Baseline 5.5% · +1.7 points"
                icon={CircleAlert}
              />
            </div>
            <div className="results-grid">
              <section className="panel">
                <PanelTitle
                  title="Voltage profile"
                  description="Baseline vs. scenario · per-unit bus voltage"
                />
                <VoltageChart />
                <div className="chart-legend">
                  <span>— Baseline</span>
                  <span className="text-primary">— Scenario</span>
                </div>
              </section>
              <section className="panel">
                <PanelTitle
                  title="Grid loading"
                  description="Substation capacity utilization · percent"
                />
                <LoadingChart />
                <div className="chart-legend">
                  <span>■ Baseline</span>
                  <span className="text-primary">■ Scenario</span>
                </div>
              </section>
            </div>
            <div className="mt-6">
              <PanelTitle
                title="Network stress heatmap"
                description={
                  asset
                    ? `Inspecting sample asset ${asset}`
                    : "Highlighted sample corridors show elevated loading"
                }
              />
              <NetworkView onSelect={setAsset} stress />
            </div>
            <div className="panel mt-6">
              <PanelTitle
                title="Scenario summary"
                action={<span className="badge warn">MONITORING ADVISED</span>}
              />
              <p className="text-xs text-muted-foreground leading-7">
                The sample response shows increased demand concentrated in the East corridor. Three
                substations remain within nominal limits, while East Substation approaches its
                illustrative capacity. Battery support and demand flexibility are potential areas
                for further study.
              </p>
              <p className="text-[10px] text-muted-foreground leading-6 mt-3">
                All eight scenarios share these predetermined demonstration results. This is not an
                engineering assessment.
              </p>
            </div>
          </section>
        )}
      </div>
    </AppShell>
  );
}
