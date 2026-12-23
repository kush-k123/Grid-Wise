export type ApplianceStickerContext = {
  name?: string;
  category?: string;
  presetId?: string;
};

const presetLocations: Record<string, string> = {
  refrigerator:
    "Open the fresh-food compartment and check the side walls or near the top hinge. Some older models have the label on the back instead.",
  freezer:
    "Check inside the cabinet on a side wall; on chest freezers, also check the back near the compressor area.",
  dishwasher: "Open the door and check along its inner edge or the surrounding frame.",
  microwave:
    "Open the door and check the door frame; if it is not there, check the back of the unit.",
  toaster: "Unplug it and check the underside or the back near where the cord enters.",
  "toaster-oven": "Check the back or underside, near where the power cord enters.",
  "coffee-maker": "Check the underside or back of the machine, close to the power cord.",
  "espresso-machine": "Check the back or underside, often near the water tank or power cord.",
  "electric-kettle": "Unplug it and check the underside of the kettle or its powered base.",
  "air-fryer": "Check the back or underside, near where the power cord enters.",
  "slow-cooker": "Unplug it and check the underside of the heating base.",
  "rice-cooker": "Check the back or underside near the power cord.",
  "pressure-cooker": "Check the back or underside of the electric base.",
  blender: "Unplug it and check the underside of the motor base.",
  "food-processor": "Unplug it and check the underside or back of the motor base.",
  "stand-mixer": "Unplug it and check the underside or back of the mixer body.",
  "electric-oven":
    "Open the oven door and check the frame; on freestanding ranges, also check the storage-drawer opening.",
  "induction-cooktop":
    "Check the underside of the cooktop housing if it is safely visible; do not remove panels or wiring covers.",
  "range-hood": "Check inside the hood near the filter opening or on the outer housing.",
  "central-air-conditioner":
    "Check the data plate on the outside condenser cabinet. Do not open electrical compartments or remove panels.",
  "window-air-conditioner":
    "Check the side of the cabinet, often behind or beside the front grille; some labels are on the back.",
  "portable-air-conditioner":
    "Check the back or side of the unit near the exhaust hose or power cord.",
  "heat-pump":
    "Check the data plate on the outdoor unit or the label on the indoor air-handler cabinet; do not open electrical panels.",
  "space-heater": "Unplug it and check the underside or back near the power cord.",
  "baseboard-heater":
    "Look for a label on the heater's outer end cap; do not remove wiring covers.",
  "electric-furnace":
    "Check the outside of the indoor furnace or air-handler cabinet; do not remove access panels.",
  "water-heater": "Check the side of the tank near the top for the manufacturer's rating label.",
  "ceiling-fan":
    "Check the top of the motor housing if it is safely visible; do not climb or dismantle the fan to reach it.",
  "portable-fan": "Unplug it and check the back of the motor housing or the underside of the base.",
  humidifier: "Check the underside or back of the main unit near the power cord.",
  dehumidifier: "Check the back or side near the power cord or water-bucket opening.",
  "electric-blanket": "Check the label on the detachable power controller or plug.",
  thermostat:
    "The electrical rating is usually on the back of the display unit or its installation guide; do not open electrical boxes.",
  "washing-machine":
    "Check the back of the machine; on front loaders, also check around the door opening.",
  "electric-dryer": "Check around the door opening or on the back of the cabinet.",
  "gas-dryer":
    "Check around the door opening or on the back of the cabinet for the electrical rating.",
  iron: "Unplug it and let it cool, then check the heel, underside, or back near the cord.",
  "clothes-steamer":
    "Unplug it and let it cool, then check the handle, base, or back near the cord.",
  "phone-charger": "Check the small print directly on the wall charger or USB power adapter.",
  "tablet-charger": "Check the small print directly on the wall charger or USB power adapter.",
  laptop:
    "Check the underside of the laptop and the label on its power adapter; use the adapter's output rating if the laptop has none.",
  "desktop-computer":
    "Check the back near the power inlet; for an external power supply, check the adapter label.",
  "computer-monitor": "Check the back near the power connection or on the external power adapter.",
  television: "Check the back of the television, usually near the power cord or connection panel.",
  "game-console":
    "Check the back or underside near the power inlet, or the external power-supply label.",
  "streaming-device": "Check the underside of the device and the label on its USB power adapter.",
  "wi-fi-router": "Check the underside or back, or the label on the external power adapter.",
  printer: "Check the back near the power cord or the label on the external power supply.",
  clock:
    "Check the underside or back; if it uses an adapter, also check the adapter's small print.",
  speaker: "Check the underside or back, or the label on its charging adapter.",
  soundbar: "Check the back or underside near the power connection.",
  "led-bulb":
    "Turn off the lamp and let the bulb cool, then check the print around the bulb's base.",
  "cfl-bulb":
    "Turn off the lamp and let the bulb cool, then check the print around the bulb's base.",
  "incandescent-bulb":
    "Turn off the lamp and let the bulb cool, then check the print around the bulb's base.",
  "desk-lamp": "Unplug it and check the underside of the base or the external power adapter.",
  "floor-lamp": "Unplug it and check near the socket housing or on the external power adapter.",
  "under-cabinet-lighting":
    "Check the light housing or its external power adapter without removing fixed wiring covers.",
  "outdoor-floodlight":
    "Check the back of the light housing if it is safely accessible; do not open wiring compartments.",
  "string-lights": "Check the tag near the plug or the label on the external power adapter.",
  "vacuum-cleaner": "Unplug it and check the underside or back near the motor housing.",
  "robot-vacuum":
    "Check the underside of the robot or the label on its charging dock and power adapter.",
  "hair-dryer": "Unplug it and check the handle or the back near where the cord enters.",
  "hair-straightener": "Unplug it and let it cool, then check the handle near the power cord.",
  "electric-shaver": "Check the handle or the label on its charging adapter or base.",
  "toothbrush-charger": "Check the underside of the charging base or its power adapter.",
  treadmill:
    "Unplug it and check the frame near the front motor cover or power cord; do not remove the motor cover.",
  "exercise-bike":
    "Check the frame near the power inlet or the label on its external power adapter.",
  "garage-door-opener":
    "Check the outside of the ceiling-mounted motor housing; do not remove its cover.",
  "security-camera": "Check the camera's base or underside and the label on its power adapter.",
};

