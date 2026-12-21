export type AppliancePreset = {
  id: string;
  name: string;
  watts: number;
};

export const applianceCategories = [
  "Kitchen",
  "Heating & cooling",
  "Laundry",
  "Electronics",
  "Lighting",
  "Home & personal care",
  "Other",
];

const appliancePresets: Record<string, AppliancePreset[]> = {
  Kitchen: [
    { id: "refrigerator", name: "Refrigerator", watts: 150 },
    { id: "freezer", name: "Freezer", watts: 120 },
    { id: "dishwasher", name: "Dishwasher", watts: 1500 },
    { id: "microwave", name: "Microwave", watts: 1000 },
    { id: "toaster", name: "Toaster", watts: 900 },
    { id: "toaster-oven", name: "Toaster oven", watts: 1400 },
    { id: "coffee-maker", name: "Coffee maker", watts: 900 },
    { id: "espresso-machine", name: "Espresso machine", watts: 1400 },
    { id: "electric-kettle", name: "Electric kettle", watts: 1500 },
    { id: "air-fryer", name: "Air fryer", watts: 1500 },
    { id: "slow-cooker", name: "Slow cooker", watts: 200 },
    { id: "rice-cooker", name: "Rice cooker", watts: 500 },
    { id: "pressure-cooker", name: "Electric pressure cooker", watts: 1000 },
    { id: "blender", name: "Blender", watts: 500 },
    { id: "food-processor", name: "Food processor", watts: 600 },
    { id: "stand-mixer", name: "Stand mixer", watts: 350 },
    { id: "electric-oven", name: "Electric oven", watts: 2400 },
    { id: "induction-cooktop", name: "Induction cooktop", watts: 1800 },
    { id: "range-hood", name: "Range hood", watts: 100 },
  ],
  "Heating & cooling": [
    { id: "central-air-conditioner", name: "Central air conditioner", watts: 3500 },
    { id: "window-air-conditioner", name: "Window air conditioner", watts: 900 },
    { id: "portable-air-conditioner", name: "Portable air conditioner", watts: 1200 },
    { id: "heat-pump", name: "Heat pump", watts: 3000 },
    { id: "space-heater", name: "Space heater", watts: 1500 },
    { id: "baseboard-heater", name: "Electric baseboard heater", watts: 1000 },
    { id: "electric-furnace", name: "Electric furnace", watts: 10000 },
    { id: "water-heater", name: "Electric water heater", watts: 4000 },
    { id: "ceiling-fan", name: "Ceiling fan", watts: 60 },
    { id: "portable-fan", name: "Portable fan", watts: 45 },
    { id: "humidifier", name: "Humidifier", watts: 100 },
    { id: "dehumidifier", name: "Dehumidifier", watts: 500 },
    { id: "electric-blanket", name: "Electric blanket", watts: 100 },
    { id: "thermostat", name: "Smart thermostat", watts: 5 },
  ],
  Laundry: [
    { id: "washing-machine", name: "Washing machine", watts: 500 },
    { id: "electric-dryer", name: "Electric clothes dryer", watts: 3000 },
    { id: "gas-dryer", name: "Gas clothes dryer (electrical use)", watts: 300 },
    { id: "iron", name: "Clothes iron", watts: 1200 },
    { id: "clothes-steamer", name: "Clothes steamer", watts: 1500 },
  ],
  Electronics: [
    { id: "phone-charger", name: "Phone charger", watts: 10 },
    { id: "tablet-charger", name: "Tablet charger", watts: 12 },
    { id: "laptop", name: "Laptop computer", watts: 60 },
    { id: "desktop-computer", name: "Desktop computer", watts: 200 },
    { id: "computer-monitor", name: "Computer monitor", watts: 30 },
    { id: "television", name: "Television", watts: 100 },
    { id: "game-console", name: "Game console", watts: 150 },
    { id: "streaming-device", name: "Streaming device", watts: 5 },
    { id: "wi-fi-router", name: "Wi-Fi router", watts: 12 },
    { id: "printer", name: "Printer", watts: 30 },
    { id: "clock", name: "Digital clock", watts: 3 },
    { id: "speaker", name: "Wireless speaker", watts: 20 },
    { id: "soundbar", name: "Soundbar", watts: 30 },
  ],
  Lighting: [
    { id: "led-bulb", name: "LED bulb", watts: 10 },
    { id: "cfl-bulb", name: "CFL bulb", watts: 15 },
    { id: "incandescent-bulb", name: "Incandescent bulb", watts: 60 },
    { id: "desk-lamp", name: "LED desk lamp", watts: 12 },
    { id: "floor-lamp", name: "LED floor lamp", watts: 15 },
    { id: "under-cabinet-lighting", name: "Under-cabinet lighting", watts: 20 },
    { id: "outdoor-floodlight", name: "LED outdoor floodlight", watts: 30 },
    { id: "string-lights", name: "String lights", watts: 20 },
  ],
  "Home & personal care": [
    { id: "vacuum-cleaner", name: "Vacuum cleaner", watts: 1000 },
    { id: "robot-vacuum", name: "Robot vacuum (charging)", watts: 30 },
    { id: "hair-dryer", name: "Hair dryer", watts: 1500 },
    { id: "hair-straightener", name: "Hair straightener", watts: 100 },
    { id: "electric-shaver", name: "Electric shaver", watts: 10 },
    { id: "toothbrush-charger", name: "Electric toothbrush charger", watts: 2 },
    { id: "treadmill", name: "Treadmill", watts: 700 },
    { id: "exercise-bike", name: "Exercise bike", watts: 50 },
    { id: "garage-door-opener", name: "Garage door opener", watts: 500 },
    { id: "security-camera", name: "Security camera", watts: 5 },
  ],
  Other: [],
};

export function getAppliancePresets(category: string): AppliancePreset[] {
  const normalized = category.trim().toLowerCase();
  if (!normalized) return [];
  const key = Object.keys(appliancePresets).find(
    (candidate) => candidate.toLowerCase() === normalized,
  );
  return key ? (appliancePresets[key] ?? []) : [];
}

export function getAppliancePreset(category: string, id: string): AppliancePreset | undefined {
  return getAppliancePresets(category).find((preset) => preset.id === id);
}
