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
  source: [number, number];
  sourceFeature: CityFeature | undefined;
  homes: CityFeature[];
  paths: { id: string; points: [number, number][] }[];
};
export function illustrativeFlow(data: CityDataset, sourceId: string, providerIndex = -1): IllustrativeFlow {
  const centerOf = (f: CityFeature): [number, number] => {
    const pts = f.points
      .slice(0, f.points.length > 1 ? f.points.length - 1 : 1)
      .map((p) => projectPoint(p, data.center));
    return [
      pts.reduce((s, p) => s + p[0], 0) / Math.max(pts.length, 1),
      pts.reduce((s, p) => s + p[1], 0) / Math.max(pts.length, 1),
    ];
  };
  const sourceFeature = sourceCandidates(data).find((f) => f.id === sourceId);
  const entryPoints: [number, number][] = [
    [-0.7, 0.7], [0.7, 0.7], [0.7, -0.7], [-0.7, -0.7],
    [-0.85, 0], [0.85, 0], [0, 0.85], [0, -0.85],
  ];
  const entry = entryPoints[Math.max(0, providerIndex) % entryPoints.length] || [-0.7, 0.7];
  const source: [number, number] = sourceFeature
    ? centerOf(sourceFeature)
    : [data.radius * entry[0], data.radius * entry[1]];
  const homes = data.features.filter(isHome).slice(0, 160);
  // Missing residential tags must not erase the illustration. Unknown-use
  // footprints remain buildings, never claimed to be verified homes.
  const destinations = homes.length ? homes : data.features.filter(
    (feature) => feature.kind === "building" &&
      ["yes", ""].includes(feature.tags["building"] || "") && feature.points.length > 0,
  ).slice(0, 160);
  return {
    source,
    sourceFeature,
    homes,
    paths: destinations.map((f) => {
      const end = centerOf(f);
      const bend: [number, number] = providerIndex >= 0 && providerIndex % 2 === 1
        ? [end[0], source[1]] : [source[0], end[1]];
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

export function providerSources(data: CityDataset, provider: string): CityFeature[] {
  const normalized = (name: string) => name.toLowerCase().replace(/[^a-z]/g, "").replace(/electric$/, "");
  return sourceCandidates(data).filter(
    (feature) =>
      normalized(feature.tags["operator"]?.trim() || feature.tags["owner"]?.trim() || "") === normalized(provider),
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
