export const MAX_RATED_POWER_W = 30_000;

export const RATED_POWER_SOURCES = [
  "category-estimate",
  "user-entry",
  "user-cleared",
  "photo-analysis",
  "energy-star-catalog",
  "unknown",
] as const;

export type RatedPowerSource = (typeof RATED_POWER_SOURCES)[number];

export function isRatedPowerSource(value: string | undefined): value is RatedPowerSource {
  return Boolean(value && (RATED_POWER_SOURCES as readonly string[]).includes(value));
}

export function parseRatedPowerWatts(value: unknown): number | null {
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (!trimmed) return null;
    const parsed = Number(trimmed);
    return Number.isFinite(parsed) && parsed > 0 && parsed <= MAX_RATED_POWER_W ? parsed : null;
  }
  if (typeof value === "number") {
    return Number.isFinite(value) && value > 0 && value <= MAX_RATED_POWER_W ? value : null;
  }
  return null;
}

const ratedPowerDefaults: Array<[RegExp, number]> = [
  [/\b(refrigerators?|fridges?)\b/, 400],
  [/\bfreezers?\b/, 350],
  [/\bdish\s*washers?\b/, 1300],
  [/\b(washing\s+machines?|clothes\s+washers?|washers?)\b/, 700],
  [
    /\b(clothes\s+dryers?|tumble\s+dryers?|clothes\s+driers?|tumble\s+driers?|dryers?|driers?)\b/,
    4600,
  ],
  [/\bmicrowaves?\b/, 1200],
  [
    /\b(electric\s+(?:(?:wall|built\s+in)\s+)?ovens?|ovens?\s+electric|electric\s+ranges?|electric\s+stoves?|ranges?)\b/,
    8800,
  ],
  [
    /\b(window|room)\b.*\b(air\s+conditioners?|air\s+conditioning|acs?)\b|\b(air\s+conditioners?|air\s+conditioning|acs?)\b.*\b(window|room)\b/,
    1200,
  ],
  [/\b(?:(?:portable|electric)\s+)*space\s+heaters?\b/, 1500],
  [/\b(electric\s+(?:hot\s+)?water\s+heaters?|water\s+heaters?\s+electric)\b/, 4500],
  [/\b(vacuum\s+cleaners?|vacuums?)\b/, 750],
  [
    /\b(coffee\s*makers?|coffee\s+machines?|coffee\s+brewers?|coffee\s+pots?)\b/,
    750,
  ],
  [/\btoasters?\b/, 1150],
  [/\b(televisions?|tvs?|telly|tellies)\b/, 150],
];

function normalizeCategoryKey(category: string | undefined): string {
  if (!category) return "";
  return category
    .trim()
    .toLowerCase()
    .replace(/\ba\s*[./-]?\s*c\b/g, "ac")
    .replace(/[_/().,;:+&-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function categoryRatedPower(category: string | undefined): number | null {
  const value = normalizeCategoryKey(category);
  if (!value) return null;
  if (/\b(toaster\s*ovens?|range\s*hoods?|hair\s*dryers?|hair\s*driers?)\b/.test(value)) return null;
  const matches = ratedPowerDefaults.filter(([pattern]) => pattern.test(value));
  const wattages = [...new Set(matches.map(([, watts]) => watts))];
  return wattages.length === 1 ? wattages[0]! : null;
}

export function validateRatedPowerFields(
  fields: Record<string, string>,
): Array<{ field: "power" | "ratedPowerSource"; message: string }> {
  const issues: Array<{ field: "power" | "ratedPowerSource"; message: string }> = [];
  const powerText = fields["power"]?.trim() ?? "";
  const parsedPower = parseRatedPowerWatts(powerText);
  if (powerText && parsedPower === null) {
    issues.push({
      field: "power",
      message: `Rated power must be between 0 and ${MAX_RATED_POWER_W} W`,
    });
  }
  const source = fields["ratedPowerSource"];
  if (source && !isRatedPowerSource(source)) {
    issues.push({ field: "ratedPowerSource", message: "Invalid rated power source" });
  }
  if (source === "category-estimate" && parsedPower !== categoryRatedPower(fields["category"])) {
    issues.push({
      field: "power",
      message: "Category estimate does not match the appliance category",
    });
  }
  return issues;
}

export function resolveRatedPowerFields(fields: Record<string, string>): Record<string, string> {
  const source = fields["ratedPowerSource"];
  const rawPower = fields["power"]?.trim() ?? "";
  if (source === "user-cleared") return fields;

  const parsedPower = parseRatedPowerWatts(rawPower);
  if (parsedPower !== null && source !== "category-estimate") {
    if (source) return fields;
    return { ...fields, ratedPowerSource: "user-entry" };
  }
  // Keep explicit user input intact (even if invalid) so validation can flag it.
  if (rawPower && source === "user-entry") return fields;

  const fallback = categoryRatedPower(fields["category"]);
  if (fallback === null) {
    if (source !== "category-estimate") return fields;
    return { ...fields, power: "", ratedPowerSource: "" };
  }
  const nextPower = String(fallback);
  if (rawPower === nextPower && source === "category-estimate") return fields;
  return { ...fields, power: nextPower, ratedPowerSource: "category-estimate" };
}

export function ratedPowerSourceLabel(source: string | undefined): string {
  if (source === "category-estimate") return "Category estimate · editable";
  if (source === "user-entry") return "Entered by you";
  if (source === "photo-analysis") return "Read from appliance label";
  if (source === "energy-star-catalog") return "Catalog rating";
  if (source === "user-cleared") return "Not set";
  return "Rated power";
}

export function applianceRatedPowerSource(fields: Record<string, string>): string | undefined {
  const source = fields["ratedPowerSource"];
  const hasValidPower = parseRatedPowerWatts(fields["power"]) !== null;
  if (hasValidPower) return source || "user-entry";
  if (source === "user-cleared") return "user-cleared";
  if (categoryRatedPower(fields["category"]) !== null) return "category-estimate";
  return source || undefined;
}

export function isEstimatedRatedPower(fields: Record<string, string>): boolean {
  return applianceRatedPowerSource(fields) === "category-estimate";
}
