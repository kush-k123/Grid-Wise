import { useState, type FormEvent } from "react";
import { Clock3 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  formatKwh,
  monthlyEnergyKwh,
  suggestedUsagePattern,
  usageFieldsFor,
  usageFrequencies,
  usagePatternFromFields,
  type UsageFrequency,
} from "@/data/appliance-usage-estimate";
import type { WorkspaceEntry } from "@/data/workspace";
import { useWorkspace } from "./workspace-store";

const frequencyLabel: Record<UsageFrequency, string> = {
  daily: "day",
  weekly: "week",
  monthly: "month",
};

/**
 * Asks how an appliance is used and stores a monthly kWh estimate. The result
 * is a rated-power estimate, never a measured reading.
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
  const watts = Number(appliance.fields["power"]);
  const validWatts = Number.isFinite(watts) && watts > 0;
  const existing = usagePatternFromFields(appliance.fields);
  const suggested = suggestedUsagePattern(appliance);
  const [frequency, setFrequency] = useState<UsageFrequency>(
    existing?.frequency ?? suggested.frequency,
  );
  const [times, setTimes] = useState(String(existing?.timesPerPeriod ?? suggested.timesPerPeriod));
  const [hours, setHours] = useState(String(existing?.hoursPerUse ?? suggested.hoursPerUse));
  const [saving, setSaving] = useState(false);

  const timesNumber = Number(times);
  const hoursNumber = Number(hours);
  const validPattern =
    Number.isFinite(timesNumber) &&
    timesNumber > 0 &&
    Number.isFinite(hoursNumber) &&
    hoursNumber > 0;
  const kwh = validWatts ? monthlyEnergyKwh(watts, frequency, timesNumber, hoursNumber) : 0;

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!validWatts) {
      toast.error("Add the rated power first.");
      return;
    }
    if (!validPattern) {
      toast.error("Enter a use count and hours greater than zero.");
      return;
    }
    setSaving(true);
    try {
      await saveEntry({
        ...appliance,
        fields: {
          ...appliance.fields,
          ...usageFieldsFor(watts, {
            frequency,
            timesPerPeriod: timesNumber,
            hoursPerUse: hoursNumber,
          }),
        },
      });
      toast.success("Monthly use estimated and saved.");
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
      <DialogContent>
        <DialogHeader>
          <DialogTitle>How do you use your {appliance.name}?</DialogTitle>
          <DialogDescription>
            GridWise multiplies rated power by this pattern to estimate monthly kWh. It is an
            estimate, not a measurement, and you can change it any time.
          </DialogDescription>
        </DialogHeader>
        {!validWatts ? (
          <div className="space-y-4">
            <p className="text-sm text-muted-foreground">
              This appliance needs a rated power value before GridWise can estimate energy use. Add
              it in the appliance details first.
            </p>
            <div className="flex justify-end">
              <Button type="button" onClick={onClose}>
                Close
              </Button>
            </div>
          </div>
        ) : (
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
            <div className="rounded-md border border-border bg-accent/40 p-4" role="status">
              <p className="text-[10px] text-muted-foreground">Estimated monthly use</p>
              <p className="text-3xl mt-1 tabular-nums">
                {formatKwh(kwh)} <small className="text-xs text-muted-foreground">kWh/month</small>
              </p>
              <p className="text-[10px] text-muted-foreground mt-2">
                {watts} W × {validPattern ? timesNumber : 0} × {validPattern ? hoursNumber : 0} h
                per {frequencyLabel[frequency]}
              </p>
            </div>
            <div className="flex justify-end gap-3 pt-3 border-t border-border">
              <Button type="button" variant="outline" onClick={onClose}>
                Cancel
              </Button>
              <Button type="submit" disabled={saving || !validPattern}>
                <Clock3 />
                {saving ? "Saving…" : "Save usage"}
              </Button>
            </div>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
