import bboxClip from "@turf/bbox-clip";
import { lineString, polygon } from "@turf/helpers";
export type CityLocation = {
  id: number;
  name: string;
  country: string;
  region: string;
  latitude: number;
  longitude: number;
};
export type GeoPoint = { lat: number; lon: number };
export type CityFeature = {
  id: string;
  name: string;
  kind: "building" | "road" | "power" | "water" | "park";
  tags: Record<string, string>;
  points: GeoPoint[];
  height: number;
  heightEstimated: boolean;
};
export type CityWeather = {
  time: string;
  temperature: number;
  wind: number;
  precipitation: number;
  maxTemperature: number | null;
  maxWind: number | null;
  rainTotal: number | null;
};
export type CityDataset = {
  city: CityLocation;
  center: GeoPoint;
  radius: number;
  features: CityFeature[];
  weather: CityWeather | null;
  sources: { name: string; url: string; status: "loaded" | "unavailable"; detail: string }[];
  loadedAt: string;
  osmTimestamp: string;
  mapLoad?: {
    bbox: string;
    status: number;
    responseBytes: number;
    responseMs: number;
    elementsByType: Record<string, number>;
    featuresBeforeClip: Record<string, number>;
    featuresAfterClip: Record<string, number>;
    simplified: boolean;
    pointsBeforeSimplify: number;
    pointsAfterSimplify: number;
  };
};
export type OsmElement = {
  type: string;
  id: number;
  lat?: number;
  lon?: number;
  nodes?: number[];
  geometry?: GeoPoint[];
  tags?: Record<string, string>;
};
export function projectPoint(point: GeoPoint, center: GeoPoint): [number, number] {
  return [
    (point.lon - center.lon) * 111320 * Math.cos((center.lat * Math.PI) / 180),
    -(point.lat - center.lat) * 111320,
  ];
}
function parseHeightMeters(raw: string | undefined): number {
  const m = /^\s*([0-9]+(?:\.[0-9]+)?)\s*(m|meters?|metres?|ft|feet|')?\s*$/i.exec(raw ?? "");
  if (!m) return Number.NaN;
  const value = Number(m[1]);
  const unit = (m[2] ?? "m").toLowerCase();
  return unit === "ft" || unit === "feet" || unit === "'" ? value * 0.3048 : value;
}
export function buildingHeight(tags: Record<string, string>): {
  height: number;
  heightEstimated: boolean;
} {
  const tagged = parseHeightMeters(tags["height"]);
  if (Number.isFinite(tagged) && tagged > 0)
    return { height: Math.min(tagged, 400), heightEstimated: false };
  const levels = Number.parseFloat(tags["building:levels"] ?? "");
  return {
    height:
      Number.isFinite(levels) && levels > 0
        ? Math.min(levels * 3, 300)
        : ["house", "detached", "residential", "bungalow"].includes(tags["building"] ?? "")
          ? 6
          : 9,
    heightEstimated: true,
  };
}
export function parseOsm(elements: OsmElement[]): CityFeature[] {
  const nodes = new Map(
    elements
      .filter((e) => e.type === "node" && e.lat !== undefined && e.lon !== undefined)
      .map((e) => [e.id, { lat: e.lat ?? 0, lon: e.lon ?? 0 }]),
  );
  const features: CityFeature[] = [];
  for (const e of elements) {
    const tags = e.tags ?? {};
    const kind = tags["power"]
      ? "power"
      : tags["building"] && tags["building"] !== "no"
        ? "building"
        : tags["highway"]
          ? "road"
          : tags["natural"] === "water" || tags["waterway"]
            ? "water"
            : tags["leisure"] === "park" || tags["landuse"] === "grass"
              ? "park"
              : null;
    if (!kind) continue;
    const points =
      e.geometry ??
      (e.type === "node" && e.lat !== undefined && e.lon !== undefined
        ? [{ lat: e.lat, lon: e.lon }]
        : (e.nodes ?? []).flatMap((id) => {
            const node = nodes.get(id);
            return node ? [node] : [];
          }));
    if (points.length === 0 || (kind === "building" && points.length < 3)) continue;
    features.push({
      id: `${e.type}/${e.id}`,
      kind,
      name:
        tags["name"] ??
        tags["addr:housename"] ??
        (tags["addr:street"]
          ? `${tags["addr:housenumber"] ?? ""} ${tags["addr:street"]}`.trim()
          : kind === "power"
            ? `Mapped ${tags["power"]}`
            : kind === "building"
              ? `Building ${e.id}`
              : kind === "road"
                ? (tags["highway"] ?? "Road")
                : kind),
      tags,
      points,
      ...buildingHeight(tags),
    });
  }
  return features;
}
export const SCENARIO_THRESHOLDS = { heatC: 32, windKmh: 40, rainMm: 10 };
export function locationScenarios(
  data: CityDataset,
): { id: string; name: string; reason: string; type: string }[] {
  const list = [];
  const w = data.weather;
  if (w) {
    if (w.maxTemperature !== null && w.maxTemperature >= SCENARIO_THRESHOLDS.heatC)
      list.push({
        id: "cooling-demand",
        name: "Cooling demand",
        type: "Heat wave",
        reason: `Forecast high ${w.maxTemperature.toFixed(1)}°C. Explore how local cooling demand could affect mapped assets.`,
      });
    if (w.maxWind !== null && w.maxWind >= SCENARIO_THRESHOLDS.windKmh)
      list.push({
        id: "wind-exposure",
        name: "Wind exposure",
        type: "Transmission line outage",
        reason: `Forecast maximum wind ${w.maxWind.toFixed(1)} km/h. Review exposed overhead lines where mapped.`,
      });
    if (w.rainTotal !== null && w.rainTotal >= SCENARIO_THRESHOLDS.rainMm)
      list.push({
        id: "wet-weather-contingency",
        name: "Wet-weather contingency",
        type: "Other",
        reason: `Forecast rainfall ${w.rainTotal.toFixed(1)} mm over three days. Review asset exposure; this is not a flood forecast.`,
      });
  }
  if (
    data.features.some(
      (f) => f.tags["power"] === "generator" && f.tags["generator:source"] === "solar",
    )
  )
    list.push({
      id: "local-solar-integration",
      name: "Local solar integration",
      type: "Increased solar generation",
      reason: "Solar generation is mapped in this area. Explore a user-defined generation change.",
    });
  if (data.features.some((f) => f.tags["power"] === "substation"))
    list.push({
      id: "substation-area-line-contingency",
      name: "Substation-area line contingency",
      type: "Transmission line outage",
      reason:
        "A substation is publicly mapped in this area. Explore a user-defined transmission line outage; actual ratings and connectivity require utility data.",
    });
  return list;
}
export function clipFeatures(
  features: CityFeature[],
  center: GeoPoint,
  radius: number,
): CityFeature[] {
  const dy = radius / 111320;
  const dx = radius / (111320 * Math.cos((center.lat * Math.PI) / 180));
  const bounds: [number, number, number, number] = [
    center.lon - dx,
    center.lat - dy,
    center.lon + dx,
    center.lat + dy,
  ];
  return features.flatMap((f) => {
    if (f.points.length === 1) {
      const p = f.points[0];
      return p &&
        p.lon >= bounds[0] &&
        p.lon <= bounds[2] &&
        p.lat >= bounds[1] &&
        p.lat <= bounds[3]
        ? [f]
        : [];
    }
    const first = f.points[0],
      last = f.points.at(-1);
    const closed = first && last && first.lat === last.lat && first.lon === last.lon;
    if ((f.kind === "water" || f.kind === "park") && !closed) return [];
    try {
      const coordinates = f.points.map((p) => [p.lon, p.lat]);
      const area =
        f.kind === "building" ||
        f.kind === "park" ||
        f.kind === "water" ||
        (f.kind === "power" && closed);
      const geometry = area
        ? bboxClip(polygon([coordinates]), bounds).geometry
        : bboxClip(lineString(coordinates), bounds).geometry;
      let parts: number[][][] = [];
      if (geometry.type === "Polygon") parts = geometry.coordinates.slice(0, 1);
      else if (geometry.type === "MultiPolygon")
        parts = geometry.coordinates.map((coordinates) => coordinates[0] ?? []);
      else if (geometry.type === "MultiLineString") parts = geometry.coordinates;
      else if (geometry.type === "LineString") parts = [geometry.coordinates];
      return parts.flatMap((part) => {
        const points = part.map((p) => ({ lon: p[0] ?? 0, lat: p[1] ?? 0 }));
        return points.length > 1 ? [{ ...f, points }] : [];
      });
    } catch {
      return [];
    }
  });
}
