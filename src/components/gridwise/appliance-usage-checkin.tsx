import { useState, type FormEvent } from "react";
import { Clock3 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ratedWatts } from "@/data/appliance-usage";
import { isEstimatedRatedPower } from "@/data/appliance-rated-power";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  durationToHours,
  durationUnits,
  formatKwh,
  formatRuntime,
  hoursToDuration,
  isCycleBasedAppliance,
  MAX_ENERGY_PER_CYCLE_KWH,
  MAX_HOURS_PER_PERIOD,
  MAX_USES_PER_PERIOD,
  monthlyCycleEnergyKwh,
  monthlyEnergyKwh,
  positiveNumber,
  suggestedUsagePattern,
  usageFrequencies,
  usageModeFromFields,
  usageScheduleFieldsFor,
  usageScheduleFromFields,
  usesPerMonth,
  validateUsageFields,
  type DurationUnit,
  type UsageFrequency,
  type UsageMode,
} from "@/data/appliance-usage-estimate";
import type { WorkspaceEntry } from "@/data/workspace";
import { useWorkspace } from "./workspace-store";

const frequencyLabel: Record<UsageFrequency, string> = {
  daily: "day",
  weekly: "week",
  monthly: "month",
};

const unitLabel: Record<DurationUnit, string> = {
  hours: "Hours",
  minutes: "Minutes",
  seconds: "Seconds",
};

/**
 * Asks how an appliance is used and stores a normalized monthly kWh estimate.
 * Runtime-based and cycle-based schedules stay distinct; cycle duration and
 * energy per cycle are never assumed without user input.
 */
