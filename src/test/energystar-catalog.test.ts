// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
  CATALOGS,
  catalogForCategory,
  cleanModel,
  isFamilyModelMatch,
  normalizeModel,
  numericValue,
  queryableBrand,
  selectCatalogRow,
} from "@/lib/energystar-catalog";
import { identificationSchema } from "@/lib/appliance-scan-validation";

const base = {
  category: null,
  manufacturer: null,
  model: null,
  ratedPowerW: null,
  annualEnergyKwh: null,
  voltageV: null,
  confidence: "low",
  evidence: null,
} as const;

describe("ENERGY STAR catalog matching", () => {
  it("keeps wildcard positions when cleaning a model number", () => {
    expect(cleanModel("aref-18**")).toBe("AREF18**");
    expect(normalizeModel("aref-18**")).toBe("AREF18");
  });

  it("matches model families only through wildcard positions", () => {
    expect(isFamilyModelMatch("AREF18**", "AREF18AB")).toBe(true);
    expect(isFamilyModelMatch("AB12##", "AB1207")).toBe(true);
    expect(isFamilyModelMatch("AREF18**", "AREF1825")).toBe(false);
    expect(isFamilyModelMatch("RDVC138WE", "RDVC138WE")).toBe(false);
  });

  it("prefers an exact model number over a family pattern", () => {
    const rows = [
      { brand_name: "ABL", model_number: "AREF18**", annual_energy_use_kwh_yr: "360" },
      { brand_name: "ABL", model_number: "AREF1825", annual_energy_use_kwh_yr: "410" },
    ];
    const exact = selectCatalogRow(rows, "AREF1825");
    expect(exact?.matchType).toBe("exact");
    expect(exact?.row["model_number"]).toBe("AREF1825");
    const family = selectCatalogRow(rows, "AREF18AB");
    expect(family?.matchType).toBe("family");
    expect(family?.row["model_number"]).toBe("AREF18**");
    expect(selectCatalogRow(rows, "ZZZ9999")).toBeNull();
    expect(selectCatalogRow(rows, "---")).toBeNull();
  });

  it("reads catalog numbers as non-negative numbers or null", () => {
    expect(numericValue("360")).toBe(360);
    expect(numericValue(234)).toBe(234);
    expect(numericValue(" 240 V")).toBe(240);
    expect(numericValue("")).toBeNull();
    expect(numericValue("   ")).toBeNull();
    expect(numericValue("abc")).toBeNull();
    expect(numericValue(-5)).toBeNull();
    expect(numericValue(null)).toBeNull();
    expect(numericValue(undefined)).toBeNull();
  });

  it("escapes quotes and refuses brands that do not belong in the catalog filter", () => {
    expect(queryableBrand("o'cook")).toBe("O''COOK");
    expect(queryableBrand("BLACK+DECKER")).toBe("BLACK+DECKER");
    expect(queryableBrand("a;b")).toBeNull();
    expect(queryableBrand("   ")).toBeNull();
    expect(queryableBrand("x".repeat(101))).toBeNull();
  });

  it("maps each supported category to its own catalog dataset", () => {
    expect(CATALOGS).toHaveLength(8);
    expect(catalogForCategory("Refrigerator")?.id).toBe("p5st-her9");
    expect(catalogForCategory("Chest Freezer")?.id).toBe("8t9c-g3tn");
    expect(catalogForCategory("Dishwasher")?.energyFields).toEqual(["annual_energy_use_kwh_year"]);
    expect(catalogForCategory("Clothes washer")?.id).toBe("bghd-e2wd");
    expect(catalogForCategory("Clothes dryer")?.id).toBe("t9u7-4d2j");
    expect(catalogForCategory("Television")?.powerFields).toEqual([
      "power_consumption_in_on_mode_watts",
    ]);
    expect(catalogForCategory("Ceiling fan")?.id).toBe("2te3-nmxp");
    expect(catalogForCategory("Room air conditioner")?.voltageField).toBe("voltage_volts");
    expect(catalogForCategory("Microwave")).toBeNull();
  });

  it("defaults catalogMatch to null and keeps a matched record intact", () => {
    expect(identificationSchema.parse(base).catalogMatch).toBeNull();
    const withMatch = identificationSchema.parse({
      ...base,
      category: "Refrigerator",
      manufacturer: "ABL",
      model: "AREF1825",
      catalogMatch: {
        source: "ENERGY STAR certified refrigerators",
        sourceUrl: "https://data.energystar.gov/d/p5st-her9",
        matchedManufacturer: "ABL",
        matchedModel: "AREF1825",
        matchType: "exact",
        annualEnergyKwh: 410,
        ratedPowerW: 120,
        voltageV: null,
      },
    });
    expect(withMatch.catalogMatch?.matchedModel).toBe("AREF1825");
    expect(withMatch.catalogMatch?.annualEnergyKwh).toBe(410);
    expect(withMatch.catalogMatch?.ratedPowerW).toBe(120);
    expect(withMatch.catalogMatch?.voltageV).toBeNull();
  });
});
