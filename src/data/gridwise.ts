import {
  AirVent,
  Refrigerator,
  WashingMachine,
  Lightbulb,
  Monitor,
  CookingPot,
  ThermometerSun,
  Zap,
  Power,
  Gauge,
  Car,
  Sun,
  Battery,
  Unplug,
  Leaf,
  Clock,
  type LucideIcon,
} from "lucide-react";
export type Appliance = {
  name: string;
  brand: string;
  power: string;
  usage: number;
  percent: number;
  icon: LucideIcon;
  color: string;
};
export const appliances: Appliance[] = [
  {
    name: "Heating & cooling",
    brand: "Daikin central HVAC",
    power: "3,500 W",
    usage: 342,
    percent: 42,
    icon: AirVent,
    color: "var(--primary)",
  },
  {
    name: "Refrigerator",
    brand: "Samsung RF28",
    power: "150 W",
    usage: 122,
    percent: 15,
    icon: Refrigerator,
    color: "var(--cyan)",
  },
  {
    name: "Washer & dryer",
    brand: "LG WashTower",
    power: "2,100 W",
    usage: 114,
    percent: 14,
    icon: WashingMachine,
    color: "var(--success)",
  },
  {
    name: "Lighting",
    brand: "12 connected fixtures",
    power: "120 W",
    usage: 98,
    percent: 12,
    icon: Lightbulb,
    color: "var(--warning)",
  },
  {
    name: "Electronics",
    brand: "TV, computers & devices",
    power: "350 W",
    usage: 81,
    percent: 10,
    icon: Monitor,
    color: "var(--muted-foreground)",
  },
  {
    name: "Dishwasher",
    brand: "Bosch 300 Series",
    power: "1,200 W",
    usage: 57,
    percent: 7,
    icon: CookingPot,
    color: "var(--border)",
  },
];
export const usageData = Array.from({ length: 30 }, (_, i) => ({
  day: `${i + 1}`,
  usage:
    [
      26, 24, 28, 22, 20, 25, 23, 30, 27, 25, 29, 24, 19, 22, 27, 25, 30, 33, 29, 24, 22, 20, 26,
      24, 28, 31, 26, 24, 22, 25,
    ][i] ?? 25,
  previous:
    [
      30, 28, 32, 26, 24, 29, 26, 34, 30, 29, 34, 28, 24, 27, 32, 29, 35, 38, 34, 29, 25, 24, 31,
      28, 32, 35, 30, 29, 27, 30,
    ][i] ?? 30,
}));
export const weeklyUsage = [
  { day: "Week 1", usage: 168, previous: 196 },
  { day: "Week 2", usage: 176, previous: 213 },
  { day: "Week 3", usage: 203, previous: 239 },
  { day: "Week 4", usage: 182, previous: 216 },
];
export const savings = [
  {
    title: "A cooler home. A smaller bill.",
    appliance: "Heating & cooling",
    amount: 24,
    difficulty: "Easy",
    description:
      "A small adjustment to your cooling schedule could make a big difference during peak hours.",
    icon: AirVent,
    detail:
      "Set your thermostat to 78°F between 2–6 PM, and pre-cool your home before peak pricing. This illustrative plan uses a sample time-of-use tariff.",
  },
  {
    title: "Give standby power a break.",
    appliance: "Electronics",
    amount: 12,
    difficulty: "Easy",
    description:
      "Your devices still use energy when you’re not using them. A smart power strip can help.",
    icon: Power,
    detail:
      "Group your TV, console, and speakers on a switched power strip. Turn off the strip when you leave the room to reduce unnecessary standby consumption.",
  },
  {
    title: "Better timing, better savings.",
    appliance: "Washer & dryer",
    amount: 9,
    difficulty: "Moderate",
    description: "Move your laundry to off-peak hours and let your energy rate work in your favor.",
    icon: Clock,
    detail:
      "Schedule laundry after 9 PM or before 7 AM. Use a cold wash where possible and choose the moisture-sensor setting on your dryer.",
  },
  {
    title: "Make the switch to LED.",
    appliance: "Lighting",
    amount: 7,
    difficulty: "Easy",
    description:
      "Replace your most-used bulbs with efficient LEDs for an easy everyday improvement.",
    icon: Lightbulb,
    detail:
      "Start with the five fixtures you use most often. Choose LED bulbs with the same brightness and a warm 2700K color temperature.",
  },
];
export const scenarios = [
  {
    id: "heat",
    name: "Heat wave",
    description: "Elevated temperatures and cooling demand across the city.",
    icon: ThermometerSun,
  },
  {
    id: "demand",
    name: "Demand surge",
    description: "A sudden increase in residential and commercial load.",
    icon: Zap,
  },
  {
    id: "generator",
    name: "Generator outage",
    description: "Loss of a major generation source in the network.",
    icon: Power,
  },
  {
    id: "transformer",
    name: "Transformer overload",
    description: "Explore asset loading beyond nominal capacity.",
    icon: Gauge,
  },
  {
    id: "ev",
    name: "Increased EV adoption",
    description: "Additional charging demand in residential districts.",
    icon: Car,
  },
  {
    id: "solar",
    name: "Increased solar generation",
    description: "Distributed solar integration and reverse power flow.",
    icon: Sun,
  },
  {
    id: "battery",
    name: "Battery deployment",
    description: "Energy storage support during the evening peak.",
    icon: Battery,
  },
  {
    id: "line",
    name: "Transmission line outage",
    description: "A disrupted corridor and alternative network paths.",
    icon: Unplug,
  },
];
export type GridNode = {
  id: string;
  name: string;
  type:
    "Generation" | "Substation" | "Residential" | "Commercial" | "Industrial" | "Solar" | "Battery";
  x: number;
  y: number;
  capacity: string;
  load: string;
  status: "Healthy" | "Attention";
};
export const gridNodes: GridNode[] = [
  {
    id: "G01",
    name: "North River Plant",
    type: "Generation",
    x: 185,
    y: 150,
    capacity: "120 MW",
    load: "92 MW",
    status: "Healthy",
  },
  {
    id: "S01",
    name: "North Substation",
    type: "Substation",
    x: 355,
    y: 220,
    capacity: "80 MVA",
    load: "64%",
    status: "Healthy",
  },
  {
    id: "R01",
    name: "Riverside District",
    type: "Residential",
    x: 555,
    y: 135,
    capacity: "32 MW",
    load: "21.4 MW",
    status: "Healthy",
  },
  {
    id: "S02",
    name: "Central Substation",
    type: "Substation",
    x: 520,
    y: 365,
    capacity: "100 MVA",
    load: "78%",
    status: "Healthy",
  },
  {
    id: "C01",
    name: "Downtown District",
    type: "Commercial",
    x: 735,
    y: 280,
    capacity: "55 MW",
    load: "42.1 MW",
    status: "Healthy",
  },
  {
    id: "S03",
    name: "East Substation",
    type: "Substation",
    x: 750,
    y: 460,
    capacity: "60 MVA",
    load: "91%",
    status: "Attention",
  },
  {
    id: "I01",
    name: "East Industrial Park",
    type: "Industrial",
    x: 920,
    y: 380,
    capacity: "65 MW",
    load: "51.7 MW",
    status: "Attention",
  },
  {
    id: "G02",
    name: "West Solar Farm",
    type: "Solar",
    x: 165,
    y: 435,
    capacity: "45 MW",
    load: "28.3 MW",
    status: "Healthy",
  },
  {
    id: "S04",
    name: "West Substation",
    type: "Substation",
    x: 340,
    y: 480,
    capacity: "70 MVA",
    load: "62%",
    status: "Healthy",
  },
  {
    id: "R02",
    name: "Greenfield Homes",
    type: "Residential",
    x: 495,
    y: 595,
    capacity: "28 MW",
    load: "18.6 MW",
    status: "Healthy",
  },
  {
    id: "B01",
    name: "Central Battery",
    type: "Battery",
    x: 345,
    y: 650,
    capacity: "20 MWh",
    load: "84% SOC",
    status: "Healthy",
  },
  {
    id: "R03",
    name: "Southlake District",
    type: "Residential",
    x: 745,
    y: 625,
    capacity: "35 MW",
    load: "24.8 MW",
    status: "Healthy",
  },
];
export const gridEdges = [
  [0, 1],
  [1, 2],
  [1, 3],
  [3, 4],
  [4, 5],
  [5, 6],
  [3, 5],
  [7, 8],
  [8, 3],
  [8, 9],
  [8, 10],
  [9, 11],
  [5, 11],
  [1, 8],
];
export const voltageData = ["N-01", "N-02", "N-03", "N-04", "N-05", "N-06", "N-07", "N-08"].map(
  (node, i) => ({
    node,
    baseline: [1.01, 1, 0.99, 1.01, 0.98, 0.99, 1, 0.98][i],
    scenario: [1, 0.99, 0.97, 0.98, 0.95, 0.96, 0.97, 0.95][i],
  }),
);
export const loadingData = ["North", "Central", "East", "West", "South"].map((node, i) => ({
  node,
  baseline: [64, 78, 71, 62, 58][i],
  scenario: [78, 89, 96, 73, 70][i],
}));
export const historyData = [
  { month: "Jun", usage: 912, bill: 164 },
  { month: "Jul", usage: 984, bill: 177 },
  { month: "Aug", usage: 1032, bill: 186 },
  { month: "Sep", usage: 946, bill: 170 },
  { month: "Oct", usage: 927, bill: 167 },
  { month: "Nov", usage: 814, bill: 146 },
];
export const reportData = [
  {
    name: "Network health assessment",
    date: "Nov 26, 2026",
    type: "System overview",
    status: "Ready",
  },
  {
    name: "November peak demand analysis",
    date: "Nov 24, 2026",
    type: "Load analysis",
    status: "Ready",
  },
  {
    name: "Renewable integration review",
    date: "Nov 21, 2026",
    type: "Generation mix",
    status: "Ready",
  },
  {
    name: "East corridor capacity audit",
    date: "Nov 18, 2026",
    type: "Asset assessment",
    status: "Review",
  },
];
