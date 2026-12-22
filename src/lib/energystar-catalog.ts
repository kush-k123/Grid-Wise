import { z } from "zod";
import { catalogMatchSchema, type CatalogMatch } from "./appliance-scan-validation";

export type CatalogDataset = {
  id: string;
  label: string;
  energyFields: string[];
  powerFields?: string[];
  voltageField?: string;
};

/**
 * Public ENERGY STAR product catalogs (Socrata datasets). A category only looks
 * in the catalog that covers it, so an unmatched category is reported as unmatched
 * instead of borrowing a number from a different appliance type.
 */
export const CATALOGS: ReadonlyArray<{ matches: RegExp; dataset: CatalogDataset }> = [
  {
    matches: /refrigerator|fridge/i,
    dataset: {
      id: "p5st-her9",
      label: "ENERGY STAR certified refrigerators",
      energyFields: ["annual_energy_use_kwh_yr"],
    },
  },
  {
    matches: /freezer/i,
    dataset: {
      id: "8t9c-g3tn",
      label: "ENERGY STAR certified freezers",
      energyFields: ["annual_energy_use_kwh_yr"],
    },
  },
  {
    matches: /dishwasher/i,
    dataset: {
      id: "q8py-6w3f",
      label: "ENERGY STAR certified dishwashers",
      energyFields: ["annual_energy_use_kwh_year"],
    },
  },
  {
    matches: /clothes washer|washing machine|washer/i,
    dataset: {
      id: "bghd-e2wd",
      label: "ENERGY STAR certified clothes washers",
      energyFields: ["annual_energy_use_kwh_year"],
    },
  },
  {
    matches: /clothes dryer|dryer/i,
    dataset: {
      id: "t9u7-4d2j",
      label: "ENERGY STAR certified clothes dryers",
      energyFields: ["estimated_annual_energy_use_kwh_yr"],
      voltageField: "voltage",
    },
  },
  {
    matches: /television|\btv\b/i,
    dataset: {
      id: "pd96-rr3d",
      label: "ENERGY STAR certified televisions",
      energyFields: ["reported_annual_energy_consumption_kwh"],
      powerFields: ["power_consumption_in_on_mode_watts"],
    },
  },
  {
    matches: /ceiling fan|\bfan\b/i,
    dataset: {
      id: "2te3-nmxp",
      label: "ENERGY STAR certified ceiling fans",
      energyFields: [],
      powerFields: ["fan_power_consumption_high_speed_w"],
    },
  },
  {
    matches: /room air conditioner|air conditioner|\bac\b/i,
    dataset: {
      id: "5xn2-dv4h",
      label: "ENERGY STAR certified room air conditioners",
      energyFields: ["annual_energy_use_kwh_yr"],
      voltageField: "voltage_volts",
    },
  },
];

