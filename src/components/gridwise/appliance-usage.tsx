import { useEffect, useState, type FormEvent } from "react";
import { Camera, Clock3, Pause, Play, Plus, Search, Square, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
<<<<<<< HEAD
import { elapsedMs, energyKwh, formatDuration, ratedWatts } from "@/data/appliance-usage";
import { isEstimatedRatedPower } from "@/data/appliance-rated-power";
import { MAX_HOURS_PER_USE, runtimePartsToMs } from "@/data/appliance-usage-estimate";
=======
import { elapsedMs, energyKwh, formatDuration } from "@/data/appliance-usage";
import { operatingAssumption } from "@/data/appliance-assumptions";
import {
  describeSnapshotAssumption,
  parseUsageHistory,
} from "@/data/appliance-usage-history";
import { formatKwh } from "@/data/appliance-usage-estimate";
>>>>>>> elder-cape
import { applianceRoom, type WorkspaceEntry } from "@/data/workspace";
import { useWorkspace } from "./workspace-store";
import { EntryDialog } from "./entry-dialog";
import { PanelTitle } from "./shared";

function ManualUsageDialog({
  appliance,
  onClose,
}: {
  appliance?: WorkspaceEntry;
  onClose: () => void;
}) {
  const { state, usageDispatch } = useWorkspace();
  const [selectedId, setSelectedId] = useState(appliance?.id ?? "");
  const [hours, setHours] = useState("0");
  const [minutes, setMinutes] = useState("30");
  const [seconds, setSeconds] = useState("0");
  const [date, setDate] = useState(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  });
  const [error, setError] = useState("");
  const selected = state.entries.find(
    (entry) => entry.id === selectedId && entry.kind === "appliance",
  );
<<<<<<< HEAD
  const watts = selected ? ratedWatts(selected) : null;
  const durationMs = runtimePartsToMs(Number(hours), Number(minutes), Number(seconds));
  function submit(event: FormEvent) {
    event.preventDefault();
    const recordedAt = new Date(`${date}T12:00:00`).getTime();
    if (!selected || watts === null || durationMs === null || !Number.isFinite(recordedAt)) {
      setError(
        `Choose an appliance with rated power and enter a valid runtime (hours 0–${MAX_HOURS_PER_USE}, minutes 0–59, seconds 0–59, greater than zero).`,
=======
  const assumption = selected ? operatingAssumption(selected) : null;
  const watts = assumption?.averageWatts ?? null;
  const durationMs = (Number(hours) * 60 + Number(minutes)) * 60_000;
  function submit(event: FormEvent) {
    event.preventDefault();
    const recordedAt = new Date(`${date}T12:00:00`).getTime();
    if (
      !selected ||
      watts === null ||
      !Number.isFinite(durationMs) ||
      durationMs <= 0 ||
      Number(hours) < 0 ||
      Number(minutes) < 0 ||
      !Number.isFinite(recordedAt)
    ) {
      setError(
        "Choose an appliance with rated power or operating assumptions and enter a time greater than zero.",
>>>>>>> elder-cape
      );
      return;
    }
    usageDispatch({
      type: "manual",
      appliance: selected,
      durationMs,
      recordedAt,
      id: crypto.randomUUID(),
    });
    onClose();
  }
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Log appliance time</DialogTitle>
          <DialogDescription>
            Energy is estimated from rated power, not measured. Saved for this session only.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-5">
          <label className="block text-xs">
            Appliance
            <select
              aria-label="Appliance"
              className="w-full mt-2"
              required
              value={selectedId}
              onChange={(event) => setSelectedId(event.target.value)}
            >
              <option value="">Choose appliance</option>
              {state.entries
                .filter((entry) => entry.kind === "appliance")
                .map((entry) => (
                  <option key={entry.id} value={entry.id}>
                    {entry.name}
                  </option>
                ))}
            </select>
          </label>
          <label className="block text-xs">
            Date used
            <input
              className="w-full mt-2"
              type="date"
              required
              value={date}
              onChange={(event) => setDate(event.target.value)}
            />
          </label>
          <div className="grid grid-cols-3 gap-3">
            <label className="text-xs">
              Hours
              <input
                className="w-full mt-2"
                type="number"
                min="0"
                max={MAX_HOURS_PER_USE}
                step="1"
                required
                value={hours}
                onChange={(event) => setHours(event.target.value)}
              />
            </label>
            <label className="text-xs">
              Minutes
              <input
                className="w-full mt-2"
                type="number"
                min="0"
                max="59"
                step="1"
                required
                value={minutes}
                onChange={(event) => setMinutes(event.target.value)}
              />
            </label>
            <label className="text-xs">
              Seconds
              <input
                className="w-full mt-2"
                type="number"
                min="0"
                max="59"
                step="1"
                required
                value={seconds}
                onChange={(event) => setSeconds(event.target.value)}
              />
            </label>
          </div>
          <p className="text-xs text-muted-foreground">
            {watts === null
<<<<<<< HEAD
              ? "Rated power is needed. Add it or an information-sticker photo in My Appliances."
              : durationMs === null
                ? "Enter a valid runtime greater than zero."
                : `${watts} W${selected && isEstimatedRatedPower(selected.fields) ? " estimated" : ""} · ${formatDuration(durationMs)} · ${energyKwh(watts, durationMs).toFixed(4)} kWh estimated`}
=======
              ? "Rated power or an operating assumption is needed. Add it in My Appliances."
              : `${Math.round(watts * 10) / 10} W est. average · ${energyKwh(watts, Math.max(0, durationMs)).toFixed(4)} kWh estimated`}
>>>>>>> elder-cape
          </p>
          {assumption?.note && (
            <p className="text-[11px] leading-5 text-muted-foreground">{assumption.note}</p>
          )}
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <div className="flex justify-end gap-3">
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={watts === null || durationMs === null}>
              <Plus />
              Save time
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function ApplianceUsageTracker() {
  const { state, usageState, usageDispatch } = useWorkspace();
  const [query, setQuery] = useState("");
  const [manual, setManual] = useState<WorkspaceEntry | null>(null);
  const [edit, setEdit] = useState<WorkspaceEntry | null>(null);
  const [now, setNow] = useState(Date.now);
  const running = usageState.timers.some((timer) => timer.runningSince !== null);
  useEffect(() => {
    setNow(Date.now());
    if (!running) return;
    const interval = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(interval);
  }, [running, usageState.timers]);
  const matches = query.trim()
    ? state.entries.filter(
        (entry) =>
          entry.kind === "appliance" &&
          `${entry.name} ${entry.fields["category"] ?? ""} ${applianceRoom(entry.fields)}`
            .toLowerCase()
            .includes(query.trim().toLowerCase()),
      )
    : [];
  const totalWatts = usageState.timers.reduce(
    (total, timer) => total + (timer.runningSince === null ? 0 : timer.watts),
    0,
  );
  return (
    <section className="mb-8">
      <PanelTitle
        title="Use an appliance"
        description="Energy estimates use estimated average operating power × time. Timers stay in this session only."
      />
      <label className="relative block mb-4">
        <Search
          size={16}
          className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"
        />
        <input
          aria-label="Find an appliance to use"
          placeholder="Search your appliances"
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          className="w-full pl-10"
        />
      </label>
      {query.trim() && (
        <div className="border border-border rounded-md mb-6 divide-y divide-border">
          {matches.length === 0 && (
            <p className="p-4 text-xs text-muted-foreground">No matching appliances.</p>
          )}
          {matches.map((appliance) => {
            const assumption = operatingAssumption(appliance);
            const watts = assumption?.averageWatts ?? null;
            const active = usageState.timers.some((timer) => timer.applianceId === appliance.id);
            return (
              <div
                key={appliance.id}
                className="flex flex-wrap items-center justify-between gap-3 p-4"
              >
                <div className="min-w-0">
                  <h3 className="text-sm break-words">{appliance.name}</h3>
                  <p className="text-xs text-muted-foreground mt-1">
                    {watts === null
<<<<<<< HEAD
                      ? "Rated power is needed for an energy estimate"
                      : `${watts} W${isEstimatedRatedPower(appliance.fields) ? " estimated" : ""}`}
=======
                      ? "Rated power or an operating assumption is needed for an energy estimate"
                      : `${Math.round(watts * 10) / 10} W est. average · ${assumption?.label}`}
>>>>>>> elder-cape
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {watts === null && (
                    <Button size="sm" onClick={() => setEdit(appliance)}>
                      <Camera />
                      Add sticker photo
                    </Button>
                  )}
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={watts === null}
                    onClick={() => setManual(appliance)}
                  >
                    <Clock3 />
                    Log time
                  </Button>
                  <Button
                    size="icon"
                    disabled={watts === null || active}
                    aria-label={`Start ${appliance.name}`}
                    title={active ? "Timer already open" : "Start timer"}
                    onClick={() => usageDispatch({ type: "start", appliance, now: Date.now() })}
                  >
                    <Play size={16} />
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      )}
      <PanelTitle
        title={`Active now · ${usageState.timers.filter((timer) => timer.runningSince !== null).length}`}
        description={`${Math.round(totalWatts * 10) / 10} W estimated operating power running`}
      />
      {usageState.timers.length === 0 ? (
        <p className="text-sm text-muted-foreground border-y border-dashed border-border py-8">
          No appliances running.
        </p>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {usageState.timers.map((timer) => {
            const duration = elapsedMs(timer, now);
            const paused = timer.runningSince === null;
            return (
              <article className="panel" key={timer.applianceId}>
                <div className="flex justify-between items-start gap-3">
                  <h3 className="text-sm break-words">{timer.name}</h3>
                  <span
                    className={paused ? "text-xs text-muted-foreground" : "text-xs text-success"}
                  >
                    {paused ? "Paused" : "Running"}
                  </span>
                </div>
                <p className="text-3xl tabular-nums mt-5">{formatDuration(duration)}</p>
                <p className="text-xs text-muted-foreground mt-2">
                  {Math.round(timer.watts * 10) / 10} W est. average ·{" "}
                  {energyKwh(timer.watts, duration).toFixed(4)} kWh estimated
                </p>
                {timer.powerBasis && (
                  <p className="text-[10px] leading-4 text-muted-foreground mt-1">
                    {timer.powerBasis}
                  </p>
                )}
                <div className="flex gap-2 mt-5">
                  <Button
                    variant="outline"
                    size="icon"
                    aria-label={`${paused ? "Resume" : "Pause"} ${timer.name}`}
                    title={paused ? "Resume timer" : "Pause timer"}
                    onClick={() =>
                      usageDispatch({
                        type: paused ? "resume" : "pause",
                        applianceId: timer.applianceId,
                        now: Date.now(),
                      })
                    }
                  >
                    {paused ? <Play size={16} /> : <Pause size={16} />}
                  </Button>
                  <Button
                    variant="outline"
                    onClick={() =>
                      usageDispatch({
                        type: "finish",
                        applianceId: timer.applianceId,
                        now: Date.now(),
                        id: crypto.randomUUID(),
                      })
                    }
                  >
                    <Square size={14} />
                    Stop & save
                  </Button>
                </div>
              </article>
            );
          })}
        </div>
      )}
      {manual && <ManualUsageDialog appliance={manual} onClose={() => setManual(null)} />}
      {edit && <EntryDialog kind="appliance" entry={edit} onClose={() => setEdit(null)} />}
    </section>
  );
}

export function ApplianceUsageHistory() {
  const { usageState, usageDispatch, state, dispatch } = useWorkspace();
  const [manual, setManual] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const hasHistory =
    usageState.history.length > 0 || state.entries.some((entry) => entry.kind === "usage");
  return (
    <section className="mb-8">
      <PanelTitle
        title="Appliance time history"
        description="Estimated from average operating power assumptions, not measured consumption."
        action={
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" disabled={!hasHistory} onClick={() => setConfirmClear(true)}>
              <Trash2 />
              Clear history
            </Button>
            <Button onClick={() => setManual(true)}>
              <Clock3 />
              Log appliance time
            </Button>
          </div>
        }
      />
      {usageState.history.length === 0 ? (
        <p className="text-sm text-muted-foreground py-8 border-y border-dashed border-border">
          No appliance time recorded.
        </p>
      ) : (
        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th>APPLIANCE</th>
                <th>DATE</th>
                <th>TIME USED</th>
                <th>EST. POWER</th>
                <th>EST. ENERGY</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {[...usageState.history].reverse().map((record) => (
                <tr key={record.id}>
                  <td>
                    {record.name}
                    <small className="block text-muted-foreground mt-1">
                      {record.source === "timer" ? "Timer" : "Manual entry"}
                    </small>
                  </td>
                  <td>{new Date(record.recordedAt).toLocaleDateString()}</td>
                  <td className="tabular-nums">{formatDuration(record.durationMs)}</td>
                  <td>
                    {Math.round(record.watts * 10) / 10} W
                    {record.powerBasis && (
                      <small className="block text-muted-foreground mt-1 max-w-[240px]">
                        {record.powerBasis}
                      </small>
                    )}
                  </td>
                  <td>{energyKwh(record.watts, record.durationMs).toFixed(4)} kWh</td>
                  <td>
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={`Delete usage of ${record.name}`}
                      title="Delete history entry"
                      onClick={() => usageDispatch({ type: "delete", id: record.id })}
                    >
                      <Trash2 size={14} />
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {manual && <ManualUsageDialog onClose={() => setManual(false)} />}
      <Dialog open={confirmClear} onOpenChange={setConfirmClear}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete all usage history?</DialogTitle>
            <DialogDescription>
              This removes all appliance time entries and energy / bill records. Active timers and
              appliances are kept.
            </DialogDescription>
          </DialogHeader>
          <div className="flex justify-end gap-3">
            <Button variant="outline" onClick={() => setConfirmClear(false)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={() => {
                usageDispatch({ type: "clear" });
                state.entries
                  .filter((entry) => entry.kind === "usage")
                  .forEach((entry) => dispatch({ type: "remove", id: entry.id }));
                setConfirmClear(false);
              }}
            >
              Delete all history
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </section>
  );
}

type EstimateHistoryRow = {
  id: string;
  name: string;
  snapshot: ReturnType<typeof parseUsageHistory>[number];
  changeLabel: string;
};

export function ApplianceEstimateHistory() {
  const { state } = useWorkspace();
  const rows: EstimateHistoryRow[] = state.entries
    .filter((entry) => entry.kind === "appliance")
    .flatMap((appliance) => {
      const history = parseUsageHistory(appliance.fields["usageHistory"]);
      return history.map((snapshot, index) => {
        const previous = [...history.slice(0, index)]
          .reverse()
          .find((candidate) => candidate.kwh !== null);
        let changeLabel = "Initial saved estimate";
        if (previous && snapshot.kwh !== null && previous.kwh !== null) {
          const delta = snapshot.kwh - previous.kwh;
          const percent = previous.kwh > 0 ? (delta / previous.kwh) * 100 : null;
          changeLabel =
            Math.abs(delta) < 1e-6
              ? "No change"
              : `${delta > 0 ? "+" : ""}${formatKwh(Math.abs(delta))} kWh${
                  percent === null
                    ? ""
                    : ` (${delta > 0 ? "+" : ""}${percent.toFixed(0)}%)`
                } vs previous`;
        }
        return {
          id: `${appliance.id}:${snapshot.recordedAt}:${index}`,
          name: appliance.name,
          snapshot,
          changeLabel,
        };
      });
    })
    .sort((a, b) => b.snapshot.recordedAt - a.snapshot.recordedAt);

  return (
    <section className="mb-8">
      <PanelTitle
        title="Saved usage estimate history"
        description="Earlier saved monthly estimates and operating assumptions. Current values stay in each appliance; history is saved with it."
      />
      {rows.length === 0 ? (
        <p className="text-sm text-muted-foreground py-8 border-y border-dashed border-border">
          No saved estimate changes yet. Editing an appliance’s usage or operating assumptions
          records a new history entry.
        </p>
      ) : (
        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th>APPLIANCE</th>
                <th>SAVED</th>
                <th>MONTHLY ESTIMATE</th>
                <th>OPERATING ASSUMPTION</th>
                <th>CHANGE</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id}>
                  <td>{row.name}</td>
                  <td>{new Date(row.snapshot.recordedAt).toLocaleDateString()}</td>
                  <td>
                    {row.snapshot.kwh === null ? "Not set" : `${formatKwh(row.snapshot.kwh)} kWh`}
                  </td>
                  <td>
                    {describeSnapshotAssumption(row.snapshot)}
                    {row.snapshot.ratedWatts !== null && (
                      <small className="block text-muted-foreground mt-1">
                        {row.snapshot.ratedWatts} W rated
                      </small>
                    )}
                  </td>
                  <td>{row.changeLabel}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
