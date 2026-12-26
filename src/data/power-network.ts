import { projectPoint, type CityDataset, type CityFeature } from "./city";

export function isHome(f: CityFeature): boolean {
  return (
    f.kind === "building" &&
    [
      "house",
      "detached",
      "residential",
      "bungalow",
      "terrace",
      "apartments",
      "semidetached_house",
    ].includes(f.tags["building"] || "")
  );
}
export function sourceCandidates(data: CityDataset): CityFeature[] {
  return data.features.filter(
    (f) =>
      f.kind === "power" && ["substation", "plant", "generator"].includes(f.tags["power"] || ""),
  );
}
export type IllustrativeFlow = {
  animationSpeed?: number;
  scenarioOverlay?:
    | {
        kind: "demand" | "outage" | "solar" | "storage" | "overload";
        color: string;
        paths: { id: string; points: [number, number][] }[];
      }
    | undefined;
  source: [number, number];
  sourceFeature: CityFeature | undefined;
  homes: CityFeature[];
  mappedBuildings: number;
  paths: { id: string; points: [number, number][] }[];
};
export function illustrativeFlow(
  data: CityDataset,
  sourceId: string,
  providerIndex = -1,
): IllustrativeFlow {
  const centerOf = (f: CityFeature): [number, number] => {
    const first = f.points[0];
    const last = f.points.at(-1);
    const closed =
      f.points.length > 2 && !!first && !!last && first.lat === last.lat && first.lon === last.lon;
    const pts = (closed ? f.points.slice(0, -1) : f.points).map((p) =>
      projectPoint(p, data.center),
    );
    return [
      pts.reduce((s, p) => s + p[0], 0) / Math.max(pts.length, 1),
      pts.reduce((s, p) => s + p[1], 0) / Math.max(pts.length, 1),
    ];
  };
  const sourceFeature = sourceCandidates(data).find((f) => f.id === sourceId);
  const entryPoints: [number, number][] = [
    [-0.7, 0.7],
    [0.7, 0.7],
    [0.7, -0.7],
    [-0.7, -0.7],
    [-0.85, 0],
    [0.85, 0],
    [0, 0.85],
    [0, -0.85],
  ];
  const entry = entryPoints[Math.max(0, providerIndex) % entryPoints.length] || [-0.7, 0.7];
  const source: [number, number] = sourceFeature
    ? centerOf(sourceFeature)
    : [data.radius * entry[0], data.radius * entry[1]];
  const MAX_DESTINATIONS = 160;
  const uniqueByOsmId = (list: CityFeature[]) => {
    const unique = new Map<string, CityFeature>();
    for (const feature of list) {
      const stableId = feature.id.replace(/#\d+$/, "");
      const existing = unique.get(stableId);
      if (existing) {
        existing.points = [...existing.points, ...feature.points];
      } else unique.set(stableId, { ...feature, id: stableId });
    }
    return [...unique.values()];
  };
  const nearestToSource = (list: CityFeature[]) =>
    uniqueByOsmId(list)
      .map((feature) => {
        const c = centerOf(feature);
        return { feature, distance: Math.hypot(c[0] - source[0], c[1] - source[1]) };
      })
      .sort((a, b) => a.distance - b.distance)
      .slice(0, MAX_DESTINATIONS)
      .map((item) => item.feature);
  const allBuildings = uniqueByOsmId(
    data.features.filter((feature) => feature.kind === "building"),
  );
  const homes = nearestToSource(allBuildings.filter(isHome));
  // Missing residential tags must not erase the illustration. Unknown-use
  // footprints remain buildings, never claimed to be verified homes.
  const selectedHomes = homes.slice(0, MAX_DESTINATIONS);
  const homeIds = new Set(selectedHomes.map((feature) => feature.id));
  const otherBuildings = nearestToSource(
    allBuildings.filter((feature) => !homeIds.has(feature.id)),
  );
  const destinations = [
    ...selectedHomes,
    ...otherBuildings.slice(0, MAX_DESTINATIONS - selectedHomes.length),
  ];
  return {
    source,
    sourceFeature,
    homes,
    mappedBuildings: allBuildings.length,
    paths: destinations.map((f) => {
      const end = centerOf(f);
      const bend: [number, number] =
        providerIndex >= 0 && providerIndex % 2 === 1 ? [end[0], source[1]] : [source[0], end[1]];
      return { id: f.id, points: [source, bend, end] };
    }),
  };
}

export function mappedOperators(features: CityFeature[]): string[] {
  return [
    ...new Set(
      features
        .filter((f) => f.kind === "power")
        .flatMap((f) => {
          const operator = f.tags["operator"]?.trim() || f.tags["owner"]?.trim();
          return operator ? [operator] : [];
        }),
    ),
  ].sort();
}

export function providerSource(data: CityDataset, provider: string): string {
  return providerSources(data, provider)[0]?.id || "illustrative";
}

const normalizeOperator = (name: string) =>
  name
    .toLowerCase()
    .replace(/[^a-z]/g, "")
    .replace(/electric$/, "");

export function operatorMatches(tag: string, provider: string): boolean {
  const a = normalizeOperator(tag);
  const b = normalizeOperator(provider);
  if (a.length < 3 || b.length < 3) return false;
  return a === b || a.startsWith(b) || b.startsWith(a);
}

export function providerSources(data: CityDataset, provider: string): CityFeature[] {
  return sourceCandidates(data).filter((feature) =>
    operatorMatches(
      feature.tags["operator"]?.trim() || feature.tags["owner"]?.trim() || "",
      provider,
    ),
  );
}

export function powerDetails(feature: CityFeature): [string, string][] {
  const tags = feature.tags;
  return [
    ["Operator", tags["operator"] || tags["owner"] || "Not mapped"],
    ["Infrastructure", tags["power"] || "Not mapped"],
    ["Voltage", tags["voltage"] ? `${tags["voltage"]} V (mapped)` : "Not mapped"],
    ["Circuits", tags["circuits"] || "Not mapped"],
    ["Energy source", tags["generator:source"] || tags["plant:source"] || "Not mapped"],
    ["Live electricity flow", "Not connected"],
  ];
}
