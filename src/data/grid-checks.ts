import type { CityDataset } from "./city";
import { providerSources, type IllustrativeFlow } from "./power-network";

export type GridCheck = { name: string; status: "pass" | "warning" | "fail"; detail: string };
export type CheckScope = "provider" | "connection" | "settings";

export function flowStatistics(flow: IllustrativeFlow) {
  const lengths = flow.paths.map((path) =>
    path.points.reduce((total, point, i) => {
      const previous = path.points[i - 1];
      return total + (previous ? Math.hypot(point[0] - previous[0], point[1] - previous[1]) : 0);
    }, 0),
  );
  const total = lengths.reduce((sum, length) => sum + length, 0);
  return {
    destinations: flow.paths.length,
    totalMeters: total,
    averageMeters: lengths.length ? total / lengths.length : 0,
  };
}

export function checkGridSelection({
  data,
  flow,
  provider,
  sourceId,
  layers,
  scope,
}: {
  data: CityDataset;
  flow: IllustrativeFlow;
  provider: string;
  sourceId: string;
  layers: Record<string, boolean>;
  scope: CheckScope;
}): GridCheck[] {
  const checks: GridCheck[] = [];
  if (scope !== "connection") {
    checks.push({
      name: "Provider selection",
      status: provider.trim() ? "pass" : "fail",
      detail: provider.trim() || "Choose a provider or enter its name.",
    });
    checks.push({
      name: "Address coverage",
      status: "warning",
      detail: "City-level names do not confirm the utility serving an individual address.",
    });
  }
  if (scope !== "provider") {
    const matching = providerSources(data, provider).some((feature) => feature.id === sourceId);
    checks.push({
      name: "Connection origin",
      status:
        sourceId === "illustrative"
          ? "warning"
          : matching || (!provider && flow.sourceFeature)
            ? "pass"
            : "fail",
      detail:
        sourceId === "illustrative"
          ? "Conceptual entry point; no mapped provider substation selected."
          : matching
            ? "Mapped origin matches the selected operator tag."
            : "The origin is not verified for this provider.",
    });
    checks.push({
      name: "Mapped destinations",
      status: flow.paths.length ? "pass" : "fail",
      detail: `${flow.mappedBuildings} mapped building footprints; ${flow.paths.length} selected as illustrative destinations. Residential tags are preferred, then other buildings fill the bounded sample.`,
    });
    const finite =
      flow.source.every(Number.isFinite) &&
      flow.paths.every((path) => path.points.every((point) => point.every(Number.isFinite)));
    checks.push({
      name: "Display geometry",
      status: finite ? "pass" : "fail",
      detail: finite
        ? "All illustrated path coordinates are valid."
        : "Invalid coordinates prevent a reliable diagram.",
    });
  }
  if (scope === "settings") {
    checks.push({
      name: "Electricity layer",
      status: layers["power"] ? "pass" : "warning",
      detail: layers["power"]
        ? "Electricity paths are visible."
        : "Electricity paths are hidden by the layer setting.",
    });
    checks.push({
      name: "Building layer",
      status: layers["buildings"] ? "pass" : "warning",
      detail: layers["buildings"]
        ? "Mapped buildings are visible."
        : "Buildings are hidden by the layer setting.",
    });
    checks.push({
      name: "Public map coverage",
      status: data.sources.some(
        (source) => source.name === "OpenStreetMap" && source.status === "loaded",
      )
        ? "pass"
        : "warning",
      detail: "Public mapping may be incomplete; unknown building use remains unknown.",
    });
  }
  checks.push({
    name: "Electrical measurements",
    status: "warning",
    detail:
      "No live utility feed or electrical solver. These checks validate the illustration, not grid capacity or safety.",
  });
  return checks;
}