export function ApplianceUsageCheckin({
  appliance,
  onClose,
  onSaved,
}: {
  appliance: WorkspaceEntry;
  onClose: () => void;
  onSaved?: (entry: WorkspaceEntry) => void;
}) {
  const { saveEntry } = useWorkspace();
  const watts = ratedWatts(appliance) ?? 0;
  const validWatts = Number.isFinite(watts) && watts > 0;
  const defaultMode: UsageMode = isCycleBasedAppliance(appliance) ? "cycle" : "runtime";
  const existing = usageScheduleFromFields(appliance.fields);
  const savedMode = existing?.mode ?? usageModeFromFields(appliance.fields, defaultMode);
  const suggested = suggestedUsagePattern(appliance);

  const [mode, setMode] = useState<UsageMode>(savedMode);
  const [frequency, setFrequency] = useState<UsageFrequency>(
    existing?.frequency ?? (defaultMode === "cycle" ? "weekly" : suggested.frequency),
  );
  const [times, setTimes] = useState(
    existing ? String(existing.timesPerPeriod) : defaultMode === "cycle" ? "" : String(suggested.timesPerPeriod),
  );
  const initialUnit: DurationUnit = existing?.durationUnit ?? "hours";
  const [durationUnit, setDurationUnit] = useState<DurationUnit>(initialUnit);
  const [duration, setDuration] = useState(
    existing?.hoursPerUse !== null && existing?.hoursPerUse !== undefined
      ? String(hoursToDuration(existing.hoursPerUse, initialUnit))
      : savedMode === "cycle"
        ? ""
        : String(hoursToDuration(suggested.hoursPerUse, initialUnit)),
  );
  const [energyPerCycle, setEnergyPerCycle] = useState(
    existing?.energyPerCycleKwh !== null && existing?.energyPerCycleKwh !== undefined
      ? String(existing.energyPerCycleKwh)
      : "",
  );
  const [saving, setSaving] = useState(false);

  const timesNumber = positiveNumber(times);
  const rawDuration = duration.trim();
  const durationValue = rawDuration ? positiveNumber(rawDuration) : null;
  const normalizedHours =
    durationValue !== null ? durationToHours(durationValue, durationUnit) : null;
  const rawCycleKwh = energyPerCycle.trim();
  const cycleKwhValue = mode === "cycle" && rawCycleKwh ? positiveNumber(rawCycleKwh) : null;

  const monthlyCount = timesNumber !== null ? usesPerMonth(frequency, timesNumber) : null;
  const candidateFields: Record<string, string> = {
    usageMode: mode,
    usageFrequency: frequency,
    usageTimesPerPeriod: times.trim(),
    usageHoursPerUse:
      normalizedHours !== null ? String(normalizedHours) : rawDuration ? rawDuration : "",
    usageDurationUnit: normalizedHours !== null || rawDuration ? durationUnit : "",
    usageEnergyPerCycleKwh: mode === "cycle" ? rawCycleKwh : "",
  };
  const validationIssues = validateUsageFields(candidateFields);
  const durationInvalid = Boolean(rawDuration && (durationValue === null || normalizedHours === null));
  const cycleKwhInvalid = Boolean(mode === "cycle" && rawCycleKwh && cycleKwhValue === null);
  const firstError = durationInvalid
    ? `Enter a valid duration in ${durationUnit} greater than zero.`
    : cycleKwhInvalid
      ? `Energy per cycle must be between 0 and ${MAX_ENERGY_PER_CYCLE_KWH} kWh.`
      : validationIssues[0]?.message ?? null;
  const isValid = firstError === null && timesNumber !== null;

  const kwh = !isValid
    ? null
    : mode === "cycle" && cycleKwhValue !== null
      ? monthlyCycleEnergyKwh(cycleKwhValue, frequency, timesNumber)
      : normalizedHours !== null && validWatts
        ? monthlyEnergyKwh(watts, frequency, timesNumber, normalizedHours)
        : null;

  function changeUnit(nextUnit: DurationUnit) {
    if (nextUnit === durationUnit) return;
    if (durationValue !== null && normalizedHours !== null) {
      setDuration(String(hoursToDuration(normalizedHours, nextUnit)));
    }
    setDurationUnit(nextUnit);
  }

  function changeMode(nextMode: UsageMode) {
    if (nextMode === mode) return;
    setMode(nextMode);
    if (nextMode === "runtime") {
      setEnergyPerCycle("");
    }
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!isValid || timesNumber === null) {
      toast.error(firstError ?? "Enter a valid usage schedule.");
      return;
    }
    setSaving(true);
    try {
      const usageFields = usageScheduleFieldsFor(validWatts ? watts : null, {
        mode,
        frequency,
        timesPerPeriod: timesNumber,
        hoursPerUse: normalizedHours,
        energyPerCycleKwh: mode === "cycle" ? cycleKwhValue : null,
        durationUnit,
      });
      const savedEntry: WorkspaceEntry = {
        ...appliance,
        fields: {
          ...appliance.fields,
          ...usageFields,
        },
      };
      await saveEntry(savedEntry);
      toast.success(
        kwh !== null
          ? "Monthly use estimated and saved."
          : mode === "cycle"
            ? "Cycle frequency saved. Add cycle duration or kWh per cycle to estimate monthly kWh."
            : "Usage pattern saved. Add rated power to calculate monthly kWh.",
      );
      onSaved?.(savedEntry);
      onClose();
    } catch {
      toast.error("Could not save this usage estimate. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  const maxUses = MAX_USES_PER_PERIOD[frequency];
  const maxPeriodHours = MAX_HOURS_PER_PERIOD[frequency];

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>How do you use your {appliance.name}?</DialogTitle>
          <DialogDescription>
            {mode === "cycle"
              ? "Record how many cycles you run per day, week, or month. Cycle duration and kWh per cycle are optional and never assumed."
              : "GridWise normalizes runtime to hours and multiplies by rated power to estimate monthly kWh. It is an estimate, not a measurement."}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-5">
          <div>
            <p className="text-xs mb-2">How should this appliance be tracked?</p>
            <div className="grid grid-cols-2 gap-2">
              <Button
                type="button"
                variant={mode === "runtime" ? "secondary" : "outline"}
                aria-pressed={mode === "runtime"}
                onClick={() => changeMode("runtime")}
              >
                By runtime
              </Button>
              <Button
                type="button"
                variant={mode === "cycle" ? "secondary" : "outline"}
                aria-pressed={mode === "cycle"}
                onClick={() => changeMode("cycle")}
              >
                By cycles
              </Button>
            </div>
          </div>
          <div>
            <p className="text-xs mb-2">
              {mode === "cycle" ? "How often do you run cycles?" : "How often do you use it?"}
            </p>
            <div className="grid grid-cols-3 gap-2">
              {usageFrequencies.map((option) => (
                <Button
                  key={option}
                  type="button"
                  variant={option === frequency ? "secondary" : "outline"}
                  aria-pressed={option === frequency}
                  onClick={() => setFrequency(option)}
                >
                  {option === "daily" ? "Daily" : option === "weekly" ? "Weekly" : "Monthly"}
                </Button>
              ))}
            </div>
          </div>
          <label className="block text-xs">
            {mode === "cycle"
              ? `Cycles per ${frequencyLabel[frequency]}`
              : `Times per ${frequencyLabel[frequency]}`}
            <input
              className="w-full mt-2"
              type="number"
              min="0.01"
              max={maxUses}
              step="any"
              required
              value={times}
              onChange={(event) => setTimes(event.target.value)}
            />
            {monthlyCount !== null && (
              <span className="mt-1 block text-[10px] text-muted-foreground">
                {monthlyCount.toFixed(1)} {mode === "cycle" ? "cycles" : "uses"} per month
              </span>
            )}
          </label>
          <div className="grid grid-cols-[minmax(0,1fr)_120px] gap-3 items-end">
            <label className="text-xs">
              {mode === "cycle" ? "Cycle duration (optional)" : "Duration per use"}
              <input
                className="w-full mt-2"
                type="number"
                min="0.0001"
                max={
                  durationUnit === "hours"
                    ? maxPeriodHours
                    : durationUnit === "minutes"
                      ? maxPeriodHours * 60
                      : maxPeriodHours * 3600
                }
                step="any"
                required={mode === "runtime"}
                value={duration}
                onChange={(event) => setDuration(event.target.value)}
              />
            </label>
            <label className="text-xs">
              Unit
              <select
                aria-label="Duration unit"
                className="w-full mt-2"
                value={durationUnit}
                onChange={(event) => changeUnit(event.target.value as DurationUnit)}
              >
                {durationUnits.map((unit) => (
                  <option key={unit} value={unit}>
                    {unitLabel[unit]}
                  </option>
                ))}
              </select>
            </label>
          </div>
          {mode === "cycle" && (
            <label className="block text-xs">
              Energy per cycle (kWh, optional)
              <input
                className="w-full mt-2"
                type="number"
                min="0.001"
                max={MAX_ENERGY_PER_CYCLE_KWH}
                step="any"
                value={energyPerCycle}
                onChange={(event) => setEnergyPerCycle(event.target.value)}
              />
              <span className="mt-1 block text-[10px] text-muted-foreground">
                Enter either cycle duration or kWh per cycle—leave both blank to store cycle
                frequency only.
              </span>
            </label>
          )}
          <p className="text-[11px] leading-5 text-muted-foreground">
            {mode === "cycle"
              ? "GridWise never assumes a default cycle length or kWh per cycle."
              : "For an always-on appliance, enter 1 use per day and 24 hours each."}
          </p>
          {firstError && (times.trim() || rawDuration || rawCycleKwh) && (
            <p role="alert" className="text-xs text-destructive">
              {firstError}
            </p>
          )}
          <div className="rounded-md border border-border bg-accent/40 p-4" role="status">
            <p className="text-[10px] text-muted-foreground">Estimated monthly use</p>
            <p className="text-3xl mt-1 tabular-nums">
              {kwh === null ? "—" : formatKwh(kwh)}{" "}
              <small className="text-xs text-muted-foreground">kWh/month</small>
            </p>
            {mode === "cycle" && cycleKwhValue !== null && monthlyCount !== null ? (
              <p className="text-[10px] text-muted-foreground mt-2">
                {monthlyCount.toFixed(1)} cycles/month × {cycleKwhValue} kWh per cycle
              </p>
            ) : mode === "cycle" && normalizedHours === null ? (
              <p className="text-[10px] text-muted-foreground mt-2">
                {monthlyCount !== null
                  ? `${monthlyCount.toFixed(1)} cycles/month · add cycle duration or kWh per cycle to estimate kWh.`
                  : "Enter cycles per period to save your cycle schedule."}
              </p>
            ) : validWatts && normalizedHours !== null && timesNumber !== null ? (
              <p className="text-[10px] text-muted-foreground mt-2">
                {watts} W{isEstimatedRatedPower(appliance.fields) ? " estimated" : ""} ×{" "}
                {timesNumber} × {formatRuntime(normalizedHours, durationUnit)}
                {durationUnit !== "hours" ? ` (${normalizedHours} h)` : ""} per{" "}
                {frequencyLabel[frequency]}
              </p>
            ) : (
              <p className="text-[10px] text-muted-foreground mt-2">
                Add rated power to calculate this appliance’s monthly kWh.
              </p>
            )}
          </div>
          <div className="flex justify-end gap-3 pt-3 border-t border-border">
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving || !isValid}>
              <Clock3 />
              {saving ? "Saving…" : "Save usage"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
