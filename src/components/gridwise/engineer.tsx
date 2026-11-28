import { useState } from "react";
import { Link } from "@tanstack/react-router";
import {
  Activity,
  ArrowRight,
  Battery,
  Check,
  ChevronRight,
  CircleAlert,
  Download,
  FileText,
  Gauge,
  Network,
  Search,
  Sun,
  Zap,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { gridNodes, reportData } from "@/data/gridwise";
import { AppShell, Metric, PageHeading, PanelTitle } from "./shared";
import { NetworkView } from "./network";
import { LoadingChart, VoltageChart } from "./charts";
export function EngineeringWorkspace({
  type = "overview",
}: {
  type?: "overview" | "topology" | "power-flow" | "city";
}) {
  const [selected, setSelected] = useState("S02");
  const node = gridNodes.find((n) => n.id === selected);
  return (
    <AppShell
      mode="engineer"
      title={
        type === "overview"
          ? "Grid Overview"
          : type === "city"
            ? "City Visualization"
            : type === "topology"
              ? "Network Topology"
              : "Power Flow"
      }
    >
      <div className="flex justify-between gap-3 px-6 py-4 border-b border-border bg-card flex-wrap">
        <div className="flex items-center gap-5 text-[10px]">
          <span className="flex gap-2 items-center text-primary">
            <Network size={14} />
            Newhaven City Grid
          </span>
          <span className="text-muted-foreground">12 nodes</span>
          <span className="text-muted-foreground">14 connections</span>
          <span className="badge good">NOMINAL</span>
        </div>
        <Button size="sm" asChild>
          <Link to="/engineer/scenarios">
            <Gauge />
            Scenario testing <ArrowRight />
          </Link>
        </Button>
      </div>
      <div className="workspace">
        <NetworkView onSelect={setSelected} initial3D={type === "city"} />
        <aside className="analysis-panel">
          <div>
            <PanelTitle
              title="System overview"
              action={<Activity size={15} className="text-primary" />}
            />
            <span className="badge good mb-3">
              <span className="status-dot" />
              Grid operating normally
            </span>
            {[
              ["Total demand", "248.6 MW"],
              ["Generation", "263.2 MW"],
              ["Grid losses", "5.5%"],
              ["Network nodes", "12"],
              ["Substations", "4"],
              ["Active transformers", "18"],
            ].map(([label, value]) => (
              <div className="analysis-metric" key={label}>
                <span>{label}</span>
                <strong>{value}</strong>
              </div>
            ))}
            <div className="analysis-block">
              <PanelTitle title="Generation mix" />
              {[
                { name: "Conventional", value: "58%", icon: Zap },
                { name: "Solar generation", value: "28%", icon: Sun },
                { name: "Battery storage", value: "14%", icon: Battery },
              ].map((s) => (
                <div className="analysis-metric" key={s.name}>
                  <span className="flex items-center gap-2">
                    <s.icon size={13} />
                    {s.name}
                  </span>
                  <strong>{s.value}</strong>
                </div>
              ))}
            </div>
          </div>
          <div>
            <div className="analysis-block">
              <div className="eyebrow mb-3">Selected asset / {node?.id}</div>
              <h2>{node?.name}</h2>
              <span className={`badge ${node?.status === "Healthy" ? "good" : "warn"}`}>
                {node?.status}
              </span>
              {[
                ["Asset type", node?.type],
                ["Rated capacity", node?.capacity],
                ["Current loading", node?.load],
                ["Voltage level", "33 kV"],
              ].map(([label, value]) => (
                <div className="analysis-metric" key={label}>
                  <span>{label}</span>
                  <strong>{value}</strong>
                </div>
              ))}
            </div>
            <div className="analysis-block">
              <div className="flex items-center gap-2 text-warning text-xs mb-3">
                <CircleAlert size={15} />1 asset needs attention
              </div>
              <p className="text-[10px] text-muted-foreground leading-6">
                East Substation is operating at 91% of its illustrative rated capacity.
              </p>
              <Button
                variant="link"
                size="sm"
                className="px-0 mt-2"
                onClick={() => setSelected("S03")}
              >
                Inspect asset <ArrowRight />
              </Button>
            </div>
            <p className="text-[9px] text-muted-foreground leading-5 mt-5">
              Fictional network. Values are demonstration data, not live measurements.
            </p>
          </div>
        </aside>
      </div>
      {type === "power-flow" && (
        <div className="page-content">
          <div className="results-grid">
            <section className="panel">
              <PanelTitle title="Voltage profile" description="Sample bus voltage · per unit" />
              <VoltageChart />
            </section>
            <section className="panel">
              <PanelTitle title="Asset loading" description="Sample baseline and peak loading" />
              <LoadingChart />
            </section>
          </div>
        </div>
      )}
    </AppShell>
  );
}
export function AssetsPage() {
  const [filter, setFilter] = useState("All assets");
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<string | null>(null);
  const rows = gridNodes.filter(
    (n) =>
      (filter === "All assets" || n.type === filter) &&
      n.name.toLowerCase().includes(query.toLowerCase()),
  );
  return (
    <AppShell mode="engineer" title="Assets">
      <div className="page-content">
        <PageHeading
          title="Grid asset registry"
          description="Infrastructure across the Newhaven electrical network."
          action={
            <span className="badge good">
              <Check size={12} />
              Registry synchronized
            </span>
          }
        />
        <div className="metric-grid">
          <Metric
            label="Key network assets"
            value="12"
            foot="Fictional city asset registry"
            icon={Network}
          />
          <Metric label="Substations" value="4" foot="230 / 33 / 11 kV distribution" icon={Zap} />
          <Metric
            label="Generation facilities"
            value="2"
            foot="Conventional & renewable"
            icon={Sun}
          />
          <Metric
            label="Needs attention"
            value="2"
            foot="Illustrative elevated loading"
            icon={CircleAlert}
          />
        </div>
        <section className="panel">
          <PanelTitle
            title="Network infrastructure"
            action={
              <div className="flex gap-3 flex-wrap">
                <input
                  aria-label="Search assets"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search assets"
                  className="text-xs w-36"
                />
                <select
                  aria-label="Filter assets"
                  value={filter}
                  onChange={(e) => setFilter(e.target.value)}
                  className="text-xs"
                >
                  <option>All assets</option>
                  {[
                    "Substation",
                    "Generation",
                    "Solar",
                    "Battery",
                    "Residential",
                    "Commercial",
                    "Industrial",
                  ].map((t) => (
                    <option key={t}>{t}</option>
                  ))}
                </select>
              </div>
            }
          />
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th>ASSET</th>
                  <th>TYPE</th>
                  <th>CAPACITY</th>
                  <th>LOADING</th>
                  <th>STATUS</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {rows.map((n) => (
                  <tr key={n.id}>
                    <td>
                      {n.name}
                      <small className="block text-muted-foreground text-[9px] mt-1">
                        NH-{n.id}
                      </small>
                    </td>
                    <td>{n.type}</td>
                    <td>{n.capacity}</td>
                    <td className="font-mono">{n.load}</td>
                    <td>
                      <span className={`badge ${n.status === "Healthy" ? "good" : "warn"}`}>
                        {n.status}
                      </span>
                    </td>
                    <td>
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={`Inspect ${n.name}`}
                        onClick={() => setSelected(n.id)}
                      >
                        <ChevronRight />
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {rows.length === 0 && (
              <p className="text-center text-muted-foreground py-12">No matching assets.</p>
            )}
          </div>
        </section>
        <div className="mt-6 panel">
          <PanelTitle
            title="Distribution infrastructure"
            description="Supporting assets in the illustrative network"
          />
          <div className="grid grid-cols-3 gap-4 text-xs">
            <div>
              <strong>18 transformers</strong>
              <p className="text-muted-foreground mt-2">11 / 0.4 kV · 500–1,500 kVA</p>
            </div>
            <div>
              <strong>14 power lines</strong>
              <p className="text-muted-foreground mt-2">Transmission & distribution</p>
            </div>
            <div>
              <strong>1 battery facility</strong>
              <p className="text-muted-foreground mt-2">20 MWh · 84% state of charge</p>
            </div>
          </div>
        </div>
      </div>
      <Dialog
        open={selected !== null}
        onOpenChange={(open) => {
          if (!open) setSelected(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{gridNodes.find((n) => n.id === selected)?.name}</DialogTitle>
            <DialogDescription>Fictional grid asset · NH-{selected}</DialogDescription>
          </DialogHeader>
          {gridNodes
            .filter((n) => n.id === selected)
            .map((n) => (
              <div key={n.id}>
                {[
                  ["Type", n.type],
                  ["Capacity", n.capacity],
                  ["Loading", n.load],
                  ["Condition", n.status],
                ].map(([l, v]) => (
                  <div className="analysis-metric" key={l}>
                    <span>{l}</span>
                    <strong>{v}</strong>
                  </div>
                ))}
              </div>
            ))}
          <Button asChild>
            <Link to="/engineer">
              Open network view <ArrowRight />
            </Link>
          </Button>
        </DialogContent>
      </Dialog>
    </AppShell>
  );
}
export function ReportsPage() {
  const [selected, setSelected] = useState<(typeof reportData)[number] | null>(null);
  return (
    <AppShell mode="engineer" title="Reports">
      <div className="page-content">
        <PageHeading
          title="Engineering reports"
          description="A consolidated view of your network’s sample assessments."
        />
        <div className="metric-grid">
          <Metric
            label="Available reports"
            value="4"
            foot="November 2026 assessments"
            icon={FileText}
          />
          <Metric
            label="System health"
            value="Nominal"
            foot="1 corridor requires monitoring"
            icon={Activity}
          />
          <Metric
            label="Network utilization"
            value="74%"
            foot="Sample average across substations"
            icon={Gauge}
          />
          <Metric
            label="Renewable share"
            value="28%"
            foot="Fictional generation portfolio"
            icon={Sun}
          />
        </div>
        <section className="panel">
          <PanelTitle
            title="Recent assessments"
            description="All reports contain fictional demonstration data"
          />
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th>REPORT</th>
                  <th>ASSESSMENT TYPE</th>
                  <th>DATE</th>
                  <th>STATUS</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {reportData.map((r) => (
                  <tr key={r.name}>
                    <td>
                      <span className="flex gap-3 items-center">
                        <FileText size={17} className="text-primary" />
                        {r.name}
                      </span>
                    </td>
                    <td>{r.type}</td>
                    <td>{r.date}</td>
                    <td>
                      <span className={`badge ${r.status === "Ready" ? "good" : "warn"}`}>
                        {r.status}
                      </span>
                    </td>
                    <td>
                      <Button variant="ghost" size="sm" onClick={() => setSelected(r)}>
                        View <ArrowRight />
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
      <Dialog
        open={selected !== null}
        onOpenChange={(open) => {
          if (!open) setSelected(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{selected?.name}</DialogTitle>
            <DialogDescription>{selected?.date} · Demonstration report</DialogDescription>
          </DialogHeader>
          <p className="text-sm text-muted-foreground leading-7">
            Newhaven’s sample network is operating within its nominal range. East corridor loading
            warrants continued observation, with additional battery support available for peak
            demand periods.
          </p>
          {[
            ["Total demand", "248.6 MW"],
            ["Available generation", "263.2 MW"],
            ["System losses", "5.5%"],
          ].map(([l, v]) => (
            <div className="analysis-metric" key={l}>
              <span>{l}</span>
              <strong>{v}</strong>
            </div>
          ))}
          <Button
            onClick={() => {
              const text = `GridWise — SAMPLE REPORT\n${selected?.name}\n${selected?.date}\n\nFictional network: Newhaven City NH-01\nTotal demand: 248.6 MW\nAvailable generation: 263.2 MW\nGrid losses: 5.5%\n\nThis is predetermined demonstration data, not engineering analysis.`;
              const url = URL.createObjectURL(new Blob([text], { type: "text/plain" }));
              const a = document.createElement("a");
              a.href = url;
              a.download = "gridwise-demo-report.txt";
              a.click();
              URL.revokeObjectURL(url);
              toast.success("Sample report downloaded");
            }}
          >
            <Download />
            Download sample report
          </Button>
        </DialogContent>
      </Dialog>
    </AppShell>
  );
}
