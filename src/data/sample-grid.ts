import type { WorkspaceEntry } from "./workspace";

export const SAMPLE_PREFIX = "sample-";
const CITY_SAMPLE_PREFIX = `${SAMPLE_PREFIX}city-`;

type City = { id: number; name: string };

export function sampleGridPrefix(cityId?: string | number | null): string {
  if (cityId === null || cityId === undefined) return SAMPLE_PREFIX;
  const normalized = String(cityId).trim();
  return normalized ? `${CITY_SAMPLE_PREFIX}${normalized}-` : SAMPLE_PREFIX;
}

export function isSampleGridEntryForCity(
  entryId: string,
  cityId?: string | number | null,
): boolean {
  const normalized = cityId === null || cityId === undefined ? "" : String(cityId).trim();
  if (!normalized) {
    return entryId.startsWith(SAMPLE_PREFIX) && !entryId.startsWith(CITY_SAMPLE_PREFIX);
  }
  return entryId.startsWith(sampleGridPrefix(normalized));
}

export function createSampleGrid(city?: City): WorkspaceEntry[] {
  const prefix = sampleGridPrefix(city?.id);
  const where: Record<string, string> = city
    ? { cityId: String(city.id), cityName: city.name }
    : {};
  const asset = (
    key: string,
    name: string,
    type: string,
    voltage: string,
    extra: Record<string, string> = {},
  ): WorkspaceEntry => ({
    id: `${prefix}asset-${key}`,
    kind: "asset",
    name,
    fields: { type, voltage, ...extra, ...where },
  });
  const link = (
    key: string,
    name: string,
    from: string,
    to: string,
    ratingMw: number,
    lengthKm: number,
    voltage = "230",
  ): WorkspaceEntry => ({
    id: `${prefix}conn-${key}`,
    kind: "connection",
    name,
    fields: {
      from: `${prefix}asset-${from}`,
      to: `${prefix}asset-${to}`,
      voltage,
      ratingMw: String(ratingMw),
      lengthKm: String(lengthKm),
      ...where,
    },
  });
  const scenario = (
    key: string,
    name: string,
    type: string,
    scope: string,
    intensity: number,
    duration: number,
  ): WorkspaceEntry => ({
    id: `${prefix}scenario-${key}`,
    kind: "scenario",
    name,
    fields: {
      type,
      scope,
      intensity: String(intensity),
      duration: String(duration),
      ...where,
    },
  });

  return [
    asset("plant", "Gas Plant", "Generation", "230", { capacityMw: "120" }),
    asset("peaker", "Gas Peaker", "Generation", "230", { capacityMw: "50" }),
    asset("solar", "Solar Farm", "Solar", "230", {
      capacityMw: "40",
      availabilityPct: "100",
    }),
    asset("battery", "Battery Storage", "Battery", "230", {
      capacityMw: "20",
      energyCapacityMwh: "40",
      socPct: "100",
      minSocPct: "10",
      chargeEfficiencyPct: "95",
      dischargeEfficiencyPct: "95",
    }),
    asset("subn", "North Substation", "Substation", "230"),
    asset("subc", "Central Substation", "Substation", "230"),
    asset("subs", "South Substation", "Substation", "230"),
    asset("xn", "North Transformer", "Transformer", "230"),
    asset("xs", "South Transformer", "Transformer", "230"),
    asset("xca", "Central Transformer A", "Transformer", "230"),
    asset("xcb", "Central Transformer B", "Transformer", "230"),
    asset("homesn", "North Homes", "Residential", "12", { loadMw: "40" }),
    asset("homess", "South Homes", "Residential", "12", { loadMw: "45" }),
    asset("downtown", "Downtown", "Commercial", "12", { loadMw: "50" }),
    asset("industry", "Industrial Park", "Industrial", "12", { loadMw: "35" }),
    link("plant-c", "Plant-Central line", "plant", "subc", 140, 12),
    link("peaker-s", "Peaker-South line", "peaker", "subs", 60, 8),
    link("solar-n", "Solar-North line", "solar", "subn", 50, 15),
    link("battery-c", "Battery-Central line", "battery", "subc", 25, 1),
    link("n-c", "North-Central tie", "subn", "subc", 60, 20),
    link("c-s", "Central-South tie", "subc", "subs", 60, 18),
    link("n-s", "North-South tie", "subn", "subs", 40, 35),
    link("fn", "North feeder", "subn", "xn", 60, 3),
    link("fs", "South feeder", "subs", "xs", 58, 3),
    link("fca", "Central feeder A", "subc", "xca", 75, 3),
    link("fcb", "Central feeder B", "subc", "xcb", 55, 3),
    link("sn", "North homes service", "xn", "homesn", 60, 1, "12"),
    link("ss", "South homes service", "xs", "homess", 62, 1, "12"),
    link("sd", "Downtown service", "xca", "downtown", 75, 1, "12"),
    link("si", "Industrial service", "xcb", "industry", 55, 1, "12"),
    scenario("heat", "Heat wave +35%", "Heat wave", "All areas", 35, 6),
    scenario(
      "plant-out",
      "Gas plant outage",
      "Generator outage",
      `asset:${prefix}asset-plant`,
      100,
      4,
    ),
    scenario(
      "tie-out",
      "North-Central tie lost",
      "Transmission line outage",
      `connection:${prefix}conn-n-c`,
      100,
      3,
    ),
  ];
}
