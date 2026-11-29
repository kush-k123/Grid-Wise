import { useEffect, useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import {
  Activity,
  Check,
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
import { useWorkspace } from "./workspace-store";
import { EntryDialog } from "./entry-dialog";
import { EmptyState, EntriesList, EntryActions } from "./user-entries";
import type { WorkspaceEntry } from "@/data/workspace";
import { ApplianceUsageHistory, ApplianceUsageTracker } from "./appliance-usage";
import { ApplianceUsageCheckin } from "./appliance-usage-checkin";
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
  costPerKwhFromRecords,
  goalEntryFromSuggestion,
  type SavingsSuggestion,
} from "@/data/savings-suggestions";
import { getSavingsSuggestions } from "@/lib/savings-suggestions.functions";
import type { SavingsSuggestionsFailureReason } from "@/lib/savings-suggestions.functions";

const breakdownColors = [
  "oklch(0.72 0.15 175)",
  "oklch(0.68 0.14 215)",
  "oklch(0.75 0.15 75)",
  "oklch(0.65 0.16 300)",
  "oklch(0.63 0.2 25)",
  "oklch(0.61 0.14 160)",
];

function sharePercent(value: number, total: number): number {
  return total > 0 ? (value / total) * 100 : 0;
}

function savingsSuggestionsErrorMessage(reason: SavingsSuggestionsFailureReason | undefined) {
  if (reason === "not_configured") {
    return "AI suggestions are not configured. Check CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN on the server.";
  }
  if (reason === "api_request_failed" || reason === "no_candidate" || reason === "no_text") {
    return "Cloudflare Workers AI could not return a usable response. Check model access and try again.";
  }
  if (reason === "truncated_response") {
    return "Cloudflare Workers AI returned an incomplete response. Try again in a moment.";
  }
  return "The Cloudflare Workers AI response could not be used. Check server diagnostics or try again.";
}

export function ConsumerOverview() {
  const { state, appliancesLoading } = useWorkspace();
  const appliances = state.entries.filter((e) => e.kind === "appliance");
  const usage = state.entries.filter((e) => e.kind === "usage");
  const latest = usage.at(-1);
  const eligibleApplianceCount = appliances.filter((appliance) =>
    applianceMonthlyKwh(appliance),
  ).length;
  const monthlyTotal = totalMonthlyKwh(appliances);
  const [add, setAdd] = useState(false);
  const [added, setAdded] = useState<WorkspaceEntry | null>(null);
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
            foot="Saved in this browser"
            icon={ScanLine}
          />
          <Metric
            label="Estimated monthly"
            value={formatKwh(monthlyTotal)}
            unit="kWh"
            foot={energySourceSummary(appliances)}
            icon={Zap}
          />
          <Metric
            label="Latest bill"
            value={latest?.fields["bill"] ? `$${latest.fields["bill"]}` : "—"}
            foot={latest?.name ?? "No bill entered"}
            icon={DollarSign}
          />
          <Metric
            label="Eligible for suggestions"
            value={String(eligibleApplianceCount)}
            foot="AI advice uses appliance details"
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
            <Link to="/consumer/savings">
              <Leaf />
              Review savings ideas
            </Link>
          </Button>
        </div>
      </div>
      {add && (
        <EntryDialog
          kind="appliance"
          onClose={() => setAdd(false)}
          onSaved={(entry) => {
            if (applianceNeedsUsage(entry)) setAdded(entry);
          }}
        />
      )}
      {added && <ApplianceUsageCheckin appliance={added} onClose={() => setAdded(null)} />}
    </AppShell>
  );
}

