import { useEffect, useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import {
  Activity,
  ArrowRight,
  Check,
  ChevronDown,
  Clock3,
  DollarSign,
  Leaf,
  Lightbulb,
  LoaderCircle,
  Plus,
  ScanLine,
  Target,
  Zap,
} from "lucide-react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { AppShell, Metric, PageHeading, PanelTitle } from "./shared";
import { useConsumerTheme } from "./consumer-theme";
import { useAppMode, useStandaloneMobileMode, useLandscape } from "./app-mode";
import { useAuth } from "./auth-store";
import { useWorkspace } from "./workspace-store";
import { EntryDialog } from "./entry-dialog";
import { EmptyState, EntriesList, EntryActions } from "./user-entries";
import { applianceRoom, MAX_AI_GOALS_PER_DAY, type WorkspaceEntry } from "@/data/workspace";
import { getAppliancePreset } from "@/data/appliance-presets";
import { ApplianceEstimateHistory, ApplianceUsageHistory } from "./appliance-usage";
import { ApplianceUsageCheckin } from "./appliance-usage-checkin";
import { ratedWatts } from "@/data/appliance-usage";
import {
  applianceRatedPowerSource,
  isEstimatedRatedPower,
  ratedPowerSourceLabel,
} from "@/data/appliance-rated-power";
import { operatingAssumption } from "@/data/appliance-assumptions";
import {
  compareApplianceUsage,
  MAX_USAGE_HISTORY_CHARS,
  parseUsageHistory,
} from "@/data/appliance-usage-history";
import {
  applianceMonthlyKwh,
  applianceNeedsUsage,
  energySourceLabel,
  energySourceSummary,
  formatKwh,
  totalMonthlyKwh,
  type ApplianceEnergy,
} from "@/data/appliance-usage-estimate";
import {
  electricityRateDetails,
  hasUsableSavingsEstimate,
  goalEntryFromSuggestion,
  type SavingsSuggestion,
} from "@/data/savings-suggestions";
import { getSavingsSuggestions } from "@/lib/savings-suggestions.functions";
import { APPLIANCE_COLOR_PALETTE, getPersistentApplianceColors } from "@/data/appliance-colors";

const SAVINGS_APPLIANCE_FIELD_KEYS = [
  "category",
  "power",
  "ratedPowerSource",
  "averagePowerW",
  "dutyCyclePercent",
  "usage",
  "usageBasis",
  "usageMode",
  "usageFrequency",
  "usageTimesPerPeriod",
  "usageHoursPerUse",
  "usageDurationUnit",
  "usageEnergyPerCycleKwh",
  "usageHistory",
  "room",
  "customRoom",
] as const;

function sanitizeSavingsAppliancePayload(appliance: WorkspaceEntry) {
  const fields: Record<string, string> = {};
  for (const key of SAVINGS_APPLIANCE_FIELD_KEYS) {
    const value = appliance.fields[key];
    if (typeof value === "string" && value.trim()) {
      if (key === "usageHistory") {
        const trimmed = value.trim();
        if (trimmed.length <= MAX_USAGE_HISTORY_CHARS) fields[key] = trimmed;
      } else {
        fields[key] = value.slice(0, 200);
      }
    }
  }
  return {
    id: appliance.id,
    kind: "appliance" as const,
    name: appliance.name.slice(0, 120),
    fields,
  };
}
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

function applianceBreakdownColors(applianceIds: string[]): Map<string, string> {
  return new Map(Object.entries(getPersistentApplianceColors(applianceIds)));
}

function sharePercent(value: number, total: number): number {
  return total > 0 ? (value / total) * 100 : 0;
}

function formatSavingsCost(value: number): string {
  return value > 0 && value < 0.01 ? "<$0.01" : `$${value.toFixed(2)}`;
}

function formatSavingsKwh(value: number): string {
  return value > 0 && value < 0.01 ? "<0.01" : formatKwh(value);
}

function capitalize(text: string): string {
  if (!text) return text;
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function usageComparisonLabel(entry: WorkspaceEntry): string | null {
  const comparison = compareApplianceUsage(entry);
  if (comparison.previousKwh === null || comparison.deltaPercent === null) return null;
  if (Math.abs(comparison.deltaPercent) < 0.5) return "Same as previous saved estimate";
  return `${comparison.deltaPercent > 0 ? "+" : ""}${comparison.deltaPercent.toFixed(0)}% vs previous saved estimate`;
}

export function ConsumerOverview() {
  const mobileStandalone = useStandaloneMobileMode();
  const landscape = useLandscape();
  const { profile } = useAuth();
  const { state, appliancesLoading } = useWorkspace();
  const { dialogClassName: consumerDialogClass } = useConsumerTheme();
  const [add, setAdd] = useState(false);
  const [checkin, setCheckin] = useState<WorkspaceEntry | null>(null);
  const [chartOpen, setChartOpen] = useState(false);
  const [selectedApplianceId, setSelectedApplianceId] = useState<string | null>(null);
  const [todayLabel, setTodayLabel] = useState("");
  useEffect(() => {
    setTodayLabel(
      new Intl.DateTimeFormat(undefined, { weekday: "long", month: "long", day: "numeric" }).format(
        new Date(),
      ),
    );
  }, []);
  const appliances = useMemo(
    () => state.entries.filter((entry) => entry.kind === "appliance"),
    [state.entries],
  );
  const estimated = appliances.filter((appliance) => applianceMonthlyKwh(appliance) !== null);
  const overviewApplianceColors = useMemo(
    () => applianceBreakdownColors(appliances.map((appliance) => appliance.id)),
    [appliances],
  );
  const applianceSlices = estimated.map((appliance) => ({
    id: appliance.id,
    name: appliance.name,
    kwh: applianceMonthlyKwh(appliance)?.kwh ?? 0,
  }));
  const missing = appliances.length - estimated.length;
  const total = totalMonthlyKwh(appliances);
  const selected =
    applianceSlices.find((appliance) => appliance.id === selectedApplianceId) ?? applianceSlices[0];
  const displayAppliances = appliances.slice(0, 5);
  const goals = state.entries.filter((entry) => entry.kind === "goal");
  const rate = electricityRateDetails(state.entries);
  const monthlyCostEstimate = rate.rate > 0 ? total * rate.rate : null;
  const chartDialog = (
    <Dialog open={chartOpen} onOpenChange={setChartOpen}>
      <DialogContent
        className={`energy-chart-dialog max-w-4xl overflow-y-auto ${consumerDialogClass}${mobileStandalone ? " mobile-consumer-dialog left-0 top-0 translate-x-0 translate-y-0" : ""}`}
      >
        <DialogHeader>
          <DialogTitle>Energy by appliance</DialogTitle>
          <DialogDescription>
            Estimated monthly use by individual appliance. Select a slice or appliance to view its
            share.
          </DialogDescription>
        </DialogHeader>
        {applianceSlices.length === 0 ? (
          <p className="py-8 text-sm text-muted-foreground">
            No usable monthly energy estimates are available.
          </p>
        ) : (
          <div className="energy-chart-layout grid min-w-0 gap-5 md:grid-cols-[minmax(250px,0.9fr)_minmax(0,1.1fr)] md:items-center">
            <div className="expanded-chart-wrap">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={applianceSlices}
                    dataKey="kwh"
                    nameKey="name"
                    innerRadius="48%"
                    outerRadius="75%"
                    paddingAngle={2}
                    stroke="none"
                    isAnimationActive={false}
                    onClick={(data) => setSelectedApplianceId(String(data.id))}
                  >
                    {applianceSlices.map((appliance) => (
                      <Cell
                        key={appliance.id}
                        fill={
                          appliance.id === selected?.id
                            ? (overviewApplianceColors.get(appliance.id) ??
                              APPLIANCE_COLOR_PALETTE[0])
                            : "#34363E"
                        }
                        className="cursor-pointer"
                      />
                    ))}
                  </Pie>
                  <Tooltip formatter={(value) => `${formatKwh(Number(value))} kWh`} />
                </PieChart>
              </ResponsiveContainer>
              <div className="donut-center">
                <strong>{formatKwh(total)}</strong>
                <span>estimated kWh/mo</span>
              </div>
            </div>
            <div className="min-w-0">
              <p className="mb-3 text-xs text-muted-foreground">Choose an appliance</p>
              <div className="space-y-2">
                {applianceSlices.map((appliance) => {
                  const share = sharePercent(appliance.kwh, total);
                  const active = appliance.id === selected?.id;
                  return (
                    <button
                      key={appliance.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setSelectedApplianceId(appliance.id)}
                      className={`flex w-full items-center justify-between gap-3 rounded-md border p-3 text-left transition-colors ${active ? "border-primary bg-accent" : "border-border hover:bg-muted"}`}
                    >
                      <span className="min-w-0">
                        <span className="block truncate text-sm">{appliance.name}</span>
                        <span className="mt-1 block text-xs text-muted-foreground">
                          {formatKwh(appliance.kwh)} kWh · {share.toFixed(1)}%
                        </span>
                      </span>
                      <i
                        className="h-3 w-3 shrink-0 rounded-full"
                        style={{
                          background: active
                            ? (overviewApplianceColors.get(appliance.id) ??
                              APPLIANCE_COLOR_PALETTE[0])
                            : "#34363E",
                        }}
                      />
                    </button>
                  );
                })}
              </div>
              {selected && (
                <div className="mt-4 rounded-md bg-muted/50 p-4" aria-live="polite">
                  <p className="text-xs text-muted-foreground">Selected appliance</p>
                  <p className="mt-1 break-words text-base font-medium">{selected.name}</p>
                  <p className="mt-3 text-sm">
                    {formatKwh(selected.kwh)} kWh/month ·{" "}
                    {sharePercent(selected.kwh, total).toFixed(1)}% of total estimated use
                  </p>
                  <p className="mt-2 text-[10px] text-muted-foreground">
                    Estimate based on saved appliance usage data
                  </p>
                </div>
              )}
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
  if (mobileStandalone) {
    if (appliancesLoading) {
      return (
        <AppShell mode="consumer" title="Overview">
          <main
            className="page-content mobile-overview mobile-overview-loading"
            aria-busy="true"
            aria-label="Loading saved home energy"
          >
            <div className="mobile-loading-line" />
            <div className="mobile-loading-line mobile-loading-title" />
            <div className="mobile-loading-line mobile-loading-subtitle" />
            <section className="mobile-hero-energy mobile-loading-hero" />
            <section className="mobile-card mobile-loading-card">
              <div className="mobile-loading-line" />
              <div className="mobile-loading-chart" />
            </section>
          </main>
        </AppShell>
      );
    }
    if (landscape) {
      return (
        <AppShell mode="consumer" title="Overview">
          <main className="page-content app-overview">
            <PageHeading
              title="Overview"
              description="A quick look at your home's estimated energy use, appliances, and goals."
              action={
                <Button onClick={() => setAdd(true)} disabled={appliancesLoading}>
                  <Plus />
                  Add appliance
                </Button>
              }
            />
            <div className="app-overview-metrics grid gap-14">
              <Metric
                label="Estimated monthly"
                value={formatKwh(total)}
                unit="kWh"
                foot={
                  monthlyCostEstimate !== null
                    ? `About $${monthlyCostEstimate.toFixed(2)}/mo · ${rate.source}`
                    : "From your usage patterns"
                }
                icon={Zap}
              />
              <Metric
                label="Appliances counted"
                value={`${estimated.length}/${appliances.length}`}
                foot="With a monthly estimate"
                icon={ScanLine}
              />
              <Metric
                label="Needs an estimate"
                value={String(missing)}
                foot="Add rated power or monthly use"
                icon={Activity}
              />
            </div>
            <div className="app-overview-columns grid gap-16 lg:grid-cols-2">
              <section className="panel min-w-0">
                <PanelTitle
                  title="Appliances"
                  description={`${appliances.length} in your home`}
                  action={
                    <Button asChild size="sm" variant="outline">
                      <Link to="/consumer/appliances">
                        View all <ArrowRight size={14} />
                      </Link>
                    </Button>
                  }
                />
                {appliances.length === 0 ? (
                  <EmptyState
                    icon={ScanLine}
                    title="No appliances yet"
                    description="Add an appliance to start tracking your home energy."
                    action={
                      <Button onClick={() => setAdd(true)}>
                        <Plus />
                        Add appliance
                      </Button>
                    }
                  />
                ) : (
                  <div className="app-appliance-list divide-y divide-border">
                    {displayAppliances.map((appliance) => {
                      const energy = applianceMonthlyKwh(appliance);
                      const color =
                        overviewApplianceColors.get(appliance.id) ?? APPLIANCE_COLOR_PALETTE[0];
                      const categoryLabel = capitalize(
                        appliance.fields["category"] ||
                          applianceRoom(appliance.fields) ||
                          "Appliance",
                      );
                      return (
                        <div key={appliance.id} className="app-overview-appliance-row">
                          <i
                            style={{ background: color }}
                            className="app-color-bar"
                            aria-hidden="true"
                          />
                          <div className="min-w-0">
                            <p className="truncate text-sm">{appliance.name}</p>
                            <p className="mt-1 truncate text-xs text-muted-foreground">
                              {categoryLabel}
                            </p>
                          </div>
                          <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
                            {energy ? `${formatKwh(energy.kwh)} kWh/mo` : "Estimate needed"}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
              <section className="panel min-w-0">
                <PanelTitle
                  title="Energy by appliance"
                  description="Estimated monthly use by appliance type"
                  action={
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setChartOpen(true)}
                      disabled={applianceSlices.length === 0}
                    >
                      Expand chart
                    </Button>
                  }
                />
                {applianceSlices.length === 0 ? (
                  <p className="border-y border-dashed border-border py-8 text-sm text-muted-foreground">
                    {appliances.length
                      ? "No usable monthly estimates yet."
                      : "Add appliances with usage details to see estimated energy use."}
                  </p>
                ) : (
                  <div className="app-energy-breakdown grid gap-4 items-start lg:grid-cols-[1fr_220px]">
                    <div className="app-donut-wrap min-w-0">
                      <div style={{ height: 170, position: "relative" }}>
                        <ResponsiveContainer width="100%" height="100%">
                          <PieChart>
                            <Pie
                              data={applianceSlices}
                              dataKey="kwh"
                              nameKey="name"
                              innerRadius="48%"
                              outerRadius="75%"
                              paddingAngle={2}
                              stroke="none"
                              isAnimationActive={false}
                            >
                              {applianceSlices.map((appliance) => (
                                <Cell
                                  key={appliance.id}
                                  fill={
                                    overviewApplianceColors.get(appliance.id) ??
                                    APPLIANCE_COLOR_PALETTE[0]
                                  }
                                />
                              ))}
                              <Tooltip formatter={(value) => `${formatKwh(Number(value))} kWh`} />
                            </Pie>
                          </PieChart>
                        </ResponsiveContainer>
                        <div className="donut-center">
                          <strong>{formatKwh(total)}</strong>
                          <span>estimated kWh/mo</span>
                        </div>
                      </div>
                    </div>
                    <div className="app-breakdown-legend space-y-3">
                      {applianceSlices.map((appliance) => (
                        <div
                          key={appliance.id}
                          className="flex min-w-0 items-center justify-between gap-2 text-xs"
                        >
                          <span className="flex min-w-0 items-center gap-2">
                            <i
                              style={{
                                background:
                                  overviewApplianceColors.get(appliance.id) ??
                                  APPLIANCE_COLOR_PALETTE[0],
                              }}
                              className="h-2 w-2 shrink-0 rounded-full"
                            />
                            <span className="truncate">{appliance.name}</span>
                          </span>
                          <span className="shrink-0 tabular-nums">
                            {formatKwh(appliance.kwh)} kWh
                          </span>
                        </div>
                      ))}
                      <div className="mt-2 pt-2 border-t border-border text-xs font-medium">
                        <span>Total estimated</span>
                        <span className="tabular-nums">{formatKwh(total)} kWh</span>
                      </div>
                    </div>
                  </div>
                )}
              </section>
            </div>
            <Link className="app-review-card" to="/consumer/savings">
              <div>
                <span>Based on your saved records</span>
                <h2>Review appliance usage</h2>
                <p>Check the usage assumptions behind your monthly estimate.</p>
              </div>
              <ArrowRight size={16} />
            </Link>
          </main>
          {add && (
            <EntryDialog
              kind="appliance"
              onClose={() => setAdd(false)}
              onSaved={(entry) => {
                if (applianceNeedsUsage(entry)) setCheckin(entry);
              }}
            />
          )}
          {checkin && (
            <ApplianceUsageCheckin appliance={checkin} onClose={() => setCheckin(null)} />
          )}
          {chartDialog}
        </AppShell>
      );
    }
    return (
      <AppShell mode="consumer" title="Overview">
        <main className="page-content mobile-overview">
          <p className="mobile-date-label">{todayLabel || "Your home energy"}</p>
          <h1 className="mobile-greeting">
            Good{" "}
            {new Date().getHours() < 12
              ? "morning"
              : new Date().getHours() < 18
                ? "afternoon"
                : "evening"}
            , {profile?.displayName?.trim() || "there"}
          </h1>
          <p className="mobile-subtitle">Your estimated home energy</p>
          <section className="mobile-hero-energy">
            <div>
              <strong>{formatKwh(total)}</strong>
              <span>kWh</span>
            </div>
            <p>Estimated monthly use</p>
            {monthlyCostEstimate !== null && (
              <small>
                About ${monthlyCostEstimate.toFixed(2)} / month · {rate.source}
              </small>
            )}
            <small className="mobile-estimate-note">
              Based on saved appliance usage, not a meter reading.
            </small>
          </section>
          <section className="mobile-card">
            <div className="mobile-card-heading">
              <div>
                <h2>Where it goes</h2>
                <p>Estimated monthly appliance use</p>
              </div>
              <Button
                size="sm"
                variant="outline"
                className="min-h-11 shrink-0"
                disabled={applianceSlices.length === 0}
                onClick={() => setChartOpen(true)}
              >
                Expand chart
              </Button>
            </div>
            {applianceSlices.length ? (
              <>
                <div className="mobile-donut-row">
                  <div className="overview-chart-wrap">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={applianceSlices}
                          dataKey="kwh"
                          nameKey="name"
                          innerRadius={42}
                          outerRadius={59}
                          paddingAngle={2}
                          stroke="none"
                          isAnimationActive={false}
                        >
                          {applianceSlices.map((appliance) => (
                            <Cell
                              key={appliance.id}
                              fill={
                                overviewApplianceColors.get(appliance.id) ??
                                APPLIANCE_COLOR_PALETTE[0]
                              }
                            />
                          ))}
                        </Pie>
                        <Tooltip formatter={(value) => `${formatKwh(Number(value))} kWh`} />
                      </PieChart>
                    </ResponsiveContainer>
                    <div className="donut-center">
                      <strong>{formatKwh(total)}</strong>
                      <span>kWh/mo</span>
                    </div>
                  </div>
                  <div className="mobile-legend">
                    {applianceSlices.slice(0, 5).map((appliance) => (
                      <div key={appliance.id}>
                        <i
                          style={{
                            background:
                              overviewApplianceColors.get(appliance.id) ??
                              APPLIANCE_COLOR_PALETTE[0],
                          }}
                        />
                        <span>{appliance.name}</span>
                        <b>{formatKwh(appliance.kwh)}</b>
                      </div>
                    ))}
                  </div>
                </div>
              </>
            ) : (
              <p className="mobile-empty-copy">
                Add appliance usage details to see an estimated breakdown.
              </p>
            )}
          </section>
          <Link className="mobile-card mobile-opportunity" to="/consumer/savings">
            <div>
              <span>Based on your saved records</span>
              <h2>Review appliance usage</h2>
              <p>Check the usage assumptions behind your monthly estimate.</p>
            </div>
            <span className="mobile-see-why">
              See why <ArrowRight size={16} />
            </span>
          </Link>
          {goals.length > 0 && (
            <section className="mobile-card">
              <div className="mobile-card-heading">
                <h2>Goal progress</h2>
                <Link to="/consumer/goals">See all</Link>
              </div>
              {goals.slice(0, 1).map((goal) => (
                <div className="mobile-goal-preview" key={goal.id}>
                  <strong>{goal.name}</strong>
                  <span>{goal.fields["status"] || "Active"}</span>
                  <p>
                    {goal.fields["monthlyKwh"]
                      ? `Estimated target: ${goal.fields["monthlyKwh"]} kWh/month`
                      : "No measured progress recorded yet."}
                  </p>
                </div>
              ))}
            </section>
          )}
        </main>
        {add && (
          <EntryDialog
            kind="appliance"
            onClose={() => setAdd(false)}
            onSaved={(entry) => {
              if (applianceNeedsUsage(entry)) setCheckin(entry);
            }}
          />
        )}
        {checkin && <ApplianceUsageCheckin appliance={checkin} onClose={() => setCheckin(null)} />}
        {chartDialog}
      </AppShell>
    );
  }
  return (
    <AppShell mode="consumer" title="Overview">
      <div className="page-content">
        {mobileStandalone && (
          <div className="mobile-overview-greeting">
            <p>{todayLabel}</p>
            <h1>
              Good{" "}
              {new Date().getHours() < 12
                ? "morning"
                : new Date().getHours() < 18
                  ? "afternoon"
                  : "evening"}
              , {profile?.displayName?.trim() || "there"}
            </h1>
            <span>Here’s your home energy at a glance.</span>
          </div>
        )}
        <PageHeading
          title="Overview"
          description="A quick look at your home’s estimated energy use, appliances, and goals."
          action={
            <Button onClick={() => setAdd(true)} disabled={appliancesLoading}>
              <Plus />
              Add appliance
            </Button>
          }
        />
        {mobileStandalone && monthlyCostEstimate !== null && (
          <section className="mobile-cost-estimate" aria-label="Estimated monthly electricity cost">
            <span>Estimated monthly cost</span>
            <strong>${monthlyCostEstimate.toFixed(2)}</strong>
            <small>Based on {rate.source} · estimates only</small>
          </section>
        )}
        <div className="grid grid-cols-1 gap-4 mb-7 sm:grid-cols-3">
          <Metric
            label="Estimated monthly"
            value={formatKwh(total)}
            unit="kWh"
            foot="From your usage patterns"
            icon={Zap}
          />
          <Metric
            label="Appliances counted"
            value={`${estimated.length}/${appliances.length}`}
            foot="With a monthly estimate"
            icon={ScanLine}
          />
          <Metric
            label="Needs an estimate"
            value={String(missing)}
            foot="Add rated power or monthly use"
            icon={Activity}
          />
        </div>
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
          <section className="panel min-w-0">
            <PanelTitle
              title="Appliances"
              description={`${appliances.length} in your home`}
              action={
                <Button asChild size="sm" variant="outline">
                  <Link to="/consumer/home-energy" hash="appliances">
                    View all
                  </Link>
                </Button>
              }
            />
            {appliances.length === 0 ? (
              <EmptyState
                icon={ScanLine}
                title="No appliances yet"
                description="Add an appliance to start tracking your home energy."
                action={
                  <Button onClick={() => setAdd(true)}>
                    <Plus />
                    Add appliance
                  </Button>
                }
              />
            ) : (
              <div className="divide-y divide-border">
                {displayAppliances.map((appliance) => (
                  <div key={appliance.id} className="flex items-center justify-between gap-3 py-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm">{appliance.name}</p>
                      <p className="mt-1 truncate text-xs text-muted-foreground">
                        {appliance.fields["category"] ||
                          applianceRoom(appliance.fields) ||
                          "Appliance"}
                      </p>
                    </div>
                    <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
                      {applianceMonthlyKwh(appliance)
                        ? `${formatKwh(applianceMonthlyKwh(appliance)!.kwh)} kWh/mo`
                        : "Estimate needed"}
                    </span>
                  </div>
                ))}
                {appliances.length > displayAppliances.length && (
                  <p className="pt-3 text-xs text-muted-foreground">
                    And {appliances.length - displayAppliances.length} more
                  </p>
                )}
              </div>
            )}
          </section>
          <section className="panel min-w-0">
            <PanelTitle
              title="Energy by appliance"
              description="Estimated monthly use by appliance type"
              action={
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setChartOpen(true)}
                  disabled={applianceSlices.length === 0}
                >
                  Expand chart
                </Button>
              }
            />
            {applianceSlices.length === 0 ? (
              <p className="border-y border-dashed border-border py-8 text-sm text-muted-foreground">
                {appliances.length
                  ? "No usable monthly estimates yet."
                  : "Add appliances with usage details to see estimated energy use."}
              </p>
            ) : (
              <>
                <div className="overview-chart-wrap">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={applianceSlices}
                        dataKey="kwh"
                        nameKey="name"
                        innerRadius={48}
                        outerRadius={72}
                        paddingAngle={2}
                        stroke="none"
                        isAnimationActive={false}
                      >
                        {applianceSlices.map((appliance) => (
                          <Cell
                            key={appliance.id}
                            fill={
                              overviewApplianceColors.get(appliance.id) ??
                              APPLIANCE_COLOR_PALETTE[0]
                            }
                          />
                        ))}
                      </Pie>
                      <Tooltip formatter={(value) => `${formatKwh(Number(value))} kWh`} />
                    </PieChart>
                  </ResponsiveContainer>
                  <div className="donut-center">
                    <strong>{formatKwh(total)}</strong>
                    <span>estimated kWh/mo</span>
                  </div>
                </div>
                <p className="mt-2 text-center text-[10px] text-muted-foreground">
                  Estimates from your usage patterns and saved appliance data
                </p>
                <div className="mt-3 space-y-2">
                  {applianceSlices.slice(0, 4).map((appliance) => (
                    <div
                      key={appliance.id}
                      className="flex items-center justify-between gap-2 text-xs"
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        <i
                          className="h-2 w-2 shrink-0 rounded-full"
                          style={{
                            background:
                              overviewApplianceColors.get(appliance.id) ??
                              APPLIANCE_COLOR_PALETTE[0],
                          }}
                        />
                        <span className="truncate">{appliance.name}</span>
                      </span>
                      <span className="shrink-0 tabular-nums">{formatKwh(appliance.kwh)} kWh</span>
                    </div>
                  ))}
                </div>
              </>
            )}
          </section>
          <section className="panel min-w-0">
            <PanelTitle
              title="Goals"
              description="Progress on your saved goals"
              action={
                <Button asChild size="sm" variant="outline">
                  <Link to="/consumer/home-energy" hash="goals">
                    See all
                  </Link>
                </Button>
              }
            />
            {goals.length === 0 ? (
              <EmptyState
                icon={Target}
                title="No goals yet"
                description="Save a savings opportunity to track it here."
                action={
                  <Button asChild variant="outline">
                    <Link to="/consumer/home-energy" hash="savings">
                      Explore savings
                    </Link>
                  </Button>
                }
              />
            ) : (
              <div className="space-y-3">
                {goals.slice(0, 2).map((goal) => {
                  const monthlyKwh = Number(goal.fields["monthlyKwh"]);
                  const monthlyCost = Number(goal.fields["monthlyCost"]);
                  const hasKwh = Number.isFinite(monthlyKwh) && monthlyKwh > 0;
                  const hasCost = Number.isFinite(monthlyCost) && monthlyCost > 0;
                  return (
                    <article key={goal.id} className="rounded-lg border border-border p-3">
                      <div className="flex items-start justify-between gap-2">
                        <p className="min-w-0 break-words text-sm">{goal.name}</p>
                        <span
                          className={
                            (goal.fields["status"] ?? "Active") === "Achieved"
                              ? "badge good"
                              : "badge"
                          }
                        >
                          {goal.fields["status"] ?? "Active"}
                        </span>
                      </div>
                      {(hasKwh || hasCost) && (
                        <p className="mt-2 text-xs text-muted-foreground">
                          {hasKwh ? `Est. ${formatSavingsKwh(monthlyKwh)} kWh/mo` : ""}
                          {hasKwh && hasCost ? " · " : ""}
                          {hasCost ? `${formatSavingsCost(monthlyCost)}/mo` : ""}
                        </p>
                      )}
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      </div>
      {add && (
        <EntryDialog
          kind="appliance"
          onClose={() => setAdd(false)}
          onSaved={(entry) => {
            if (applianceNeedsUsage(entry)) setCheckin(entry);
          }}
        />
      )}
      {checkin && <ApplianceUsageCheckin appliance={checkin} onClose={() => setCheckin(null)} />}
      {chartDialog}
    </AppShell>
  );
}

export function HomeEnergyPage() {
  return (
    <AppShell mode="consumer" title="Home Energy">
      <div className="page-content">
        <PageHeading
          title="Home Energy"
          description="Manage your appliances, savings opportunities, and goals."
        />
        <div className="space-y-7">
          <AppliancePage embedded />
          <SavingsPage embedded />
          <GoalsPage embedded />
        </div>
      </div>
    </AppShell>
  );
}

export function AppliancePage({ embedded = false }: { embedded?: boolean }) {
  const mobileStandalone = useStandaloneMobileMode();
  const landscape = useLandscape();
  const { state, appliancesLoading, applianceSyncError, retryAppliances } = useWorkspace();
  const [query, setQuery] = useState("");
  const [dialog, setDialog] = useState<"new" | WorkspaceEntry | null>(null);
  const [checkin, setCheckin] = useState<WorkspaceEntry | null>(null);
  const appliances = state.entries.filter((e) => e.kind === "appliance");
  const applianceColors = useMemo(
    () => applianceBreakdownColors(appliances.map((appliance) => appliance.id)),
    [appliances],
  );
  const applianceTotalKwh = totalMonthlyKwh(appliances);
  const electricityRate = electricityRateDetails(state.entries).rate;
  const filtered = appliances.filter((e) => e.name.toLowerCase().includes(query.toLowerCase()));
  return (
    <AppShell mode="consumer" title="My Appliances" embedded={embedded}>
      <div
        id={embedded ? "appliances" : undefined}
        className={embedded ? "scroll-mt-6" : "page-content"}
      >
        <PageHeading
          title="My appliances"
          description="Keep track of the appliances in your home. Your inventory is saved in this browser."
          action={
            !mobileStandalone || appliances.length > 0 ? (
              <Button onClick={() => setDialog("new")} disabled={appliancesLoading}>
                <Plus />
                Add appliance
              </Button>
            ) : undefined
          }
        />
        {applianceSyncError && (
          <div
            role="alert"
            className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-md border border-destructive p-4"
          >
            <p className="text-sm text-destructive">{applianceSyncError}</p>
            <Button variant="outline" size="sm" onClick={retryAppliances}>
              Try again
            </Button>
          </div>
        )}
        {appliancesLoading ? (
          <EmptyState
            icon={ScanLine}
            title="Loading your appliances"
            description="Retrieving the inventory saved in this browser."
          />
        ) : appliances.length === 0 ? (
          <EmptyState
            icon={ScanLine}
            title="No appliances yet"
            description="Add an appliance with its name and any details you have. It will remain available in this browser."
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
            {mobileStandalone && landscape ? (
              <div className="app-appliance-list">
                {filtered.map((appliance) => {
                  const energy = applianceMonthlyKwh(appliance);
                  const watts = ratedWatts(appliance);
                  const color = applianceColors.get(appliance.id) ?? APPLIANCE_COLOR_PALETTE[0];
                  return (
                    <details
                      className="app-appliance-card"
                      key={appliance.id}
                      open={appliances.indexOf(appliance) === 0}
                    >
                      <summary className="app-appliance-summary">
                        <i
                          style={{ background: color }}
                          className="app-color-bar"
                          aria-hidden="true"
                        />
                        <div className="app-appliance-summary-copy min-w-0">
                          <h2 className="text-sm font-medium">{appliance.name}</h2>
                          <p className="mt-1 text-xs text-muted-foreground">
                            {capitalize(
                              appliance.fields["category"]?.trim() ||
                                applianceRoom(appliance.fields) ||
                                "Appliance",
                            )}
                          </p>
                        </div>
                        <div className="app-appliance-summary-stats">
                          <span className="block text-sm tabular-nums">
                            {energy ? formatKwh(energy.kwh) : "—"} kWh
                          </span>
                          <span className="block text-xs text-muted-foreground">
                            {energy && electricityRate > 0
                              ? `$${(energy.kwh * electricityRate).toFixed(2)}/mo`
                              : "—"}
                          </span>
                        </div>
                        <EntryActions entry={appliance} onEdit={setDialog} />
                        <ChevronDown size={17} className="app-expand-icon" />
                      </summary>
                      <div className="app-appliance-expansion">
                        <div className="app-expansion-item">
                          <span className="text-muted-foreground">Rated power:</span>
                          <span>{watts !== null ? `${watts} W` : "Not provided"}</span>
                        </div>
                        {energy && applianceTotalKwh > 0 && (
                          <div className="app-expansion-item">
                            <span className="text-muted-foreground">Share of total:</span>
                            <span className="tabular-nums">
                              {Math.round((energy.kwh / applianceTotalKwh) * 100)}%
                            </span>
                          </div>
                        )}
                        <Button
                          variant="outline"
                          size="sm"
                          className="app-update-button"
                          onClick={() => setCheckin(appliance)}
                        >
                          <Clock3 size={15} /> Update usage
                        </Button>
                      </div>
                    </details>
                  );
                })}
                {filtered.length === 0 && (
                  <p className="pt-3 text-xs text-muted-foreground">No matching appliances.</p>
                )}
              </div>
            ) : mobileStandalone ? (
              <div className="mobile-appliance-list">
                {filtered.map((appliance) => {
                  const energy = applianceMonthlyKwh(appliance);
                  const watts = ratedWatts(appliance);
                  const assumption = operatingAssumption(appliance);
                  return (
                    <details
                      className="mobile-card mobile-appliance-card"
                      key={appliance.id}
                      open={appliances.indexOf(appliance) === 0}
                    >
                      <summary className="mobile-appliance-summary">
                        <i
                          style={{
                            background:
                              applianceColors.get(appliance.id) ?? APPLIANCE_COLOR_PALETTE[0],
                          }}
                        />
                        <div className="mobile-appliance-summary-copy">
                          <h2>{appliance.name}</h2>
                          <p>
                            {appliance.fields["category"]?.trim() ||
                              applianceRoom(appliance.fields) ||
                              "Appliance"}
                          </p>
                        </div>
                        <span className="mobile-summary-stat">
                          {energy ? `${formatKwh(energy.kwh)} kWh` : "— kWh"}
                          <small>estimated</small>
                        </span>
                        <ChevronDown size={17} className="mobile-expand-icon" />
                      </summary>
                      <div className="mobile-appliance-stats">
                        <div>
                          <strong>{energy ? formatKwh(energy.kwh) : "—"}</strong>
                          <span>est. kWh/mo</span>
                        </div>
                        <div>
                          <strong>
                            {energy && electricityRate > 0
                              ? `$${(energy.kwh * electricityRate).toFixed(2)}`
                              : "—"}
                          </strong>
                          <span>est. cost/mo</span>
                        </div>
                      </div>
                      <p className="mobile-assumption">
                        Rated power: {watts !== null ? `${watts} W` : "Not provided"} ·{" "}
                        {assumption?.label ||
                          (energy
                            ? energySourceLabel(energy.source)
                            : "Add a usage assumption to estimate energy")}
                        {energy && applianceTotalKwh > 0
                          ? ` · ${Math.round((energy.kwh / applianceTotalKwh) * 100)}% of total`
                          : ""}
                      </p>
                      <Button
                        variant="outline"
                        size="sm"
                        className="mobile-checkin-button"
                        onClick={() => setCheckin(appliance)}
                      >
                        <Clock3 size={15} /> Update usage
                      </Button>
                      <div className="mobile-appliance-actions">
                        <EntryActions entry={appliance} onEdit={setDialog} />
                      </div>
                    </details>
                  );
                })}
                {filtered.length === 0 && (
                  <p className="mobile-empty-copy">No matching appliances.</p>
                )}
              </div>
            ) : (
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
                    {filtered.map((a) => {
                      const watts = ratedWatts(a);
                      const energy = applianceMonthlyKwh(a);
                      const assumption = operatingAssumption(a);
                      const comparisonLabel = usageComparisonLabel(a);
                      const applianceType =
                        (a.fields["presetId"]
                          ? getAppliancePreset(a.fields["category"] ?? "", a.fields["presetId"])
                              ?.name
                          : undefined) || a.fields["category"]?.trim();
                      return (
                        <tr key={a.id}>
                          <td>
                            {a.name}
                            {applianceType && (
                              <small className="block text-muted-foreground mt-1">
                                {applianceType}
                              </small>
                            )}
                          </td>
                          <td>
                            {watts !== null ? (
                              <>
                                {watts} W
                                <small className="block text-muted-foreground mt-1">
                                  {ratedPowerSourceLabel(applianceRatedPowerSource(a.fields))}
                                </small>
                              </>
                            ) : (
                              "—"
                            )}
                          </td>
                          <td>
                            {energy ? (
                              <>
                                {formatKwh(energy.kwh)} kWh
                                {electricityRate > 0 && (
                                  <small className="block text-muted-foreground mt-1">
                                    Est. ${(energy.kwh * electricityRate).toFixed(2)}/mo
                                    {applianceTotalKwh > 0
                                      ? ` · ${Math.round((energy.kwh / applianceTotalKwh) * 100)}% of total`
                                      : ""}
                                  </small>
                                )}
                                <small className="block text-muted-foreground mt-1">
                                  {energySourceLabel(energy.source)}
                                </small>
                                {assumption &&
                                  (assumption.source !== "rated" ||
                                    assumption.averageWatts !== assumption.ratedWatts) && (
                                    <small className="block text-muted-foreground mt-1">
                                      {Math.round(assumption.averageWatts * 10) / 10} W est. avg ·{" "}
                                      {assumption.label}
                                    </small>
                                  )}
                                {comparisonLabel && (
                                  <small className="block text-muted-foreground mt-1">
                                    {comparisonLabel}
                                  </small>
                                )}
                              </>
                            ) : (
                              <span className="text-muted-foreground">Not set</span>
                            )}
                          </td>
                          <td>{applianceRoom(a.fields) || "—"}</td>
                          <td>
                            <div className="flex items-center justify-end gap-1">
                              <Button
                                size="icon"
                                variant="ghost"
                                aria-label={`Set usage for ${a.name}`}
                                title="Set usage"
                                onClick={() => setCheckin(a)}
                              >
                                <Clock3 size={14} />
                              </Button>
                              <EntryActions entry={a} onEdit={setDialog} />
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
                {filtered.length === 0 && (
                  <p className="text-center text-muted-foreground py-10">No matching appliances.</p>
                )}
              </div>
            )}
          </section>
        )}
      </div>
      {dialog && (
        <EntryDialog
          kind="appliance"
          {...(dialog === "new" ? {} : { entry: dialog })}
          onClose={() => setDialog(null)}
          onSaved={(entry) => {
            if (dialog === "new" && applianceNeedsUsage(entry)) setCheckin(entry);
          }}
        />
      )}
      {checkin && <ApplianceUsageCheckin appliance={checkin} onClose={() => setCheckin(null)} />}
    </AppShell>
  );
}

export function BreakdownPage() {
  const { state } = useWorkspace();
  const [add, setAdd] = useState(false);
  const [editing, setEditing] = useState<WorkspaceEntry | null>(null);
  const [checkin, setCheckin] = useState<WorkspaceEntry | null>(null);
  const appliances = state.entries.filter((e) => e.kind === "appliance");
  const rows = appliances
    .map((appliance) => ({ appliance, energy: applianceMonthlyKwh(appliance) }))
    .filter(
      (row): row is { appliance: WorkspaceEntry; energy: ApplianceEnergy } => row.energy !== null,
    )
    .sort((a, b) => b.energy.kwh - a.energy.kwh);
  const missing = appliances.filter((appliance) => applianceMonthlyKwh(appliance) === null);
  const total = rows.reduce((sum, row) => sum + row.energy.kwh, 0);
  const applianceColors = useMemo(
    () => applianceBreakdownColors(appliances.map((appliance) => appliance.id)),
    [appliances],
  );
  return (
    <AppShell mode="consumer" title="Energy Breakdown">
      <div className="page-content">
        <PageHeading
          title="Energy breakdown"
          description="Monthly appliance estimates from your use patterns, catalog ratings, or values you entered. These are estimates, not meter readings."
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
            description="Your breakdown starts with the appliances you add and the usage patterns you enter."
            action={
              <Button onClick={() => setAdd(true)}>
                <Plus />
                Add appliance
              </Button>
            }
          />
        ) : (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
              <Metric
                label="Estimated monthly"
                value={formatKwh(total)}
                unit="kWh"
                foot={energySourceSummary(appliances)}
                icon={Zap}
              />
              <Metric
                label="Appliances counted"
                value={`${rows.length}/${appliances.length}`}
                foot="With a monthly estimate"
                icon={ScanLine}
              />
              <Metric
                label="Needs an estimate"
                value={String(missing.length)}
                foot="Add rated power or monthly use"
                icon={Activity}
              />
            </div>
            <section className="panel mb-7">
              <PanelTitle
                title="Where your estimated kWh goes"
                description="Monthly estimates · not measured consumption"
              />
              {rows.length === 0 ? (
                <p className="text-sm text-muted-foreground border-y border-dashed border-border py-8">
                  No monthly estimates yet. Set how often you use an appliance to include it here.
                </p>
              ) : (
                <div className="grid gap-6 md:grid-cols-[220px_minmax(0,1fr)] items-center">
                  <div className="donut-wrap">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={rows.map((row) => ({
                            name: row.appliance.name,
                            kwh: row.energy.kwh,
                          }))}
                          dataKey="kwh"
                          nameKey="name"
                          innerRadius={52}
                          outerRadius={72}
                          paddingAngle={3}
                          stroke="none"
                          isAnimationActive={false}
                        >
                          {rows.map((row) => (
                            <Cell
                              key={row.appliance.id}
                              fill={
                                applianceColors.get(row.appliance.id) ?? APPLIANCE_COLOR_PALETTE[0]
                              }
                            />
                          ))}
                        </Pie>
                        <Tooltip
                          formatter={(value) => `${formatKwh(Number(value))} kWh`}
                          contentStyle={{
                            background: "var(--card)",
                            border: "1px solid var(--border)",
                            color: "var(--foreground)",
                            fontSize: 11,
                          }}
                        />
                      </PieChart>
                    </ResponsiveContainer>
                    <div className="donut-center">
                      <strong>{formatKwh(total)}</strong>
                      <span>kWh / month</span>
                    </div>
                  </div>
                  <div className="space-y-4">
                    {rows.map((row) => {
                      const share = sharePercent(row.energy.kwh, total);
                      const color =
                        applianceColors.get(row.appliance.id) ?? APPLIANCE_COLOR_PALETTE[0];
                      return (
                        <div key={row.appliance.id}>
                          <div className="flex items-center justify-between gap-3 text-xs">
                            <span className="flex min-w-0 items-center gap-2">
                              <i
                                className="inline-block h-2 w-2 shrink-0 rounded-full"
                                style={{ background: color }}
                              />
                              <span className="truncate">{row.appliance.name}</span>
                            </span>
                            <span className="shrink-0 tabular-nums">
                              {formatKwh(row.energy.kwh)} kWh · {Math.round(share)}%
                            </span>
                          </div>
                          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-muted">
                            <div
                              className="h-full rounded-full"
                              style={{ width: `${Math.max(2, share)}%`, background: color }}
                            />
                          </div>
                          <p className="mt-1 text-[10px] text-muted-foreground">
                            {energySourceLabel(row.energy.source)}
                            {usageComparisonLabel(row.appliance)
                              ? ` · ${usageComparisonLabel(row.appliance)}`
                              : ""}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </section>
            {missing.length > 0 && (
              <section className="panel mb-7">
                <PanelTitle
                  title="Estimate needed"
                  description="Add rated power first, then enter how often and how long you use the appliance."
                />
                <div className="divide-y divide-border">
                  {missing.map((appliance) => {
                    const watts = ratedWatts(appliance);
                    return (
                      <div
                        key={appliance.id}
                        className="flex flex-wrap items-center justify-between gap-3 py-3"
                      >
                        <div className="min-w-0">
                          <p className="text-sm break-words">{appliance.name}</p>
                          <p className="mt-1 text-[10px] text-muted-foreground">
                            {watts !== null
                              ? `${watts} W ${isEstimatedRatedPower(appliance.fields) ? "estimated" : "rated"}`
                              : "Rated power missing"}
                          </p>
                        </div>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() =>
                            watts !== null ? setCheckin(appliance) : setEditing(appliance)
                          }
                        >
                          {watts !== null ? <Clock3 /> : <ScanLine />}
                          {watts !== null ? "Set usage" : "Add rated power"}
                        </Button>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}
          </>
        )}
      </div>
      {add && (
        <EntryDialog
          kind="appliance"
          onClose={() => setAdd(false)}
          onSaved={(entry) => {
            if (applianceNeedsUsage(entry)) setCheckin(entry);
          }}
        />
      )}
      {editing && (
        <EntryDialog
          kind="appliance"
          entry={editing}
          onClose={() => setEditing(null)}
          onSaved={(entry) => {
            if (applianceNeedsUsage(entry)) setCheckin(entry);
          }}
        />
      )}
      {checkin && <ApplianceUsageCheckin appliance={checkin} onClose={() => setCheckin(null)} />}
    </AppShell>
  );
}

export function SavingsPage({ embedded = false }: { embedded?: boolean }) {
  const mobileStandalone = useStandaloneMobileMode();
  const landscape = useLandscape();
  const { state, saveEntry } = useWorkspace();
  const [add, setAdd] = useState(false);
  const [editing, setEditing] = useState<WorkspaceEntry | null>(null);
  const [checkin, setCheckin] = useState<WorkspaceEntry | null>(null);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [creatingGoal, setCreatingGoal] = useState(false);
  const [openSuggestionId, setOpenSuggestionId] = useState<string | null>(null);
  const appliances = useMemo(
    () =>
      state.entries.filter(
        (entry): entry is WorkspaceEntry & { kind: "appliance" } => entry.kind === "appliance",
      ),
    [state.entries],
  );
  const eligibleAppliances = useMemo(
    () => appliances.filter(hasUsableSavingsEstimate),
    [appliances],
  );
  const goals = state.entries.filter((e) => e.kind === "goal");
  const estimateHistory = useMemo(() => {
    const candidates = appliances.map((appliance) => ({
      name: appliance.name,
      points: parseUsageHistory(appliance.fields["usageHistory"])
        .filter((item): item is typeof item & { kwh: number } => item.kwh !== null)
        .map((item) => ({ recordedAt: item.recordedAt, kwh: item.kwh })),
    }));
    return (
      candidates.sort((a, b) => b.points.length - a.points.length)[0] ?? { name: "", points: [] }
    );
  }, [appliances]);
  const savedIds = new Set(
    goals.map((goal) => goal.fields["suggestionId"]).filter((id): id is string => Boolean(id)),
  );
  const rate = electricityRateDetails(state.entries);
  const requestPayload = useMemo(
    () => eligibleAppliances.map(sanitizeSavingsAppliancePayload),
    [eligibleAppliances],
  );
  const requestKey = useMemo(
    () =>
      JSON.stringify({
        appliances: requestPayload,
        rate: rate.rate,
        rateSource: rate.sourceKind,
      }),
    [requestPayload, rate.rate, rate.sourceKind],
  );
  const [retryCount, setRetryCount] = useState(0);
  const [suggestionResult, setSuggestionResult] = useState<{
    requestKey: string;
    status: "ready" | "unavailable";
    suggestions: SavingsSuggestion[];
  } | null>(null);
  useEffect(() => {
    let active = true;
    if (requestPayload.length === 0) {
      setSuggestionResult({ requestKey, status: "ready", suggestions: [] });
      return () => {
        active = false;
      };
    }
    void getSavingsSuggestions({
      data: {
        appliances: requestPayload,
        electricityRate: rate.rate,
        rateSource: rate.sourceKind,
      },
    })
      .then((result) => {
        if (active) {
          setSuggestionResult({
            requestKey,
            status: "ready",
            suggestions: result.suggestions,
          });
        }
      })
      .catch(() => {
        if (active) {
          setSuggestionResult({
            requestKey,
            status: "unavailable",
            suggestions: [],
          });
        }
      });
    return () => {
      active = false;
    };
  }, [requestPayload, requestKey, rate.rate, rate.sourceKind, retryCount]);
  const currentResult = suggestionResult?.requestKey === requestKey ? suggestionResult : null;
  const suggestions = currentResult?.suggestions ?? [];
  // The installed app shows the biggest savings first.
  const rankedSuggestions = mobileStandalone
    ? [...suggestions].sort((a, b) => b.monthlyCostSaved - a.monthlyCostSaved)
    : suggestions;
  const total = totalMonthlyKwh(appliances);
  const missing = appliances.filter((appliance) => !hasUsableSavingsEstimate(appliance));

  async function saveToGoals(suggestion: (typeof suggestions)[number]) {
    setSavingId(suggestion.id);
    try {
      const goalId =
        typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
          ? crypto.randomUUID()
          : `goal-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
      await saveEntry(goalEntryFromSuggestion(suggestion, total, goalId));
      toast.success("Saved to your goals");
    } catch (error) {
      console.error("Could not save savings goal", {
        errorName: error instanceof Error ? error.name : "UnknownError",
        errorMessage: error instanceof Error ? error.message : "Unknown save error",
      });
      toast.error(error instanceof Error ? error.message : "Could not save this goal.");
    } finally {
      setSavingId(null);
    }
  }

  return (
    <AppShell
      mode="consumer"
      title={mobileStandalone ? "Savings Opportunities" : "Insights"}
      embedded={embedded}
    >
      <div
        id={embedded ? "savings" : undefined}
        className={embedded ? "scroll-mt-6" : "page-content"}
      >
        {mobileStandalone && landscape ? (
          <>
            <div className="app-insights-header">
              <h1 className="app-insights-title">Insights</h1>
              <Button onClick={() => setCreatingGoal(true)}>
                <Plus /> New goal
              </Button>
            </div>
          </>
        ) : (
          <>
            {mobileStandalone && <h1 className="mobile-page-title">Insights</h1>}
            {mobileStandalone && (
              <section className="mobile-card mobile-history-card">
                <div className="mobile-card-heading">
                  <div>
                    <h2>Usage history</h2>
                    <p>
                      {estimateHistory.name
                        ? `${estimateHistory.name} · saved monthly estimates`
                        : "Saved monthly estimates"}
                    </p>
                  </div>
                </div>
                {estimateHistory.points.length > 1 ? (
                  <div className="mobile-history-chart">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={estimateHistory.points}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#303039" />
                        <XAxis dataKey="recordedAt" hide />
                        <YAxis hide />
                        <Tooltip
                          labelFormatter={(value) => new Date(Number(value)).toLocaleDateString()}
                          formatter={(value) => [
                            `${formatKwh(Number(value))} kWh`,
                            "Saved estimate",
                          ]}
                        />
                        <Area
                          type="monotone"
                          dataKey="kwh"
                          stroke="#A78BFA"
                          fill="#A78BFA"
                          fillOpacity={0.18}
                          isAnimationActive={false}
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                ) : (
                  <p className="mobile-empty-copy">
                    {estimateHistory.points.length === 1
                      ? "One saved estimate is available. Save another change to show a trend."
                      : "No usage history yet. Saved estimates appear after appliance usage details change."}
                  </p>
                )}
                <small>Historical estimates, not measured consumption.</small>
              </section>
            )}
            <PageHeading
              title={mobileStandalone ? "Savings opportunities" : "Insights"}
              description="Estimated ways to reduce electricity use and track the changes as goals."
              action={
                <Button onClick={() => setCreatingGoal(true)}>
                  <Plus /> New goal
                </Button>
              }
            />
            <p className="mb-5 text-[10px] leading-5 text-muted-foreground">
              Up to {MAX_AI_GOALS_PER_DAY} successful AI goal drafts per network per local day.
              People sharing a network may share this limit; it is not account-based. Manual goal
              creation is unlimited.
            </p>
          </>
        )}
        {appliances.length === 0 ? (
          <EmptyState
            icon={Leaf}
            title="Add an appliance first"
            description="Savings ideas come from your appliance list and the usage patterns you enter."
            action={
              <Button onClick={() => setAdd(true)}>
                <Plus />
                Add appliance
              </Button>
            }
          />
        ) : (
          <>
            {mobileStandalone ? (
              <p className="mb-4 text-xs text-muted-foreground">
                Estimated at ${rate.rate.toFixed(2)}/kWh
              </p>
            ) : (
              <p className="mb-5 text-[11px] leading-5 text-muted-foreground">
                Showing up to the top 5 goals ranked by estimated dollar savings and low effort.
                Estimates use {energySourceSummary(eligibleAppliances)} and ${rate.rate.toFixed(3)}
                /kWh from {rate.source}.
                {rate.sourceKind === "default"
                  ? " Add a usage bill record to calculate savings with your actual rate."
                  : ""}
              </p>
            )}
            {!currentResult ? (
              <EmptyState
                icon={LoaderCircle}
                title="Preparing savings estimates"
                description="Calculating actions from your saved appliance use and electricity rate."
              />
            ) : currentResult.status === "unavailable" ? (
              <EmptyState
                icon={Leaf}
                title="Savings estimates unavailable"
                description="The saved appliance information could not be processed. Try again."
                action={
                  <Button onClick={() => setRetryCount((count) => count + 1)}>Try again</Button>
                }
              />
            ) : eligibleAppliances.length === 0 ? (
              <EmptyState
                icon={Leaf}
                title="Add usable monthly appliance data"
                description="Add a household use pattern or a monthly value you entered. Catalog ratings and unverified model-recall values alone are not treated as your household consumption."
                action={
                  <Button asChild>
                    <Link
                      to={embedded ? "/consumer/home-energy" : "/consumer/appliances"}
                      {...(embedded ? { hash: "appliances" } : {})}
                    >
                      <ScanLine />
                      Set appliance usage
                    </Link>
                  </Button>
                }
              />
            ) : suggestions.length === 0 ? (
              <EmptyState
                icon={Leaf}
                title="No high-value goals supported yet"
                description="Essential always-on appliances and negligible low-impact changes are filtered out so you only see realistic, worthwhile goals. Add usage details for higher-draw appliances to unlock quantified recommendations."
                action={
                  <Button onClick={() => setRetryCount((count) => count + 1)}>Recalculate</Button>
                }
              />
            ) : (
              <div
                className={mobileStandalone ? "app-suggestion-list" : "savings-grid"}
              >
                {rankedSuggestions.map((suggestion) => {
                  const saved = savedIds.has(suggestion.id);
                  if (mobileStandalone) {
                    const open = openSuggestionId === suggestion.id;
                    return (
                      <article className="app-suggestion" key={suggestion.id}>
                        <div className="app-suggestion-top">
                          <h3>{suggestion.title}</h3>
                          <strong>{formatSavingsCost(suggestion.monthlyCostSaved)}/mo</strong>
                        </div>
                        <p className="app-suggestion-meta">
                          {suggestion.applianceName} · {suggestion.impact} impact ·{" "}
                          {suggestion.effort} effort
                        </p>
                        {open && (
                          <div className="app-suggestion-details">
                            <p>{suggestion.detail}</p>
                            <p>{suggestion.rationale}</p>
                            <p>{suggestion.assumption}</p>
                            <p>
                              {formatSavingsKwh(suggestion.monthlyKwhSaved)} kWh/mo × $
                              {suggestion.electricityRate.toFixed(3)}/kWh ={" "}
                              {formatSavingsCost(suggestion.monthlyCostSaved)}/mo ·{" "}
                              {formatSavingsCost(suggestion.annualCostSaved)}/yr (
                              {suggestion.confidence})
                            </p>
                          </div>
                        )}
                        <div className="app-suggestion-actions">
                          <Button
                            variant="outline"
                            aria-expanded={open}
                            onClick={() => setOpenSuggestionId(open ? null : suggestion.id)}
                          >
                            {open ? "Hide details" : "Details"}
                          </Button>
                          <Button
                            variant={saved ? "secondary" : "default"}
                            disabled={saved || savingId === suggestion.id}
                            onClick={() => void saveToGoals(suggestion)}
                          >
                            {saved ? <Check /> : <Target />}
                            {saved ? "Saved" : "Save to goals"}
                          </Button>
                        </div>
                      </article>
                    );
                  }
                  return (
                    <article className="saving-card" key={suggestion.id}>
                      <div className="flex items-start justify-between gap-2">
                        <div className="saving-icon">
                          <Lightbulb size={18} />
                        </div>
                        <div className="flex flex-wrap justify-end gap-1.5">
                          <span className={suggestion.impact === "High" ? "badge good" : "badge"}>
                            {suggestion.impact} impact
                          </span>
                          <span className={suggestion.effort === "Low" ? "badge good" : "badge"}>
                            {suggestion.effort} effort
                          </span>
                        </div>
                      </div>
                      <h3>{suggestion.title}</h3>
                      <p>
                        {suggestion.detail}
                        <span className="mt-2 block text-[10px]">
                          For {suggestion.applianceName} · {suggestion.confidence}
                        </span>
                      </p>
                      <p className="mt-2 rounded-md bg-muted/50 px-3 py-2 text-[11px] leading-4 text-muted-foreground">
                        {suggestion.rationale}
                      </p>
                      <div className="saving-bottom flex-wrap items-start gap-4">
                        <div className="min-w-0 flex-1">
                          <span className="block text-xs font-medium">Estimated savings</span>
                          <span className="mt-1 block text-sm font-medium tabular-nums">
                            {formatSavingsCost(suggestion.monthlyCostSaved)}/mo ·{" "}
                            {formatSavingsCost(suggestion.annualCostSaved)}/yr
                          </span>
                          <span className="mt-1 block text-xs tabular-nums text-muted-foreground">
                            {formatSavingsKwh(suggestion.monthlyKwhSaved)} kWh/mo · rate $
                            {suggestion.electricityRate.toFixed(3)}/kWh (
                            {suggestion.rateSource === "bill" ? "your bill" : "default estimate"})
                          </span>
                          <span className="mt-2 block text-[10px] leading-4 text-muted-foreground">
                            {suggestion.assumption}
                          </span>
                        </div>
                        <Button
                          size="sm"
                          variant={saved ? "secondary" : "default"}
                          className="shrink-0"
                          disabled={saved || savingId === suggestion.id}
                          onClick={() => void saveToGoals(suggestion)}
                        >
                          {saved ? (
                            <>
                              <Check />
                              Saved
                            </>
                          ) : (
                            <>
                              <Target />
                              Save to goals
                            </>
                          )}
                        </Button>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
            {missing.length > 0 && (
              <section className="panel mt-7">
                <PanelTitle
                  title={
                    missing.some((appliance) => !ratedWatts(appliance))
                      ? "Complete appliance details"
                      : "Add usage to unlock more ideas"
                  }
                  description="Add rated power and a household usage pattern, or enter monthly use yourself. Catalog ratings alone are not treated as household consumption."
                />
                <div className="divide-y divide-border">
                  {missing.map((appliance) => {
                    const watts = ratedWatts(appliance);
                    return (
                      <div
                        key={appliance.id}
                        className="flex flex-wrap items-center justify-between gap-3 py-3"
                      >
                        <div className="min-w-0">
                          <p className="text-sm break-words">{appliance.name}</p>
                          <p className="mt-1 text-[10px] text-muted-foreground">
                            {watts !== null
                              ? `${watts} W ${isEstimatedRatedPower(appliance.fields) ? "estimated" : "rated"}`
                              : "Rated power missing"}
                          </p>
                        </div>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() =>
                            watts !== null ? setCheckin(appliance) : setEditing(appliance)
                          }
                        >
                          {watts !== null ? <Clock3 /> : <ScanLine />}
                          {watts !== null ? "Set usage" : "Add rated power"}
                        </Button>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}
          </>
        )}
      </div>
      {add && (
        <EntryDialog
          kind="appliance"
          onClose={() => setAdd(false)}
          onSaved={(entry) => {
            if (applianceNeedsUsage(entry)) setCheckin(entry);
          }}
        />
      )}
      {editing && (
        <EntryDialog
          kind="appliance"
          entry={editing}
          onClose={() => setEditing(null)}
          onSaved={(entry) => {
            if (applianceNeedsUsage(entry)) setCheckin(entry);
          }}
        />
      )}
      {checkin && <ApplianceUsageCheckin appliance={checkin} onClose={() => setCheckin(null)} />}
      {creatingGoal && <EntryDialog kind="goal" onClose={() => setCreatingGoal(false)} />}
    </AppShell>
  );
}

function GoalCard({
  goal,
  onEdit,
  compact = false,
}: {
  goal: WorkspaceEntry;
  onEdit: (entry: WorkspaceEntry) => void;
  compact?: boolean;
}) {
  const { saveEntry } = useWorkspace();
  const [saving, setSaving] = useState(false);
  const achieved = (goal.fields["status"] ?? "Active") === "Achieved";
  const monthlyKwh = Number(goal.fields["monthlyKwh"]);
  const monthlyCost = Number(goal.fields["monthlyCost"]);
  const annualCostRaw = Number(goal.fields["annualCost"]);
  const annualCost =
    Number.isFinite(annualCostRaw) && annualCostRaw > 0
      ? annualCostRaw
      : Number.isFinite(monthlyCost) && monthlyCost > 0
        ? monthlyCost * 12
        : NaN;
  const target = goal.fields["target"];
  const effort = goal.fields["effort"];
  const impact = goal.fields["impact"];
  const rationale = goal.fields["rationale"];
  const timeSavedPerUse = goal.fields["timeSavedPerUse"];
  const timeSavedPeriod = goal.fields["timeSavedPeriod"];
  const timeSavedPerPeriod =
    timeSavedPeriod === "day"
      ? goal.fields["timeSavedPerDay"]
      : timeSavedPeriod === "week"
        ? goal.fields["timeSavedPerWeek"]
        : timeSavedPeriod === "month"
          ? goal.fields["timeSavedPerMonth"]
          : undefined;
  const timeSavedPerMonth = goal.fields["timeSavedPerMonth"];

  async function toggleStatus() {
    setSaving(true);
    try {
      await saveEntry({
        ...goal,
        fields: { ...goal.fields, status: achieved ? "Active" : "Achieved" },
      });
    } catch {
      toast.error("Could not update this goal. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <article className={compact ? "rounded-lg border border-border p-4" : "panel"}>
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-sm break-words">{goal.name}</h3>
            <span className={achieved ? "badge good" : "badge"}>
              {achieved ? "Achieved" : "Active"}
            </span>
            {impact && (
              <span className={impact === "High" ? "badge good" : "badge"}>{impact} impact</span>
            )}
            {effort ? (
              <span className={effort === "Low" ? "badge good" : "badge"}>{effort} effort</span>
            ) : (
              goal.fields["difficulty"] && (
                <span className="badge">{goal.fields["difficulty"]}</span>
              )
            )}
          </div>
          {goal.fields["applianceName"] && (
            <p className="mt-2 text-[10px] text-muted-foreground">
              For {goal.fields["applianceName"]}
            </p>
          )}
          {goal.fields["notes"] && (
            <p className="mt-3 text-xs leading-6 text-muted-foreground whitespace-pre-wrap">
              {goal.fields["notes"]}
            </p>
          )}
          {rationale && (
            <p className="mt-2 rounded-md bg-muted/50 px-3 py-2 text-[11px] leading-5 text-muted-foreground">
              {rationale}
            </p>
          )}
        </div>
        <EntryActions entry={goal} onEdit={onEdit} />
      </div>
      <dl className="mt-5 grid grid-cols-2 gap-5 md:grid-cols-4">
        {Number.isFinite(monthlyKwh) && monthlyKwh > 0 && (
          <div>
            <dt className="text-[10px] text-muted-foreground">Estimated monthly savings</dt>
            <dd className="mt-1 text-xs tabular-nums">{formatSavingsKwh(monthlyKwh)} kWh</dd>
          </div>
        )}
        {Number.isFinite(monthlyCost) && monthlyCost > 0 && (
          <div>
            <dt className="text-[10px] text-muted-foreground">Estimated cost savings</dt>
            <dd className="mt-1 text-xs tabular-nums">
              {formatSavingsCost(monthlyCost)}/mo
              {Number.isFinite(annualCost) && annualCost > 0
                ? ` · ${formatSavingsCost(annualCost)}/yr`
                : ""}
            </dd>
          </div>
        )}
        {timeSavedPerUse && (
          <div>
            <dt className="text-[10px] text-muted-foreground">Time saved</dt>
            <dd className="mt-1 text-xs tabular-nums">
              {timeSavedPerUse}/use
              {timeSavedPerPeriod && timeSavedPeriod ? (
                <span className="block text-[10px] text-muted-foreground">
                  {timeSavedPerPeriod}/{timeSavedPeriod}
                  {timeSavedPerMonth && timeSavedPeriod !== "month"
                    ? ` · ${timeSavedPerMonth}/mo`
                    : ""}
                </span>
              ) : null}
            </dd>
          </div>
        )}
        {target && (
          <div>
            <dt className="text-[10px] text-muted-foreground">Share of estimated use</dt>
            <dd className="mt-1 text-xs">{target}%</dd>
          </div>
        )}
        {goal.fields["deadline"] && (
          <div>
            <dt className="text-[10px] text-muted-foreground">Target date</dt>
            <dd className="mt-1 text-xs">{goal.fields["deadline"]}</dd>
          </div>
        )}
      </dl>
      {goal.fields["basis"] && (
        <p className="mt-4 text-[10px] text-muted-foreground">{goal.fields["basis"]}</p>
      )}
      {!compact && (
        <div className="mt-4 flex justify-end border-t border-border pt-4">
          <Button
            size="sm"
            variant={achieved ? "outline" : "secondary"}
            disabled={saving}
            onClick={() => void toggleStatus()}
          >
            <Check size={14} />
            {achieved ? "Mark active" : "Mark achieved"}
          </Button>
        </div>
      )}
    </article>
  );
}

export function GoalsPage({ embedded = false }: { embedded?: boolean }) {
  const mobileStandalone = useStandaloneMobileMode();
  const { state } = useWorkspace();
  const [dialog, setDialog] = useState<WorkspaceEntry | "new" | null>(null);
  const goals = state.entries.filter((e) => e.kind === "goal");
  return (
    <AppShell mode="consumer" title="Goals" embedded={embedded}>
      <div
        id={embedded ? "goals" : undefined}
        className={embedded ? "scroll-mt-6" : "page-content"}
      >
        {mobileStandalone && (
          <>
            <p className="mobile-date-label">
              {new Intl.DateTimeFormat(undefined, { month: "long", year: "numeric" }).format(
                new Date(),
              )}
            </p>
            <h1 className="mobile-page-title">Goals</h1>
          </>
        )}
        <PageHeading
          title="Your goals"
          description="Track the savings opportunities you chose from the Savings tab."
          action={
            <Button onClick={() => setDialog("new")}>
              <Plus /> New goal
            </Button>
          }
        />
        {goals.length === 0 ? (
          <EmptyState
            icon={Target}
            title="No goals yet"
            description="Pick a suggestion in Savings opportunities and save it here to track it."
            action={
              <Button asChild>
                <Link to="/consumer/home-energy" hash="savings">
                  <Leaf />
                  Browse savings ideas
                </Link>
              </Button>
            }
          />
        ) : (
          <div className="space-y-4">
            {goals.map((goal) => (
              <GoalCard key={goal.id} goal={goal} onEdit={setDialog} />
            ))}
          </div>
        )}
      </div>
      {dialog && (
        <EntryDialog
          kind="goal"
          {...(dialog === "new" ? {} : { entry: dialog })}
          onClose={() => setDialog(null)}
        />
      )}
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
        <ApplianceEstimateHistory />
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
