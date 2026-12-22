import { Check, Gauge, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useGridScenario } from "./use-grid-scenario";
export function ScenarioSelector() {
  const {
    scenarios,
    scenario: active,
    applied,
    setActiveScenarioId,
    resetScenario,
  } = useGridScenario();
  return (
    <div className="my-4" aria-label="Active scenario controls">
      <div className="flex items-center justify-between gap-2 mb-2">
        <span className="block text-xs">Active scenario</span>
        <Button
          type="button"
          variant="outline"
          size="sm"
          title="Reset active scenario"
          data-reset-scenario
          onClick={resetScenario}
        >
          <RotateCcw size={14} />
          <span>Reset</span>
        </Button>
      </div>
      <div className="space-y-1 max-h-64 overflow-y-auto" role="group" aria-label="Active scenario">
        <Button
          variant={!active ? "secondary" : "ghost"}
          aria-pressed={!active}
          className="w-full justify-start h-auto py-3 whitespace-normal text-left"
          onClick={resetScenario}
        >
          <RotateCcw size={14} />
          <span className="min-w-0 break-words">Baseline · no scenario</span>
        </Button>
        {scenarios.map((entry) => (
          <Button
            key={entry.id}
            variant={active?.id === entry.id ? "secondary" : "ghost"}
            aria-pressed={active?.id === entry.id}
            className="w-full justify-start h-auto py-3 whitespace-normal text-left"
            onClick={() => setActiveScenarioId(entry.id)}
          >
            {active?.id === entry.id ? <Check size={14} /> : <Gauge size={14} />}
            <span className="min-w-0 break-words">{entry.name}</span>
          </Button>
        ))}
      </div>
      <p className="text-[10px] text-muted-foreground leading-5 mt-2" data-scenario-selector-note>
        {active
          ? `${active.fields["type"] || "Other"} · ${active.fields["intensity"] || "50"}% · ${applied.note} ${applied.changed ? "Calculated network and flow panels update; the geographic map remains illustrative." : "Calculated network is unchanged; the geographic map remains illustrative."}`
          : scenarios.length
            ? "No scenario applied."
            : "Create a city scenario to apply it to the grid."}
      </p>
    </div>
  );
}