export function AppliancePage() {
  const { state, appliancesLoading, applianceSyncError, retryAppliances } = useWorkspace();
  const [query, setQuery] = useState("");
  const [dialog, setDialog] = useState<"new" | WorkspaceEntry | null>(null);
  const [checkin, setCheckin] = useState<WorkspaceEntry | null>(null);
  const appliances = state.entries.filter((e) => e.kind === "appliance");
  const filtered = appliances.filter((e) => e.name.toLowerCase().includes(query.toLowerCase()));
  return (
    <AppShell mode="consumer" title="My Appliances">
      <div className="page-content">
        <PageHeading
          title="My appliances"
          description="Keep track of the appliances in your home. Your inventory is saved in this browser."
          action={
            <Button onClick={() => setDialog("new")} disabled={appliancesLoading}>
              <Plus />
              Add appliance
            </Button>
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
                    const energy = applianceMonthlyKwh(a);
                    return (
                      <tr key={a.id}>
                        <td>
                          {a.name}
                          <small className="block text-muted-foreground mt-1">
                            {a.fields["manufacturer"] || a.fields["category"]}
                          </small>
                        </td>
                        <td>{a.fields["power"] ? `${a.fields["power"]} W` : "—"}</td>
                        <td>
                          {energy ? (
                            <>
                              {formatKwh(energy.kwh)} kWh
                              <small className="block text-muted-foreground mt-1">
                                {energySourceLabel(energy.source)}
                              </small>
                            </>
                          ) : (
                            <span className="text-muted-foreground">Not set</span>
                          )}
                        </td>
                        <td>{a.fields["location"] || "—"}</td>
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
                          {rows.map((row, index) => (
                            <Cell
                              key={row.appliance.id}
                              fill={breakdownColors[index % breakdownColors.length]}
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
                    {rows.map((row, index) => {
                      const share = sharePercent(row.energy.kwh, total);
                      const color = breakdownColors[index % breakdownColors.length];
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
                  {missing.map((appliance) => (
                    <div
                      key={appliance.id}
                      className="flex flex-wrap items-center justify-between gap-3 py-3"
                    >
                      <div className="min-w-0">
                        <p className="text-sm break-words">{appliance.name}</p>
                        <p className="mt-1 text-[10px] text-muted-foreground">
                          {appliance.fields["power"]
                            ? `${appliance.fields["power"]} W rated`
                            : "Rated power missing"}
                        </p>
                      </div>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          appliance.fields["power"] ? setCheckin(appliance) : setEditing(appliance)
                        }
                      >
                        {appliance.fields["power"] ? <Clock3 /> : <ScanLine />}
                        {appliance.fields["power"] ? "Set usage" : "Add rated power"}
                      </Button>
                    </div>
                  ))}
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

export function SavingsPage() {
  const { state, saveEntry } = useWorkspace();
  const [add, setAdd] = useState(false);
  const [editing, setEditing] = useState<WorkspaceEntry | null>(null);
  const [checkin, setCheckin] = useState<WorkspaceEntry | null>(null);
  const [savingId, setSavingId] = useState<string | null>(null);
  const appliances = useMemo(
    () =>
      state.entries.filter(
        (entry): entry is WorkspaceEntry & { kind: "appliance" } => entry.kind === "appliance",
      ),
    [state.entries],
  );
  const eligibleAppliances = useMemo(
    () => appliances.filter((appliance) => applianceMonthlyKwh(appliance)),
    [appliances],
  );
  const goals = state.entries.filter((e) => e.kind === "goal");
  const savedIds = new Set(
    goals.map((goal) => goal.fields["suggestionId"]).filter((id): id is string => Boolean(id)),
  );
  const rate = costPerKwhFromRecords(state.entries);
  const requestKey = useMemo(
    () =>
      JSON.stringify(
        eligibleAppliances.map((appliance) => ({
          id: appliance.id,
          name: appliance.name,
          category: appliance.fields["category"] ?? "",
          manufacturer: appliance.fields["manufacturer"] ?? "",
          model: appliance.fields["model"] ?? "",
        })),
      ),
    [eligibleAppliances],
  );
  const [retryCount, setRetryCount] = useState(0);
  const [suggestionResult, setSuggestionResult] = useState<{
    requestKey: string;
    status: "ready" | "unavailable";
    reason?: SavingsSuggestionsFailureReason;
    suggestions: SavingsSuggestion[];
  } | null>(null);
  useEffect(() => {
    let active = true;
    if (eligibleAppliances.length === 0) {
      setSuggestionResult({ requestKey, status: "ready", suggestions: [] });
      return () => {
        active = false;
      };
    }
    void getSavingsSuggestions({ data: { appliances: eligibleAppliances } })
      .then((result) => {
        if (active) {
          setSuggestionResult({
            requestKey,
            status: result.available ? "ready" : "unavailable",
            ...(result.reason ? { reason: result.reason } : {}),
            suggestions: result.suggestions,
          });
        }
      })
      .catch(() => {
        if (active) {
          setSuggestionResult({
            requestKey,
            status: "unavailable",
            reason: "api_request_failed",
            suggestions: [],
          });
        }
      });
    return () => {
      active = false;
    };
  }, [eligibleAppliances, requestKey, retryCount]);
  const currentResult = suggestionResult?.requestKey === requestKey ? suggestionResult : null;
  const suggestions = currentResult?.suggestions ?? [];
  const total = totalMonthlyKwh(appliances);
  const missing = appliances.filter((appliance) => applianceMonthlyKwh(appliance) === null);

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
      console.error("Could not save AI savings goal", {
        errorName: error instanceof Error ? error.name : "UnknownError",
        errorMessage: error instanceof Error ? error.message : "Unknown save error",
      });
      toast.error(
        "Could not save this goal. Please try again; check the browser console if it continues.",
      );
    } finally {
      setSavingId(null);
    }
  }

  return (
    <AppShell mode="consumer" title="Savings Opportunities">
      <div className="page-content">
        <PageHeading
          title="Savings opportunities"
          description="Practical AI generated ideas for your appliances. Save an idea to Goals to track it."
          action={
            <Button variant="outline" onClick={() => setAdd(true)}>
              <Plus />
              Add appliance
            </Button>
          }
        />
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
            <p className="mb-5 text-[11px] leading-5 text-muted-foreground">
              Electricity rate context uses {rate.source}. {energySourceSummary(appliances)}. AI
              suggestions do not include action-specific kWh or dollar savings estimates.
            </p>
            {!currentResult ? (
              <EmptyState
                icon={LoaderCircle}
                title="Generating AI suggestions"
                description="Getting a practical idea for each appliance with a monthly energy estimate."
              />
            ) : currentResult.status === "unavailable" ? (
              <EmptyState
                icon={Leaf}
                title="AI suggestions unavailable"
                description={savingsSuggestionsErrorMessage(currentResult.reason)}
                action={
                  <Button onClick={() => setRetryCount((count) => count + 1)}>Try again</Button>
                }
              />
            ) : eligibleAppliances.length === 0 ? (
              <EmptyState
                icon={Leaf}
                title="Add a monthly energy estimate"
                description="AI suggestions are generated for appliances with a valid monthly energy estimate."
                action={
                  <Button asChild>
                    <Link to="/consumer/appliances">
                      <ScanLine />
                      Set appliance usage
                    </Link>
                  </Button>
                }
              />
            ) : suggestions.length === 0 ? (
              <EmptyState
                icon={Leaf}
                title="No AI suggestions available"
                description="The text model did not return valid suggestions for these appliances. Try again later."
                action={
                  <Button onClick={() => setRetryCount((count) => count + 1)}>Try again</Button>
                }
              />
            ) : (
              <div className="savings-grid">
                {suggestions.map((suggestion) => {
                  const saved = savedIds.has(suggestion.id);
                  return (
                    <article className="saving-card" key={suggestion.id}>
                      <div className="saving-icon">
                        <Lightbulb size={18} />
                      </div>
                      <h3>{suggestion.title}</h3>
                      <p>
                        {suggestion.detail}
                        <span className="mt-2 block text-[10px]">
                          For {suggestion.applianceName}
                        </span>
                      </p>
                      <div className="saving-bottom">
                        <div>
                          <span className="mt-1 block text-[10px] text-muted-foreground">
                            {suggestion.difficulty} · No reliable savings estimate
                          </span>
                        </div>
                        <Button
                          size="sm"
                          variant={saved ? "secondary" : "default"}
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
                    missing.some((appliance) => !appliance.fields["power"])
                      ? "Complete appliance details"
                      : "Add usage to unlock more ideas"
                  }
                  description="These appliances need rated power or a usage pattern before GridWise can estimate monthly energy."
                />
                <div className="divide-y divide-border">
                  {missing.map((appliance) => (
                    <div
                      key={appliance.id}
                      className="flex flex-wrap items-center justify-between gap-3 py-3"
                    >
                      <div className="min-w-0">
                        <p className="text-sm break-words">{appliance.name}</p>
                        <p className="mt-1 text-[10px] text-muted-foreground">
                          {appliance.fields["power"]
                            ? `${appliance.fields["power"]} W rated`
                            : "Rated power missing"}
                        </p>
                      </div>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          appliance.fields["power"] ? setCheckin(appliance) : setEditing(appliance)
                        }
                      >
                        {appliance.fields["power"] ? <Clock3 /> : <ScanLine />}
                        {appliance.fields["power"] ? "Set usage" : "Add rated power"}
                      </Button>
                    </div>
                  ))}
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

function GoalCard({
  goal,
  onEdit,
}: {
  goal: WorkspaceEntry;
  onEdit: (entry: WorkspaceEntry) => void;
}) {
  const { saveEntry } = useWorkspace();
  const [saving, setSaving] = useState(false);
  const achieved = (goal.fields["status"] ?? "Active") === "Achieved";
  const monthlyKwh = Number(goal.fields["monthlyKwh"]);
  const monthlyCost = Number(goal.fields["monthlyCost"]);
  const target = goal.fields["target"];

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
    <article className="panel">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-sm break-words">{goal.name}</h3>
            <span className={achieved ? "badge good" : "badge"}>
              {achieved ? "Achieved" : "Active"}
            </span>
            {goal.fields["difficulty"] && (
              <span className="badge">{goal.fields["difficulty"]}</span>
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
        </div>
        <EntryActions entry={goal} onEdit={onEdit} />
      </div>
      <dl className="mt-5 grid grid-cols-2 gap-5 md:grid-cols-3">
        {Number.isFinite(monthlyKwh) && monthlyKwh > 0 && (
          <div>
            <dt className="text-[10px] text-muted-foreground">Estimated monthly savings</dt>
            <dd className="mt-1 text-xs">{formatKwh(monthlyKwh)} kWh</dd>
          </div>
        )}
        {Number.isFinite(monthlyCost) && monthlyCost > 0 && (
          <div>
            <dt className="text-[10px] text-muted-foreground">Estimated monthly cost savings</dt>
            <dd className="mt-1 text-xs">${monthlyCost.toFixed(2)}</dd>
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
    </article>
  );
}

export function GoalsPage() {
  const { state } = useWorkspace();
  const [dialog, setDialog] = useState<WorkspaceEntry | null>(null);
  const goals = state.entries.filter((e) => e.kind === "goal");
  return (
    <AppShell mode="consumer" title="Goals">
      <div className="page-content">
        <PageHeading
          title="Your goals"
          description="Track the savings opportunities you chose from the Savings tab."
        />
        {goals.length === 0 ? (
          <EmptyState
            icon={Target}
            title="No goals yet"
            description="Pick a suggestion in Savings opportunities and save it here to track it."
            action={
              <Button asChild>
                <Link to="/consumer/savings">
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
      {dialog && <EntryDialog kind="goal" entry={dialog} onClose={() => setDialog(null)} />}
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
