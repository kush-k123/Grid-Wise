import type { WorkspaceEntry } from "./workspace";
import type { IllustrativeFlow } from "./power-network";
export function scenarioDisplay(flow: IllustrativeFlow, scenario: WorkspaceEntry | undefined) {
  const raw = Number(scenario?.fields["intensity"] || "50");
  const intensity = Number.isFinite(raw) ? Math.min(100, Math.max(0, raw)) : 50;
  const fraction = intensity / 100;
  const type = scenario?.fields["type"];
  let paths = flow.paths;
  let speed = 1;
  let description = "Baseline illustration";
  if (scenario && ["Generator outage", "Transmission line outage", "Transformer overload"].includes(type || "")) {
    const removed = Math.round(paths.length * fraction);
    paths = paths.slice(removed);
    description = `${removed} illustrative connections disabled; not a predicted outage.`;
  } else if (scenario && ["Heat wave", "Demand surge", "Increased EV adoption"].includes(type || "")) {
    speed = 1 + fraction * 2;
    description = "Faster moving markers illustrate increased demand, not measured load.";
  } else if (scenario && type === "Increased solar generation") {
    paths = paths.map((path, i) => i < Math.round(paths.length * fraction) ? { ...path, points: [...path.points].reverse() } : path);
    description = "Selected paths run from buildings toward the provider; solar installations are not verified.";
  } else if (scenario && type === "Battery deployment") {
    paths = paths.map((path, i) => {
      const end = path.points.at(-1);
      if (!end || i >= Math.round(paths.length * fraction)) return path;
      const start: [number, number] = [end[0] - 25, end[1] - 25];
      return { ...path, points: [start, [start[0], end[1]] as [number, number], end] };
    });
    description = "Short local paths illustrate battery support; storage locations are conceptual.";
  } else if (scenario) description = "This scenario has no defined visual effect. Choose a supported scenario type.";
  return { flow: { ...flow, paths, animationSpeed: speed }, intensity, description, disabled: flow.paths.length - paths.length };
}
export function cityScenarios(entries: WorkspaceEntry[], cityId: number) {
  return entries.filter((entry) => entry.kind === "scenario" && entry.fields["cityId"] === String(cityId));
}
export function selectedCityScenario(entries: WorkspaceEntry[], cityId: number, selectedId: string | null) {
  return cityScenarios(entries, cityId).find((entry) => entry.id === selectedId);
}