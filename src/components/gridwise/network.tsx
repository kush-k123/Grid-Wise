import { lazy, Suspense, useState } from "react";
import { ClientOnly } from "@tanstack/react-router";
import { Box, Layers, Maximize, Minus, Move, Plus, RotateCcw, Zap } from "lucide-react";
import { Button } from "@/components/ui/button";
import { gridEdges, gridNodes } from "@/data/gridwise";
const CityScene = lazy(() => import("./city-scene"));
export function NetworkView({
  onSelect,
  initial3D = false,
  stress = false,
}: {
  onSelect: (id: string) => void;
  initial3D?: boolean;
  stress?: boolean;
}) {
  const [zoom, setZoom] = useState(1);
  const [view, setView] = useState(initial3D ? "3D" : "2D");
  const [layer, setLayer] = useState("Power flow");
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [panning, setPanning] = useState(false);
  const [labels, setLabels] = useState(true);
  return (
    <section className="network-work network-grid">
      <div className="workspace-head">
        <div>
          <div className="eyebrow mb-3">NH-01 / Live network view</div>
          <h1>{initial3D ? "Newhaven city digital twin" : "Newhaven electrical network"}</h1>
          <p>Fictional network · 12 key assets · 4 districts</p>
        </div>
        <div className="flex gap-2">
          <select
            aria-label="Grid layer"
            className="text-[10px] max-w-36"
            value={layer}
            onChange={(e) => setLayer(e.target.value)}
          >
            <option>Power flow</option>
            <option>Voltage display</option>
            <option>Load display</option>
            <option>Infrastructure</option>
          </select>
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
          fallback={
            <div className="flex items-center justify-center h-[650px] text-muted-foreground">
              Preparing city view…
            </div>
          }
        >
          <Suspense
            fallback={
              <div className="flex items-center justify-center h-[650px] text-muted-foreground">
                Preparing city view…
              </div>
            }
          >
            <CityScene onSelect={onSelect} showFlow={layer !== "Infrastructure"} />
          </Suspense>
        </ClientOnly>
      ) : (
        <svg
          className="network-svg"
          viewBox="0 0 1050 760"
          onPointerDown={(e) => {
            if (!panning) return;
            e.currentTarget.setPointerCapture(e.pointerId);
          }}
          onPointerMove={(e) => {
            if (panning && e.buttons === 1)
              setPan((p) => ({ x: p.x + e.movementX, y: p.y + e.movementY }));
          }}
        >
          <defs>
            <filter id="network-glow">
              <feGaussianBlur stdDeviation="3" />
            </filter>
          </defs>
          <g
            transform={`translate(${525 - 525 * zoom + pan.x} ${380 - 380 * zoom + pan.y}) scale(${zoom})`}
          >
            {Array.from({ length: 72 }, (_, i) => {
              const x = 85 + (i % 12) * 77;
              const y = 125 + Math.floor(i / 12) * 92;
              return (
                <g key={i} opacity=".8">
                  <rect
                    className="city-block"
                    x={x}
                    y={y}
                    width={30 + (i % 3) * 10}
                    height={25 + (i % 4) * 8}
                    rx="2"
                  />
                  <path
                    stroke="var(--border)"
                    fill="none"
                    d={`M${x + 6} ${y + 5}h${18 + (i % 3) * 10}v${15 + (i % 4) * 8}`}
                  />
                </g>
              );
            })}
            <text x="90" y="85" className="node-sub">
              NORTH RIVER
            </text>
            <text x="680" y="180" className="node-sub">
              CENTRAL BUSINESS DISTRICT
            </text>
            <text x="860" y="580" className="node-sub">
              EAST CORRIDOR
            </text>
            <text x="70" y="600" className="node-sub">
              GREENFIELD
            </text>
            {gridEdges.map(([a, b], i) => {
              const from = a === undefined ? undefined : gridNodes[a];
              const to = b === undefined ? undefined : gridNodes[b];
              if (!from || !to) return null;
              const d = `M${from.x} ${from.y}L${to.x} ${to.y}`;
              return (
                <g key={i}>
                  <path
                    d={d}
                    stroke="var(--primary)"
                    strokeWidth="6"
                    opacity=".12"
                    fill="none"
                    filter="url(#network-glow)"
                  />
                  <path
                    d={d}
                    className={`network-line ${stress && i % 3 === 0 ? "warning" : ""}`}
                  />
                  {layer === "Power flow" && (
                    <path
                      d={d}
                      className={`network-line flow ${stress && i % 3 === 0 ? "warning" : ""}`}
                    />
                  )}
                </g>
              );
            })}
            {gridNodes.map((n) => (
              <g
                key={n.id}
                className="grid-node"
                role="button"
                tabIndex={0}
                aria-label={`Inspect ${n.name}`}
                onClick={() => onSelect(n.id)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") onSelect(n.id);
                }}
                transform={`translate(${n.x} ${n.y})`}
              >
                <circle r={n.type === "Substation" ? 22 : 15} fill="var(--primary)" opacity=".06" />
                <circle className="node-ring" r={n.type === "Substation" ? 12 : 8} />
                <circle className="node-center" r={n.type === "Substation" ? 5 : 3} />
                {n.status === "Attention" && <circle cx="9" cy="-9" r="3" fill="var(--warning)" />}
                {labels && (
                  <>
                    <text className="node-label" textAnchor="middle" y="30">
                      {n.name}
                    </text>
                    <text className="node-sub" textAnchor="middle" y="44">
                      {layer === "Voltage display"
                        ? n.type === "Generation"
                          ? "230 kV"
                          : "33 kV"
                        : layer === "Load display"
                          ? n.load
                          : n.id + " · " + n.type.toUpperCase()}
                    </text>
                  </>
                )}
              </g>
            ))}
          </g>
        </svg>
      )}
      <div className="network-controls">
        {view === "2D" && (
          <>
            <Button
              variant="secondary"
              size="icon"
              title="Zoom in"
              aria-label="Zoom in"
              onClick={() => setZoom((z) => Math.min(2, z + 0.15))}
            >
              <Plus />
            </Button>
            <Button
              variant="secondary"
              size="icon"
              title="Zoom out"
              aria-label="Zoom out"
              onClick={() => setZoom((z) => Math.max(0.6, z - 0.15))}
            >
              <Minus />
            </Button>
            <Button
              variant={panning ? "default" : "secondary"}
              size="icon"
              title="Pan network"
              aria-label="Pan network"
              onClick={() => setPanning((p) => !p)}
            >
              <Move />
            </Button>
            <Button
              variant="secondary"
              size="icon"
              title="Reset view"
              aria-label="Reset view"
              onClick={() => {
                setZoom(1);
                setPan({ x: 0, y: 0 });
              }}
            >
              <RotateCcw />
            </Button>
            <Button
              variant={labels ? "secondary" : "ghost"}
              size="icon"
              title="Toggle labels"
              aria-label="Toggle labels"
              onClick={() => setLabels((v) => !v)}
            >
              <Layers />
            </Button>
          </>
        )}
        <span className="badge bg-card">
          {view === "2D" ? `${Math.round(zoom * 100)}%` : "CITY / 3D"}
        </span>
      </div>
      <div className="network-legend">
        <span className="text-primary">● GENERATION</span>
        <span>◉ SUBSTATION</span>
        <span>○ DISTRIBUTION</span>
      </div>
    </section>
  );
}
