import type { WorkspaceEntry } from "./workspace";
import type { IllustrativeFlow } from "./power-network";
// Screen coordinates: x grows east, y grows SOUTH (see projectPoint in city.ts).
const DIRECTIONS: [string, number, number][] = [
  ["east", 1, 0],
  ["west", -1, 0],
  ["south", 0, 1],
  ["north", 0, -1],
];

export const SCENARIO_COLORS = {
  demand: "#38bdf8",
  outage: "#fb7185",
  solar: "#2dd4bf",
  storage: "#60a5fa",
  overload: "#fb923c",
} as const;

export function scopeAngle(scope: string | undefined): number {
  const text = (scope ?? "").toLowerCase();
  let x = 0;
  let y = 0;
  for (const [word, dx, dy] of DIRECTIONS) {
    if (text.includes(word)) {
      x += dx;
      y += dy;
    }
  }
  return x === 0 && y === 0 ? 0 : Math.atan2(y, x);
}

export function affectedIndices(
  flow: IllustrativeFlow,
  count: number,
  scope: string | undefined,
): Set<number> {
  const anchor = scopeAngle(scope);
  return new Set(
    flow.paths
      .map((path, index) => {
        const end = path.points.at(-1) ?? flow.source;
        let diff = Math.abs(Math.atan2(end[1] - flow.source[1], end[0] - flow.source[0]) - anchor);
        if (diff > Math.PI) diff = 2 * Math.PI - diff;
        return { index, diff };
      })
      .sort((a, b) => a.diff - b.diff || a.index - b.index)
      .slice(0, count)
      .map((item) => item.index),
  );
}

export function scenarioDisplay(flow: IllustrativeFlow, scenario: WorkspaceEntry | undefined) {
  const raw = Number(scenario?.fields["intensity"] || "50");
  const intensity = Number.isFinite(raw) ? Math.min(100, Math.max(0, raw)) : 50;
  const fraction = intensity / 100;
  const type = scenario?.fields["type"];
  const scope = scenario?.fields["scope"];
  const duration = Number(scenario?.fields["duration"]);
  const areaText = scope?.trim() ? ` Area: ${scope.trim()}.` : "";
  const durationText =
    Number.isFinite(duration) && duration > 0
      ? ` Duration ${duration} h is a label only; no timeline is simulated.`
      : "";
  let paths = flow.paths;
  let speed = 1;
  let description = "Illustrative map styling only (baseline); not calculated power flow.";
  if (
    scenario &&
    ["Generator outage", "Transmission line outage", "Battery outage"].includes(type || "")
  ) {
    const removed = Math.round(paths.length * fraction);
    const hit = affectedIndices(flow, removed, scope);
    paths = paths.filter((_, i) => !hit.has(i));
    description = `${removed} illustrative map paths hidden around the provider connection; this is map styling only, not a predicted outage or calculated line outage.${areaText}${durationText}`;
  } else if (scenario && type === "Transformer overload") {
    description =
      "Orange traces illustrate the selected area only. Transformer overload has no calculated electrical model yet.";
  } else if (
    scenario &&
    ["Heat wave", "Demand surge", "Increased EV adoption"].includes(type || "")
  ) {
    speed = 1 + fraction * 2;
    description =
      "Faster illustrative map markers are styling only; they do not show calculated demand or power flow.";
  } else if (scenario && type === "Increased solar generation") {
    const hit = affectedIndices(flow, Math.round(paths.length * fraction), scope);
    paths = paths.map((path, i) =>
      hit.has(i) ? { ...path, points: [...path.points].reverse() } : path,
    );
    description = `Selected map paths reverse as illustration only; solar installations are not verified and this is not calculated power flow.${areaText}${durationText}`;
  } else if (scenario && type === "Battery deployment") {
    const hit = affectedIndices(flow, Math.round(paths.length * fraction), scope);
    paths = paths.map((path, i) => {
      const end = path.points.at(-1);
      if (!end || !hit.has(i)) return path;
      const start: [number, number] = [end[0] - 25, end[1] - 25];
      return { ...path, points: [start, [start[0], end[1]] as [number, number], end] };
    });
    description = `Short local map paths are illustrative styling only; storage locations are conceptual and this is not calculated power flow.${areaText}${durationText}`;
  } else if (scenario)
    description =
      "This scenario has no defined illustrative map styling; inspect Power Flow for calculated electrical effects.";
  const kind: keyof typeof SCENARIO_COLORS | null =
    !scenario || intensity === 0
      ? null
      : ["Generator outage", "Transmission line outage", "Battery outage"].includes(type || "")
        ? "outage"
        : type === "Transformer overload"
          ? "overload"
          : ["Heat wave", "Demand surge", "Increased EV adoption"].includes(type || "")
            ? "demand"
            : type === "Increased solar generation"
              ? "solar"
              : type === "Battery deployment"
                ? "storage"
                : null;
  const count =
    kind === "demand"
      ? Math.ceil(flow.paths.length * fraction)
      : Math.round(flow.paths.length * fraction);
  const affected = kind ? affectedIndices(flow, count, scope) : new Set<number>();
  const displayedById = new Map(paths.map((path) => [path.id, path]));
  const scenarioOverlay: IllustrativeFlow["scenarioOverlay"] = kind
    ? {
        kind,
        color: SCENARIO_COLORS[kind],
        // Keep outage traces visible even when the underlying illustrative paths are hidden.
        paths: flow.paths.flatMap((path, index) =>
          affected.has(index) ? [displayedById.get(path.id) ?? path] : [],
        ),
      }
    : undefined;
  return {
    flow: { ...flow, paths, animationSpeed: speed, scenarioOverlay },
    intensity,
    description,
    disabled: flow.paths.length - paths.length,
  };
}
export function cityScenarios(entries: WorkspaceEntry[], cityId: number) {
  return entries.filter(
    (entry) =>
      entry.kind === "scenario" &&
      (entry.fields["global"] === "true" || entry.fields["cityId"] === String(cityId)),
  );
}
export function selectedCityScenario(
  entries: WorkspaceEntry[],
  cityId: number,
  selectedId: string | null,
) {
  return cityScenarios(entries, cityId).find((entry) => entry.id === selectedId);
}
