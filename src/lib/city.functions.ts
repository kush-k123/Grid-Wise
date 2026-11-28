import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import {
  parseOsm,
  clipFeatures,
  type CityDataset,
  type CityLocation,
  type CityWeather,
  type OsmElement,
} from "@/data/city";
const identification =
  "GridWise/1.0 (public city infrastructure viewer; https://id-preview--dd04b786-5328-4bdf-937f-6f8d56f5ee0a.lovable.app)";
async function getJson(url: string, timeout = 20000): Promise<unknown> {
  const r = await fetch(url, {
    headers: { "User-Agent": identification, Accept: "application/json" },
    signal: AbortSignal.timeout(timeout),
  });
  if (!r.ok) throw new Error(`Public data source returned ${r.status}`);
  return r.json();
}
export const searchCities = createServerFn({ method: "GET" })
  .inputValidator((input: unknown) =>
    z.object({ query: z.string().trim().min(2).max(100) }).parse(input),
  )
  .handler(async ({ data }): Promise<CityLocation[]> => {
    const response = await getJson(
      `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(data.query)}&count=8&language=en&format=json`,
    );
    const parsed = z
      .object({
        results: z
          .array(
            z.object({
              id: z.number(),
              name: z.string(),
              latitude: z.number(),
              longitude: z.number(),
              country: z.string().optional(),
              admin1: z.string().optional(),
            }),
          )
          .optional(),
      })
      .parse(response);
    return (parsed.results ?? []).map((c) => ({
      id: c.id,
      name: c.name,
      country: c.country ?? "",
      region: c.admin1 ?? "",
      latitude: c.latitude,
      longitude: c.longitude,
    }));
  });
const citySchema = z.object({
  id: z.number(),
  name: z.string().max(200),
  country: z.string().max(200),
  region: z.string().max(200),
  latitude: z.number().min(-85).max(85),
  longitude: z.number().min(-180).max(180),
});
export const loadCity = createServerFn({ method: "GET" })
  .inputValidator((input: unknown) =>
    z
      .object({
        city: citySchema,
        latitude: z.number().min(-85).max(85),
        longitude: z.number().min(-180).max(180),
        radius: z.number().min(250).max(800),
      })
      .parse(input),
  )
  .handler(async ({ data }): Promise<CityDataset> => {
    const latDelta = data.radius / 111320;
    const lonDelta = data.radius / (111320 * Math.cos((data.latitude * Math.PI) / 180));
    const bbox = [
      data.longitude - lonDelta,
      data.latitude - latDelta,
      data.longitude + lonDelta,
      data.latitude + latDelta,
    ]
      .map((v) => v.toFixed(6))
      .join(",");
    const mapUrl = `https://api.openstreetmap.org/api/0.6/map.json?bbox=${bbox}`;
    const weatherUrl = `https://api.open-meteo.com/v1/forecast?latitude=${data.latitude}&longitude=${data.longitude}&current=temperature_2m,precipitation,wind_speed_10m&daily=temperature_2m_max,wind_speed_10m_max,precipitation_sum&forecast_days=3&timezone=auto`;
    const [mapped, forecast] = await Promise.allSettled([
      getJson(mapUrl, 35000),
      getJson(weatherUrl, 15000),
    ]);
    let features: CityDataset["features"] = [];
    let osmTimestamp = "";
    let weather: CityWeather | null = null;
    const sources: CityDataset["sources"] = [
      {
        name: "GeoNames / Open-Meteo",
        url: "https://open-meteo.com/en/docs/geocoding-api",
        status: "loaded",
        detail: "City names and coordinates",
      },
    ];
    if (mapped.status === "fulfilled") {
      const x = mapped.value as {
        elements?: OsmElement[];
        osm3s?: { timestamp_osm_base?: string };
      };
      features = clipFeatures(
        parseOsm(x.elements ?? []),
        { lat: data.latitude, lon: data.longitude },
        data.radius,
      );
      osmTimestamp = x.osm3s?.timestamp_osm_base ?? "";
      sources.push({
        name: "OpenStreetMap",
        url: mapUrl,
        status: "loaded",
        detail: "Mapped building footprints, roads and publicly tagged power assets",
      });
    } else
      sources.push({
        name: "OpenStreetMap",
        url: mapUrl,
        status: "unavailable",
        detail: "Map request unavailable. Retry or choose a smaller area.",
      });
    if (forecast.status === "fulfilled") {
      const x = forecast.value as {
        current?: {
          time?: string;
          temperature_2m?: number;
          wind_speed_10m?: number;
          precipitation?: number;
        };
        daily?: {
          temperature_2m_max?: (number | null)[];
          wind_speed_10m_max?: (number | null)[];
          precipitation_sum?: (number | null)[];
        };
      };
      const finite = (values?: (number | null)[]) =>
        (values ?? []).filter((v): v is number => typeof v === "number" && Number.isFinite(v));
      const maxOf = (values?: (number | null)[]) => {
        const c = finite(values);
        return c.length ? Math.max(...c) : null;
      };
      const sumOf = (values?: (number | null)[]) => {
        const c = finite(values);
        return c.length ? c.reduce((a, b) => a + b, 0) : null;
      };
      if (x.current) {
        weather = {
          time: x.current.time ?? "",
          temperature: x.current.temperature_2m ?? 0,
          wind: x.current.wind_speed_10m ?? 0,
          precipitation: x.current.precipitation ?? 0,
          maxTemperature: maxOf(x.daily?.temperature_2m_max),
          maxWind: maxOf(x.daily?.wind_speed_10m_max),
          rainTotal: sumOf(x.daily?.precipitation_sum),
        };
      }
      sources.push({
        name: "Open-Meteo forecast",
        url: weatherUrl,
        status: weather ? "loaded" : "unavailable",
        detail: "Local weather model · three-day forecast, not grid load measurements",
      });
    } else
      sources.push({
        name: "Open-Meteo forecast",
        url: weatherUrl,
        status: "unavailable",
        detail: "Weather unavailable; no forecast-based scenario context.",
      });
    return {
      city: data.city,
      center: { lat: data.latitude, lon: data.longitude },
      radius: data.radius,
      features,
      weather,
      sources,
      loadedAt: new Date().toISOString(),
      osmTimestamp,
    };
  });
