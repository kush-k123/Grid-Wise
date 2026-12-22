import { Check, Gauge, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useWorkspace } from "./workspace-store";
import { useCity } from "./city-store";
import { cityScenarios } from "@/data/scenario-display";
export function ScenarioSelector() {
  const { state, activeScenarioId, setActiveScenarioId } = useWorkspace();
  const { dataset } = useCity();
  if (!dataset) return null;
  const scenarios = cityScenarios(state.entries, dataset.city.id);
  const active = scenarios.find((entry) => entry.id === activeScenarioId);
  return (
    <div className="my-4" aria-label="Diagram scenario controls">
      <span className="block text-xs mb-2">Active diagram scenario</span>
      <div
        className="space-y-1 max-h-64 overflow-y-auto"
        role="group"
        aria-label="Active diagram scenario"
      >
        <Button
          variant={!active ? "secondary" : "ghost"}
          aria-pressed={!active}
          className="w-full justify-start h-auto py-3 whitespace-normal text-left"
          onClick={() => setActiveScenarioId(null)}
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
      <p className="text-[10px] text-muted-foreground leading-5 mt-2">
        {active
          ? `${active.fields["type"] || "Other"} · ${active.fields["intensity"] || "50"}% visual intensity · city-diagram animation only; calculated results are in Assets and Power flow`
          : scenarios.length
            ? "No scenario applied."
            : "Create a city scenario to apply it to the diagram."}
      </p>
    </div>
  );
}
