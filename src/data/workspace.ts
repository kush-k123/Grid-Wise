export const applianceRooms = [
  "Kitchen",
  "Living room",
  "Bedroom",
  "Bathroom",
  "Laundry room",
  "Garage",
  "Other",
];
export function applianceRoom(fields: Record<string, string>): string {
  const room = fields["room"]?.trim();
  if (room && room !== "Other") return room;
  if (room === "Other") return fields["customRoom"]?.trim() || "Other";
  return fields["location"]?.trim() || "";
}
export function cleanApplianceText(value: string, maxLength: number): string {
  return value.replace(/[<>]/g, "").trim().slice(0, maxLength);
}
export function cleanApplianceInput(value: string, maxLength: number): string {
  return value.replace(/[<>]/g, "").slice(0, maxLength);
}
export function normalizeApplianceFields(fields: Record<string, string>): Record<string, string> {
  const next = { ...fields };
  if (next["category"] !== undefined) next["category"] = cleanApplianceText(next["category"], 80);
  if (next["customRoom"] !== undefined)
    next["customRoom"] = cleanApplianceText(next["customRoom"], 80);
  const oldRoom = cleanApplianceText(next["location"] ?? "", 80);
  if (!next["room"] && oldRoom) {
    if (applianceRooms.includes(oldRoom)) next["room"] = oldRoom;
    else {
      next["room"] = "Other";
      next["customRoom"] = oldRoom;
    }
  } else if (next["room"] && !applianceRooms.includes(next["room"])) {
    next["customRoom"] = cleanApplianceText(next["room"], 80);
    next["room"] = "Other";
  }
  delete next["location"];
  return next;
}

/** Maximum successful AI goal drafts per server quota bucket in its local calendar day. */
export const MAX_AI_GOALS_PER_DAY = 5;

export type EntryKind =
  "appliance" | "usage" | "saving" | "goal" | "asset" | "connection" | "scenario" | "report";
export type WorkspaceEntry = {
  id: string;
  kind: EntryKind;
  name: string;
  fields: Record<string, string>;
};
export type WorkspaceState = { entries: WorkspaceEntry[] };
export type WorkspaceAction =
  | { type: "save"; entry: WorkspaceEntry }
  | { type: "remove"; id: string }
  | { type: "replaceAppliances"; entries: WorkspaceEntry[] }
  | { type: "replaceGoals"; entries: WorkspaceEntry[] };