const MAX_BRAND_LENGTH = 100;
const MAX_MODEL_LENGTH = 100;
const QUERYABLE_BRAND = /^[A-Z0-9 &.,'()+/-]+$/;

export type CatalogRow = Record<string, unknown> & {
  brand_name?: unknown;
  model_number?: unknown;
};

export function cleanModel(value: string): string {
  return value.toUpperCase().replace(/[^A-Z0-9*#]/g, "");
}

export function normalizeModel(value: string): string {
  return cleanModel(value).replace(/[*#]/g, "");
}

/**
 * Catalog model numbers can carry wildcard positions: `*` is one letter and `#`
 * is one digit, so `AREF18**` stands for a model family rather than one product.
 */
export function isFamilyModelMatch(pattern: string, candidate: string): boolean {
  const cleanedPattern = cleanModel(pattern);
  if (!cleanedPattern.includes("*") && !cleanedPattern.includes("#")) return false;
  const expression = cleanedPattern
    .split("")
    .map((character) => {
      if (character === "*") return "[A-Z]";
      if (character === "#") return "[0-9]";
      return character.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    })
    .join("");
  return new RegExp(`^${expression}$`).test(cleanModel(candidate));
}

export function numericValue(value: unknown): number | null {
  if (typeof value === "number") {
    return Number.isFinite(value) && value >= 0 ? value : null;
  }
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  const parsed = Number(trimmed);
  if (Number.isFinite(parsed)) return parsed >= 0 ? parsed : null;
  const leading = Number.parseFloat(trimmed);
  return Number.isFinite(leading) && leading >= 0 ? leading : null;
}

export function catalogForCategory(category: string): CatalogDataset | null {
  return CATALOGS.find(({ matches }) => matches.test(category))?.dataset ?? null;
}

/** Escapes a brand for the catalog query, or returns null when it is not safe to query. */
export function queryableBrand(manufacturer: string): string | null {
  const trimmed = manufacturer.trim();
  if (!trimmed || trimmed.length > MAX_BRAND_LENGTH) return null;
  const upper = trimmed.toUpperCase();
  if (!QUERYABLE_BRAND.test(upper)) return null;
  return upper.replace(/'/g, "''");
}

/**
 * Exact model numbers win over family patterns, and a model number that still
 * contains a wildcard is never treated as an exact match for a real product.
 */
export function selectCatalogRow(
  rows: CatalogRow[],
  model: string,
): { row: CatalogRow; matchType: "exact" | "family" } | null {
  const candidate = normalizeModel(model);
  if (!candidate) return null;
  const exact = rows.find(
    (row) =>
      typeof row.model_number === "string" &&
      !row.model_number.includes("*") &&
      !row.model_number.includes("#") &&
      normalizeModel(row.model_number) === candidate,
  );
  if (exact) return { row: exact, matchType: "exact" };
  const family = rows.find(
    (row) => typeof row.model_number === "string" && isFamilyModelMatch(row.model_number, model),
  );
  return family ? { row: family, matchType: "family" } : null;
}

async function fetchCatalogRows(
  catalog: CatalogDataset,
  where: string,
  signal?: AbortSignal,
): Promise<CatalogRow[] | null> {
  const params = new URLSearchParams({
    $where: where,
    $select: [
      "brand_name",
      "model_number",
      ...catalog.energyFields,
      ...(catalog.powerFields ?? []),
      ...(catalog.voltageField ? [catalog.voltageField] : []),
    ].join(","),
    $limit: "5000",
  });
  const response = await fetch(
    `https://data.energystar.gov/resource/${catalog.id}.json?${params.toString()}`,
    {
      signal: signal
        ? AbortSignal.any([signal, AbortSignal.timeout(8_000)])
        : AbortSignal.timeout(8_000),
    },
  );
  if (!response.ok) return null;
  return z.array(z.record(z.string(), z.unknown())).parse(await response.json()) as CatalogRow[];
}

export async function findCatalogMatch(
  category: string | null,
  manufacturer: string | null,
  model: string | null,
  signal?: AbortSignal,
): Promise<CatalogMatch | null> {
  if (!category || !manufacturer?.trim() || !model?.trim()) return null;
  if (model.trim().length > MAX_MODEL_LENGTH) return null;
  const brand = queryableBrand(manufacturer);
  if (!brand) return null;
  const catalog = catalogForCategory(category);
  if (!catalog) return null;

  // Try the exact brand first. Catalog brands often carry a suffix such as
  // "Electronics", so a contains match is a safe second chance for the same model.
  const exactRows = await fetchCatalogRows(catalog, `upper(brand_name)='${brand}'`, signal);
  let match = exactRows ? selectCatalogRow(exactRows, model) : null;
  if (!match) {
    const broaderRows = await fetchCatalogRows(
      catalog,
      `upper(brand_name) like '%${brand}%'`,
      signal,
    );
    match = broaderRows ? selectCatalogRow(broaderRows, model) : null;
  }
  if (!match) return null;
  const { row, matchType } = match;
  if (typeof row.brand_name !== "string" || typeof row.model_number !== "string") return null;

  return catalogMatchSchema.parse({
    source: catalog.label,
    sourceUrl: `https://data.energystar.gov/d/${catalog.id}`,
    matchedManufacturer: row.brand_name,
    matchedModel: row.model_number,
    matchType,
    annualEnergyKwh:
      catalog.energyFields
        .map((field) => numericValue(row[field]))
        .find((value) => value !== null) ?? null,
    ratedPowerW:
      catalog.powerFields
        ?.map((field) => numericValue(row[field]))
        .find((value) => value !== null) ?? null,
    voltageV: catalog.voltageField ? numericValue(row[catalog.voltageField]) : null,
  });
}
