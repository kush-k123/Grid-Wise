const ratedPowerDefaults: Array<[RegExp, number]> = [
  [/\b(refrigerator|fridge)\b/i, 400],
  [/\b(freezer)\b/i, 350],
  [/\b(dishwasher)\b/i, 1300],
  [/\b(washing machine|clothes washer|washer)\b/i, 700],
  [/\b(clothes dryer|tumble dryer|dryer)\b/i, 4600],
  [/\bmicrowave\b/i, 1200],
  [/\b(electric oven|electric range|electric stove|range)\b/i, 8800],
  [/\b(window|room)\b.*\b(air conditioner|ac)\b/i, 1200],
  [/\b(portable electric space heater|electric space heater|portable space heater|space heater)\b/i, 1500],
  [/\b(electric water heater|electric hot water heater)\b/i, 4500],
  [/\b(vacuum cleaner|vacuum)\b/i, 750],
  [/\b(coffee maker|coffee machine|coffee brewer)\b/i, 750],
  [/\b(toaster)\b/i, 1150],
  [/\b(television|tv)\b/i, 150],
];

export function categoryRatedPower(category: string | undefined): number | null {
  const value = category?.trim();
  if (!value) return null;
  if (/\b(toaster[ -]?oven|range hood)\b/i.test(value)) return null;
  const matches = ratedPowerDefaults.filter(([pattern]) => pattern.test(value));
  const wattages = [...new Set(matches.map(([, watts]) => watts))];
  return wattages.length === 1 ? wattages[0]! : null;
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
  if (fields["ratedPowerSource"]) return fields["ratedPowerSource"];
  if (!fields["power"]?.trim() && categoryRatedPower(fields["category"]) !== null)
    return "category-estimate";
  return undefined;
}