export function createWorkspaceState(): WorkspaceState {
  return { entries: [] };
}
export function workspaceReducer(state: WorkspaceState, action: WorkspaceAction): WorkspaceState {
  if (action.type === "replaceAppliances") {
    return {
      entries: [
        ...state.entries.filter((entry) => entry.kind !== "appliance"),
        ...action.entries.filter((entry) => entry.kind === "appliance"),
      ],
    };
  }
  if (action.type === "replaceGoals") {
    return {
      entries: [
        ...state.entries.filter((entry) => entry.kind !== "goal"),
        ...action.entries.filter((entry) => entry.kind === "goal"),
      ],
    };
  }
  if (action.type === "save") {
    const entry = { ...action.entry, name: action.entry.name.trim() };
    if (!entry.name) return state;
    return {
      entries: state.entries.some((e) => e.id === entry.id)
        ? state.entries.map((e) => (e.id === entry.id ? entry : e))
        : [...state.entries, entry],
    };
  }
  return {
    entries: state.entries.filter(
      (e) =>
        e.id !== action.id &&
        !(
          e.kind === "connection" &&
          (e.fields["from"] === action.id || e.fields["to"] === action.id)
        ),
    ),
  };
}
export type EntryField = {
  key: string;
  label: string;
  type?: "number" | "textarea";
  options?: string[];
  unit?: string;
  required?: boolean;
};
export type EntryDefinition = { label: string; plural: string; fields: EntryField[] };
export const entryDefinitions: Record<EntryKind, EntryDefinition> = {
  appliance: {
    label: "appliance",
    plural: "appliances",
    fields: [
      {
        key: "category",
        label: "Category",
        required: true,
      },
      { key: "manufacturer", label: "Manufacturer" },
      { key: "model", label: "Model" },
      { key: "power", label: "Rated power (W)", type: "number" },
      { key: "voltage", label: "Voltage (V)", type: "number" },
      { key: "usage", label: "Monthly consumption (kWh, optional)", type: "number" },
      { key: "room", label: "Room", options: applianceRooms, required: true },
    ],
  },
  usage: {
    label: "usage record",
    plural: "usage records",
    fields: [
      { key: "consumption", label: "Consumption (kWh)", type: "number", required: true },
      { key: "bill", label: "Bill amount ($)", type: "number" },
      { key: "notes", label: "Notes", type: "textarea" },
    ],
  },
  saving: {
    label: "savings opportunity",
    plural: "savings opportunities",
    fields: [
      { key: "appliance", label: "Related appliance" },
      { key: "amount", label: "Monthly savings estimate ($)", type: "number" },
      { key: "difficulty", label: "Difficulty", options: ["Easy", "Moderate", "Advanced"] },
      { key: "notes", label: "Notes", type: "textarea" },
    ],
  },
  goal: {
    label: "goal",
    plural: "goals",
    fields: [
      { key: "target", label: "Target reduction (%)", type: "number" },
      { key: "effort", label: "Effort", options: ["Low", "Medium", "High"] },
      { key: "impact", label: "Impact", options: ["Low", "Medium", "High"] },
      { key: "deadline", label: "Target date" },
      { key: "notes", label: "Notes", type: "textarea" },
    ],
  },
  asset: {
    label: "grid asset",
    plural: "grid assets",
    fields: [
      {
        key: "type",
        label: "Asset type",
        options: [
          "Generation",
          "Substation",
          "Transformer",
          "Residential",
          "Commercial",
          "Industrial",
          "Solar",
          "Battery",
          "Power line",
          "Other",
        ],
        required: true,
      },
      { key: "capacityMw", label: "Rated capacity / power (MW)", type: "number" },
      { key: "availabilityPct", label: "Availability factor (%)", type: "number" },
      { key: "energyCapacityMwh", label: "Battery energy capacity (MWh)", type: "number" },
      { key: "socPct", label: "Initial state of charge (%)", type: "number" },
      { key: "minSocPct", label: "Minimum state of charge (%)", type: "number" },
      { key: "chargeEfficiencyPct", label: "Charge efficiency (%)", type: "number" },
      { key: "dischargeEfficiencyPct", label: "Discharge efficiency (%)", type: "number" },
      { key: "maxChargeMw", label: "Maximum charge power (MW)", type: "number" },
      { key: "maxDischargeMw", label: "Maximum discharge power (MW)", type: "number" },
      { key: "voltage", label: "Voltage (kV)", type: "number" },
      { key: "loadMw", label: "Demand / load (MW)", type: "number" },
      { key: "location", label: "Location" },
      { key: "notes", label: "Notes", type: "textarea" },
    ],
  },
  connection: {
    label: "connection",
    plural: "connections",
    fields: [
      { key: "from", label: "From asset", required: true },
      { key: "to", label: "To asset", required: true },
      { key: "voltage", label: "Voltage (kV)", type: "number" },
      { key: "ratingMw", label: "Rated capacity (MW)", type: "number" },
      { key: "lengthKm", label: "Length (km, optional)", type: "number" },
    ],
  },
  scenario: {
    label: "scenario",
    plural: "scenarios",
    fields: [
      {
        key: "type",
        label: "Scenario type",
        options: [
          "Heat wave",
          "Cool wave",
          "Wind exposure",
          "Demand surge",
          "Generator outage",
          "Transformer overload",
          "Increased EV adoption",
          "Increased solar generation",
          "Battery deployment",
          "Battery outage",
          "Transmission line outage",
          "Other",
        ],
      },
      { key: "scope", label: "Affected area" },
      { key: "intensity", label: "Intensity (%)", type: "number" },
      { key: "duration", label: "Duration (hours)", type: "number" },
      { key: "notes", label: "Notes", type: "textarea" },
    ],
  },
  report: {
    label: "report",
    plural: "reports",
    fields: [
      {
        key: "type",
        label: "Report type",
        options: ["System overview", "Load analysis", "Asset assessment", "Other"],
      },
      { key: "notes", label: "Report notes", type: "textarea" },
    ],
  },
};
