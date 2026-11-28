import { useState } from "react";
import { Link } from "@tanstack/react-router";
import {
  Activity,
  DollarSign,
  Leaf,
  Plus,
  ScanLine,
  Target,
  Zap,
} from "lucide-react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Button } from "@/components/ui/button";
import { AppShell, Metric, PageHeading, PanelTitle } from "./shared";
import { useWorkspace } from "./workspace-store";
import { EntryDialog } from "./entry-dialog";
import { EmptyState, EntriesList, EntryActions } from "./user-entries";
import type { WorkspaceEntry } from "@/data/workspace";
import { ApplianceUsageHistory, ApplianceUsageTracker } from "./appliance-usage";
export function ConsumerOverview() {
  const { state, appliancesLoading } = useWorkspace();
  const appliances = state.entries.filter((e) => e.kind === "appliance");
  const usage = state.entries.filter((e) => e.kind === "usage");
  const latest = usage.at(-1);
  const [add, setAdd] = useState(false);
  return (
    <AppShell mode="consumer" title="Overview">
      <div className="page-content">
        <PageHeading
          title="Your household"
          description="Your appliances and energy records, in one place."
          action={
            <Button onClick={() => setAdd(true)} disabled={appliancesLoading}>
              <Plus />
              Add appliance
            </Button>
          }
        />
        <div className="metric-grid">
          <Metric
            label="Appliances"
            value={appliancesLoading ? "—" : String(appliances.length)}
            foot="Saved to your account"
            icon={ScanLine}
          />
          <Metric
            label="Latest consumption"
            value={latest?.fields["consumption"] ?? "—"}
            unit="kWh"
            foot={latest?.name ?? "No usage records"}
            icon={Zap}
          />
          <Metric
            label="Latest bill"
            value={latest?.fields["bill"] ? `$${latest.fields["bill"]}` : "—"}
            foot={latest?.name ?? "No bill entered"}
            icon={DollarSign}
          />
          <Metric
            label="Savings opportunities"
            value={String(state.entries.filter((e) => e.kind === "saving").length)}
            foot="Your saved opportunities"
            icon={Leaf}
          />
        </div>
        <ApplianceUsageTracker />
        <div className="flex gap-4 mt-8 flex-wrap">
          <Button variant="outline" asChild>
            <Link to="/consumer/history">
              <Activity />
              Add energy records
            </Link>
          </Button>
          <Button variant="outline" asChild>
            <Link to="/consumer/goals">
              <Target />
              Set a goal
            </Link>
          </Button>
        </div>
      </div>
      {add && <EntryDialog kind="appliance" onClose={() => setAdd(false)} />}
    </AppShell>
  );
}
export function AppliancePage() {
  const { state, appliancesLoading, applianceSyncError, retryAppliances } = useWorkspace();
  const [query, setQuery] = useState("");
  const [dialog, setDialog] = useState<"new" | WorkspaceEntry | null>(null);
  const appliances = state.entries.filter((e) => e.kind === "appliance");
  const filtered = appliances.filter((e) => e.name.toLowerCase().includes(query.toLowerCase()));
  return (
    <AppShell mode="consumer" title="My Appliances">
      <div className="page-content">
        <PageHeading
          title="My appliances"
          description="Keep track of the appliances in your home. Your inventory is saved to your account."
          action={
            <Button onClick={() => setDialog("new")} disabled={appliancesLoading}>
              <Plus />
              Add appliance
            </Button>
          }
        />
        {applianceSyncError && (
          <div role="alert" className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-md border border-destructive p-4">
            <p className="text-sm text-destructive">{applianceSyncError}</p>
            <Button variant="outline" size="sm" onClick={retryAppliances}>Try again</Button>
          </div>
        )}
        {appliancesLoading ? (
          <EmptyState
            icon={ScanLine}
            title="Loading your appliances"
            description="Retrieving the inventory saved to your account."
          />
        ) : appliances.length === 0 ? (
          <EmptyState
            icon={ScanLine}
            title="No appliances yet"
            description="Add an appliance with its name and any details you have. It will be available when you sign in on another device."
            action={
              <Button onClick={() => setDialog("new")}>
                <Plus />
                Add appliance
              </Button>
            }
          />
        ) : (
          <section className="panel">
            <PanelTitle
              title={`Appliances (${appliances.length})`}
              action={
                <input
                  aria-label="Search appliances"
                  placeholder="Search appliances"
                  className="w-40 text-xs"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
              }
            />
            <div className="table-scroll">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>APPLIANCE</th>
                    <th>RATED POWER</th>
                    <th>MONTHLY USAGE</th>
                    <th>ROOM</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((a) => (
                    <tr key={a.id}>
                      <td>
                        {a.name}
                        <small className="block text-muted-foreground mt-1">
                          {a.fields["manufacturer"] || a.fields["category"]}
                        </small>
                      </td>
                      <td>{a.fields["power"] ? `${a.fields["power"]} W` : "—"}</td>
                      <td>
                        {a.fields["usage"] ? `${a.fields["usage"]} kWh` : "—"}
                        {a.fields["usageBasis"] && <small className="block text-muted-foreground mt-1">Catalog or photo-based estimate</small>}
                      </td>
                      <td>{a.fields["location"] || "—"}</td>
                      <td>
                        <EntryActions entry={a} onEdit={setDialog} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {filtered.length === 0 && (
                <p className="text-center text-muted-foreground py-10">No matching appliances.</p>
              )}
            </div>
          </section>
        )}
      </div>
      {dialog && (
        <EntryDialog
          kind="appliance"
          {...(dialog === "new" ? {} : { entry: dialog })}
          onClose={() => setDialog(null)}
        />
      )}
    </AppShell>
  );
}
export function BreakdownPage() {
  const { state } = useWorkspace();
  const [add, setAdd] = useState(false);
  const appliances = state.entries.filter((e) => e.kind === "appliance");
  return (
    <AppShell mode="consumer" title="Energy Breakdown">
      <div className="page-content">
        <PageHeading
          title="Energy breakdown"
          description="Entered consumption values and label-based estimates for your appliances."
          action={
            <Button onClick={() => setAdd(true)}>
              <Plus />
              Add appliance
            </Button>
          }
        />
        {appliances.length === 0 ? (
          <EmptyState
            icon={Zap}
            title="No appliance consumption yet"
            description="Your breakdown starts with the appliances you add."
          />
        ) : (
          <section className="panel">
            <PanelTitle
              title="Appliance consumption"
              description="Monthly values · Catalog and photo ratings are estimates, not measured usage"
            />
            {appliances.map((a) => (
              <div className="analysis-metric" key={a.id}>
                <span>{a.name}</span>
                <strong>{a.fields["usage"] ? `${a.fields["usage"]} kWh` : "Not entered"}</strong>
              </div>
            ))}
          </section>
        )}
      </div>
      {add && <EntryDialog kind="appliance" onClose={() => setAdd(false)} />}
    </AppShell>
  );
}
export function SavingsPage() {
  return (
    <AppShell mode="consumer" title="Savings Opportunities">
      <div className="page-content">
        <PageHeading
          title="Savings opportunities"
          description="Keep your own ideas for reducing electricity use."
        />
        <EntriesList
          kind="saving"
          icon={Leaf}
          title="Your opportunities"
          description="No automatic recommendations or estimates."
        />
      </div>
    </AppShell>
  );
}
export function GoalsPage() {
  return (
    <AppShell mode="consumer" title="Goals">
      <div className="page-content">
        <PageHeading
          title="Your goals"
          description="Set the targets that matter to your household."
        />
        <EntriesList
          kind="goal"
          icon={Target}
          title="Household goals"
          description="Your own targets and notes."
        />
      </div>
    </AppShell>
  );
}
export function HistoryPage() {
  const { state } = useWorkspace();
  const usage = state.entries.filter((e) => e.kind === "usage");
  return (
    <AppShell mode="consumer" title="Usage History">
      <div className="page-content">
        <PageHeading
          title="Usage history"
          description="Keep a record of your electricity consumption and bills."
        />
        <ApplianceUsageHistory />
        {usage.length > 0 && (
          <section className="panel mb-7">
            <PanelTitle title="Recorded consumption" description="Values entered by you · kWh" />
            <div className="chart-wrap">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={usage.map((e) => ({
                    period: e.name,
                    consumption: Number(e.fields["consumption"]),
                  }))}
                  margin={{ left: -10, right: 20 }}
                >
                  <CartesianGrid stroke="var(--border)" vertical={false} />
                  <XAxis
                    dataKey="period"
                    tick={{ fill: "var(--muted-foreground)", fontSize: 10 }}
                  />
                  <YAxis tick={{ fill: "var(--muted-foreground)", fontSize: 10 }} />
                  <Tooltip
                    contentStyle={{
                      background: "var(--card)",
                      border: "1px solid var(--border)",
                      color: "var(--foreground)",
                    }}
                  />
                  <Area
                    dataKey="consumption"
                    name="Consumption (kWh)"
                    isAnimationActive={false}
                    stroke="var(--success)"
                    fill="var(--accent)"
                    strokeWidth={2}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </section>
        )}
        <EntriesList
          kind="usage"
          icon={Activity}
          title="Energy records"
          description="Record a period, consumption and bill amount."
        />
      </div>
    </AppShell>
  );
}
