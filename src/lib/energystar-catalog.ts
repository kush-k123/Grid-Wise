import { z } from "zod";
import { catalogMatchSchema, type CatalogMatch } from "./appliance-scan-validation";

export type CatalogDataset = {
  id: string;
  label: string;
  energyFields: string[];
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
  if (typeof value !== "string" && typeof value !== "number") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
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

export async function findCatalogMatch(
  category: string | null,
  manufacturer: string | null,
  model: string | null,
): Promise<CatalogMatch | null> {
  if (!category || !manufacturer?.trim() || !model?.trim()) return null;
  if (model.trim().length > MAX_MODEL_LENGTH) return null;
  const brand = queryableBrand(manufacturer);
  if (!brand) return null;
  const catalog = catalogForCategory(category);
  if (!catalog) return null;

  const params = new URLSearchParams({
    "$where": `upper(brand_name)='${brand}'`,
    "$select": [
      "brand_name",
      "model_number",
      ...catalog.energyFields,
      ...(catalog.voltageField ? [catalog.voltageField] : []),
    ].join(","),
    "$limit": "5000",
  });
  const response = await fetch(
    `https://data.energystar.gov/resource/${catalog.id}.json?${params.toString()}`,
    { signal: AbortSignal.timeout(8_000) },
  );
  if (!response.ok) return null;
  const rows = z
    .array(z.record(z.string(), z.unknown()))
    .parse(await response.json()) as CatalogRow[];
  const match = selectCatalogRow(rows, model);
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
    voltageV: catalog.voltageField ? numericValue(row[catalog.voltageField]) : null,
  });
}
