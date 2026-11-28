import {
  AreaChart,
  Area,
  BarChart,
  Bar,
  CartesianGrid,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  LineChart,
  Line,
  PieChart,
  Pie,
  Cell,
} from "recharts";
import {
  appliances,
  usageData,
  weeklyUsage,
  historyData,
  voltageData,
  loadingData,
} from "@/data/gridwise";
const tooltipStyle = {
  background: "var(--card)",
  border: "1px solid var(--border)",
  borderRadius: 6,
  color: "var(--foreground)",
  fontSize: 11,
};
const axis = { fontSize: 9, fill: "var(--muted-foreground)" };
export function UsageChart({
  period = "daily",
  history = false,
}: {
  period?: string;
  history?: boolean;
}) {
  return (
    <div className="chart-wrap">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart
          data={history ? historyData : period === "weekly" ? weeklyUsage : usageData}
          margin={{ top: 12, right: 8, left: -23, bottom: 0 }}
        >
          <defs>
            <linearGradient id="usage-fill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--primary)" stopOpacity={0.25} />
              <stop offset="100%" stopColor="var(--primary)" stopOpacity={0.01} />
            </linearGradient>
          </defs>
          <CartesianGrid stroke="var(--border)" vertical={false} strokeDasharray="3 4" />
          <XAxis
            dataKey={history ? "month" : "day"}
            tick={axis}
            axisLine={false}
            tickLine={false}
            interval={history || period === "weekly" ? 0 : 4}
            dy={10}
          />
          <YAxis tick={axis} axisLine={false} tickLine={false} />
          <Tooltip contentStyle={tooltipStyle} />
          {!history && (
            <Area
              isAnimationActive={false}
              dataKey="previous"
              name="Previous month (kWh)"
              stroke="var(--border)"
              strokeDasharray="4 4"
              fill="transparent"
            />
          )}
          <Area
            isAnimationActive={false}
            type="monotone"
            dataKey="usage"
            name="Energy use (kWh)"
            stroke="var(--success)"
            strokeWidth={2.5}
            fill="url(#usage-fill)"
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
export function ApplianceDonut() {
  return (
    <div className="donut-wrap">
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie
            isAnimationActive={false}
            data={appliances}
            dataKey="usage"
            innerRadius={57}
            outerRadius={75}
            paddingAngle={4}
            stroke="none"
          >
            {appliances.map((a) => (
              <Cell key={a.name} fill={a.color} />
            ))}
          </Pie>
          <Tooltip contentStyle={tooltipStyle} />
        </PieChart>
      </ResponsiveContainer>
      <div className="donut-center">
        <strong>814</strong>
        <span>kWh this month</span>
      </div>
    </div>
  );
}
export function VoltageChart() {
  return (
    <div className="chart-wrap">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={voltageData} margin={{ top: 10, right: 10, left: -15, bottom: 0 }}>
          <CartesianGrid stroke="var(--border)" vertical={false} />
          <XAxis dataKey="node" tick={axis} axisLine={false} tickLine={false} />
          <YAxis domain={[0.9, 1.05]} tick={axis} axisLine={false} tickLine={false} />
          <Tooltip contentStyle={tooltipStyle} />
          <Line
            isAnimationActive={false}
            dataKey="baseline"
            name="Baseline (p.u.)"
            stroke="var(--muted-foreground)"
            strokeDasharray="4 4"
            dot={false}
          />
          <Line
            isAnimationActive={false}
            dataKey="scenario"
            name="Scenario (p.u.)"
            stroke="var(--primary)"
            strokeWidth={2}
            dot={{ r: 3, fill: "var(--primary)" }}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
export function LoadingChart() {
  return (
    <div className="chart-wrap">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={loadingData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
          <CartesianGrid stroke="var(--border)" vertical={false} />
          <XAxis dataKey="node" tick={axis} axisLine={false} tickLine={false} />
          <YAxis tick={axis} axisLine={false} tickLine={false} />
          <Tooltip contentStyle={tooltipStyle} />
          <Bar
            isAnimationActive={false}
            dataKey="baseline"
            name="Baseline (%)"
            fill="var(--muted-foreground)"
            radius={[3, 3, 0, 0]}
          />
          <Bar
            isAnimationActive={false}
            dataKey="scenario"
            name="Scenario (%)"
            fill="var(--primary)"
            radius={[3, 3, 0, 0]}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
