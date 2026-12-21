import { useState, type FormEvent } from "react";
import { Clock3 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ratedWatts } from "@/data/appliance-usage";
import {
  operatingAssumption,
  validateOperatingAssumptionInputs,
} from "@/data/appliance-assumptions";
import { compareApplianceUsage } from "@/data/appliance-usage-history";
import {
  formatKwh,
  monthlyEnergyKwh,
  suggestedUsagePattern,
  usageFieldsFor,
  usageFrequencies,
  usagePatternFromFields,
  type UsageFrequency,
} from "@/data/appliance-usage-estimate";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { WorkspaceEntry } from "@/data/workspace";
import { useWorkspace } from "./workspace-store";

const frequencyLabel: Record<UsageFrequency, string> = {
  daily: "day",
  weekly: "week",
  monthly: "month",
};

function roundWatts(value: number): number {
  return Math.round(value * 10) / 10;
}

/**
 * Asks how an appliance is used and stores a monthly kWh estimate. The result
 * is an operating-power estimate, never a measured reading.
 */
export function ApplianceUsageCheckin({
  appliance,
  onClose,
  onSaved,
}: {
  appliance: WorkspaceEntry;
  onClose: () => void;
  onSaved?: () => void;
}) {
  const { saveEntry } = useWorkspace();
  const rated = ratedWatts(appliance);
  const existing = usagePatternFromFields(appliance.fields);
  const suggested = suggestedUsagePattern(appliance);
  const [frequency, setFrequency] = useState<UsageFrequency>(
    existing?.frequency ?? suggested.frequency,
  );
  const [times, setTimes] = useState(String(existing?.timesPerPeriod ?? suggested.timesPerPeriod));
  const [hours, setHours] = useState(String(existing?.hoursPerUse ?? suggested.hoursPerUse));
  const [averagePower, setAveragePower] = useState(appliance.fields["averagePowerW"] ?? "");
  const [dutyCycle, setDutyCycle] = useState(appliance.fields["dutyCyclePercent"] ?? "");
  const [saving, setSaving] = useState(false);

  const previewFields = { ...appliance.fields };
  if (averagePower.trim()) previewFields["averagePowerW"] = averagePower.trim();
  else delete previewFields["averagePowerW"];
  if (dutyCycle.trim()) previewFields["dutyCyclePercent"] = dutyCycle.trim();
  else delete previewFields["dutyCyclePercent"];
  const assumptions = operatingAssumption({ name: appliance.name, fields: previewFields });
  const assumptionIssues = validateOperatingAssumptionInputs(previewFields);
  const comparison = compareApplianceUsage(appliance);

  const timesNumber = Number(times);
  const hoursNumber = Number(hours);
  const validPattern =
    Number.isFinite(timesNumber) &&
    timesNumber > 0 &&
    Number.isFinite(hoursNumber) &&
    hoursNumber > 0;
  const validAssumption = assumptions !== null && assumptionIssues.length === 0;
  const kwh =
    assumptions !== null && validAssumption && validPattern
      ? monthlyEnergyKwh(assumptions.averageWatts, frequency, timesNumber, hoursNumber)
      : null;

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!validPattern) {
      toast.error("Enter a use count and hours greater than zero.");
      return;
    }
    if (assumptionIssues.length > 0) {
      toast.error(assumptionIssues[0]!);
      return;
    }
    if (!assumptions) {
      toast.error("Add rated power, an average operating power, or a duty cycle first.");
      return;
    }
    setSaving(true);
    try {
      const nextFields = { ...appliance.fields };
      if (averagePower.trim()) nextFields["averagePowerW"] = averagePower.trim();
      else delete nextFields["averagePowerW"];
      if (dutyCycle.trim()) nextFields["dutyCyclePercent"] = dutyCycle.trim();
      else delete nextFields["dutyCyclePercent"];
      Object.assign(
        nextFields,
        validPattern
          ? usageFieldsFor(
              assumptions.averageWatts,
              {
                frequency,
                timesPerPeriod: timesNumber,
                hoursPerUse: hoursNumber,
              },
              assumptions,
            )
          : {
              usageFrequency: frequency,
              usageTimesPerPeriod: String(timesNumber),
              usageHoursPerUse: String(hoursNumber),
              usage: "",
              usageBasis: "Usage pattern saved; add rated power or operating assumptions",
            },
      );
      await saveEntry({ ...appliance, fields: nextFields });
      toast.success(
        validPattern
          ? "Monthly use estimated and saved."
          : "Usage pattern saved. Add rated power or operating assumptions to calculate monthly kWh.",
      );
      onSaved?.();
      onClose();
    } catch {
      toast.error("Could not save this usage estimate. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>How do you use your {appliance.name}?</DialogTitle>
          <DialogDescription>
            GridWise multiplies estimated average operating power by this pattern to estimate
            monthly kWh. It is an estimate, not a measurement, and you can change it any time.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-5">
          <div>
            <p className="text-xs mb-2">How often do you use it?</p>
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
          <div className="grid grid-cols-2 gap-4">
            <label className="text-xs">
              Times per {frequencyLabel[frequency]}
              <input
                className="w-full mt-2"
                type="number"
                min="1"
                step="any"
                required
                value={times}
                onChange={(event) => setTimes(event.target.value)}
              />
            </label>
            <label className="text-xs">
              Hours per use
              <input
                className="w-full mt-2"
                type="number"
                min="0.01"
                step="any"
                required
                value={hours}
                onChange={(event) => setHours(event.target.value)}
              />
            </label>
          </div>
          <p className="text-[11px] leading-5 text-muted-foreground">
            For an always-on appliance, enter 1 use per day and 24 hours each.
          </p>
          <details
            className="rounded-md border border-border p-4"
            open={Boolean(averagePower.trim() || dutyCycle.trim())}
          >
            <summary className="cursor-pointer text-xs font-medium">
              Operating assumptions (optional)
            </summary>
            <p className="mt-2 text-[11px] leading-5 text-muted-foreground">
              Rated power is the nameplate maximum. For appliances that cycle or idle, optionally
              enter a typical average operating power or duty cycle. Leave both blank to use a
              labeled typical cycling estimate when available, or rated power otherwise.
            </p>
            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="text-xs" htmlFor="usage-average-power">
                Average operating power (W)
                <input
                  id="usage-average-power"
                  className="w-full mt-2"
                  type="number"
                  min="0.01"
                  max="30000"
                  step="any"
                  placeholder="Optional"
                  value={averagePower}
                  onChange={(event) => setAveragePower(event.target.value)}
                />
              </label>
              <label className="text-xs" htmlFor="usage-duty-cycle">
                Duty cycle (% of rated power)
                <input
                  id="usage-duty-cycle"
                  className="w-full mt-2"
                  type="number"
                  min="1"
                  max="100"
                  step="any"
                  placeholder="Optional"
                  value={dutyCycle}
                  onChange={(event) => setDutyCycle(event.target.value)}
                />
              </label>
            </div>
            <p className="mt-2 text-[11px] leading-5 text-muted-foreground">
              {averagePower.trim()
                ? "Average operating power takes precedence over duty cycle."
                : "Duty cycle multiplies rated power by your assumed share of active time."}
            </p>
          </details>
          {assumptionIssues.length > 0 && (
            <p role="alert" className="text-xs text-destructive">
              {assumptionIssues[0]}
            </p>
          )}
          <div className="rounded-md border border-border bg-accent/40 p-4" role="status">
            <p className="text-[10px] text-muted-foreground">Estimated monthly use</p>
            <p className="text-3xl mt-1 tabular-nums">
              {kwh === null ? "—" : formatKwh(kwh)}{" "}
              <small className="text-xs text-muted-foreground">kWh/month</small>
            </p>
            {assumptions ? (
              <>
                <p className="text-[10px] text-muted-foreground mt-2">
                  {roundWatts(assumptions.averageWatts)} W est. average × {timesNumber} ×{" "}
                  {hoursNumber} h per {frequencyLabel[frequency]}
                </p>
                <p className="text-[10px] text-muted-foreground mt-1">
                  Rated power: {rated === null ? "not set" : `${rated} W`} ·{" "}
                  {assumptions.label}
                </p>
                <p className="text-[10px] leading-4 text-muted-foreground mt-1">
                  {assumptions.note}
                </p>
              </>
            ) : (
              <p className="text-[10px] text-muted-foreground mt-2">
                Add rated power, an average operating power, or a duty cycle to calculate this
                appliance’s monthly kWh.
              </p>
            )}
          </div>
          {comparison.previousKwh !== null && (
            <p className="text-[11px] leading-5 text-muted-foreground">
              Previous saved estimate: {formatKwh(comparison.previousKwh)} kWh/month
              {comparison.previousAt
                ? ` (${new Date(comparison.previousAt).toLocaleDateString()})`
                : ""}
              .
            </p>
          )}
          <div className="flex justify-end gap-3 pt-3 border-t border-border">
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving || !validPattern || !validAssumption}>
              <Clock3 />
              {saving ? "Saving…" : "Save usage"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