const keywordLocations: Array<[RegExp, string]> = [
  [/refrigerator|fridge/i, presetLocations["refrigerator"]!],
  [/freezer/i, presetLocations["freezer"]!],
  [/dishwasher/i, presetLocations["dishwasher"]!],
  [/microwave/i, presetLocations["microwave"]!],
  [/washing machine|washer/i, presetLocations["washing-machine"]!],
  [/dryer/i, presetLocations["electric-dryer"]!],
  [/window\s+(?:air conditioner|ac)/i, presetLocations["window-air-conditioner"]!],
  [/air conditioner|\bac\b/i, presetLocations["portable-air-conditioner"]!],
  [/electric\s+oven|\boven\b/i, presetLocations["electric-oven"]!],
  [/space\s+heater/i, presetLocations["space-heater"]!],
  [/water heater/i, presetLocations["water-heater"]!],
  [/television|\btv\b/i, presetLocations["television"]!],
  [/laptop|notebook computer/i, presetLocations["laptop"]!],
  [/monitor/i, presetLocations["computer-monitor"]!],
  [/router|modem/i, presetLocations["wi-fi-router"]!],
  [/phone|tablet/i, presetLocations["phone-charger"]!],
  [/charger|power adapter|power supply/i, presetLocations["phone-charger"]!],
  [
    /toaster|kettle|coffee|blender|mixer|air fryer|slow cooker|rice cooker|pressure cooker/i,
    "Unplug it and check the back or underside, usually near where the power cord enters.",
  ],
  [
    /heater|fan/i,
    "Unplug it where possible and check the back or underside near the motor or power cord; do not remove fixed panels.",
  ],
  [
    /bulb|lamp|light/i,
    "Turn it off and let it cool, then check the bulb base, fixture housing, or external power adapter.",
  ],
  [/vacuum/i, presetLocations["vacuum-cleaner"]!],
];

const categoryLocations: Record<string, string> = {
  Kitchen:
    "Unplug the appliance and check the back or underside near the power cord. For built-in appliances, check around the door frame instead.",
  "Heating & cooling":
    "Check the outside cabinet, back, or underside near the power cord. Do not open electrical compartments or remove fixed panels.",
  Laundry:
    "Check around the door or lid opening and on the back of the machine. For small laundry appliances, check the underside near the cord.",
  Electronics:
    "Check the back or underside near the power connection. If it uses a power brick or wall charger, read the small print on that adapter.",
  Lighting:
    "Turn it off and let it cool, then check the bulb base, light housing, plug, or external power adapter.",
  "Home & personal care":
    "Unplug it and check the handle, back, underside, charging base, or external power adapter.",
};

export function getApplianceStickerLocation({
  name = "",
  category = "",
  presetId = "",
}: ApplianceStickerContext): string {
  if (presetId && presetLocations[presetId]) return presetLocations[presetId];
  const description = `${name} ${category}`;
  const keywordMatch = keywordLocations.find(([pattern]) => pattern.test(description));
  if (keywordMatch) return keywordMatch[1];
  return (
    categoryLocations[category] ??
    "Check the back or underside near where the power cord enters. If it has a detachable power brick or wall charger, check the small print on the adapter too."
  );
}

export function applianceNeedsStickerPhoto(
  hasSelectedAppliance: boolean,
  ratedPower: string | undefined,
): boolean {
  return hasSelectedAppliance && !(ratedPower ?? "").trim();
}
