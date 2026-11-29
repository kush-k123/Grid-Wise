import { Fragment, useRef, useState, type FormEvent } from "react";
import { Check, Plus } from "lucide-react";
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
  applianceCategories,
  getAppliancePreset,
  getAppliancePresets,
} from "@/data/appliance-presets";
import { applianceNeedsStickerPhoto, getApplianceStickerLocation } from "@/data/appliance-sticker";
import { entryDefinitions, type EntryKind, type WorkspaceEntry } from "@/data/workspace";
import type { ApplianceIdentification } from "@/lib/appliance-scan.functions";
import { AppliancePhotoScan } from "./appliance-photo-scan";
import { useWorkspace } from "./workspace-store";
import { useCity } from "./city-store";

export function EntryDialog({
  kind,
  entry,
  onClose,
  initialFields = {},
  onSaved,
}: {
  kind: EntryKind;
  entry?: WorkspaceEntry;
  onClose: () => void;
  initialFields?: Record<string, string>;
  onSaved?: (entry: WorkspaceEntry) => void;
}) {
  const { state, saveEntry, applianceSaving } = useWorkspace();
  const [submitting, setSubmitting] = useState(false);
  const { dataset } = useCity();
  const definition = entryDefinitions[kind];
  const [name, setName] = useState(entry?.name ?? "");
  const [fields, setFields] = useState<Record<string, string>>(
    entry?.fields ?? {
      ...(dataset && ["asset", "connection", "scenario", "report"].includes(kind)
        ? { cityId: String(dataset.city.id), cityName: dataset.city.name }
        : {}),
      ...initialFields,
    },
  );
  const [presetChoice, setPresetChoice] = useState(
    entry?.fields["presetId"] ?? (entry ? "custom" : ""),
  );
  const selectedCategory = fields["category"] ?? "";
  const availablePresets = kind === "appliance" ? getAppliancePresets(selectedCategory) : [];
  const selectedPreset = getAppliancePreset(selectedCategory, presetChoice);
  const categoryOptions =
    selectedCategory && !applianceCategories.includes(selectedCategory)
      ? [selectedCategory, ...applianceCategories]
      : applianceCategories;
  const hasSelectedAppliance = Boolean(
    presetChoice || selectedCategory || name.trim() || fields["manufacturer"] || fields["model"],
  );
  const stickerLocation =
    kind === "appliance" && applianceNeedsStickerPhoto(hasSelectedAppliance, fields["power"])
      ? getApplianceStickerLocation({
          name,
          category: selectedCategory,
          presetId: presetChoice,
        })
      : null;
  const stickerApplianceLabel = name.trim() || selectedPreset?.name || "selected appliance";

  function changeApplianceCategory(category: string) {
    const previousPreset = getAppliancePreset(selectedCategory, presetChoice);
    setPresetChoice("");
    setFields((current) => {
      const next: Record<string, string> = { ...current, category };
      delete next["presetId"];
      if (previousPreset) next["power"] = "";
      return next;
    });
    if (previousPreset && name === previousPreset.name) setName("");
  }

  function chooseAppliancePreset(id: string) {
    const preset = getAppliancePreset(selectedCategory, id);
    setPresetChoice(id);
    setFields((current) => {
      const next: Record<string, string> = { ...current };
      delete next["presetId"];
      if (preset) {
        next["presetId"] = preset.id;
        next["power"] = String(preset.watts);
      }
      return next;
    });
    if (preset && (!name.trim() || name === selectedPreset?.name)) setName(preset.name);
  }

  const suggestedName = useRef("");

  function applyScan(result: ApplianceIdentification) {
    const annual = result.annualEnergyKwh;
    const nextName =
      [result.manufacturer, result.model].filter(Boolean).join(" ") || result.category || "";
    setName((current) => {
      const trimmed = current.trim();
      if (trimmed && trimmed !== suggestedName.current) return current;
      suggestedName.current = nextName;
      return nextName;
    });
    setPresetChoice("custom");
    setFields((current) => {
      const next: Record<string, string> = { ...current };
      const priorModel = current["model"]?.trim().toLowerCase();
      const scannedModel = result.model?.trim().toLowerCase();
      const priorManufacturer = current["manufacturer"]?.trim().toLowerCase();
      const scannedManufacturer = result.manufacturer?.trim().toLowerCase();
      const changedModel = Boolean(
        priorModel &&
        scannedModel &&
        (priorModel !== scannedModel ||
          (priorManufacturer && scannedManufacturer && priorManufacturer !== scannedManufacturer)),
      );
      if (changedModel) {
        for (const key of [
          "power",
          "voltage",
          "annualEnergyKwh",
          "usage",
          "usageBasis",
          "usageFrequency",
          "usageTimesPerPeriod",
          "usageHoursPerUse",
          "ratedPowerSource",
        ]) {
          delete next[key];
        }
      }
      delete next["presetId"];
      if (result.category) next["category"] = result.category;
      if (result.manufacturer) next["manufacturer"] = result.manufacturer;
      if (result.model) next["model"] = result.model;
      if (result.ratedPowerW !== null) {
        next["power"] = String(result.ratedPowerW);
        next["ratedPowerSource"] = result.ratedPowerSource;
      }
      if (result.voltageV !== null) next["voltage"] = String(result.voltageV);
      next["annualEnergyKwh"] = annual === null ? "" : String(annual);
      if (annual === null) {
        if (
          /^Annual (?:catalog or photo|ENERGY STAR|photo|model recall)/i.test(
            next["usageBasis"] ?? "",
          )
        ) {
          next["usage"] = "";
          next["usageBasis"] = "";
        }
      } else {
        next["usage"] = (annual / 12).toFixed(1);
        next["usageBasis"] =
          result.annualEnergySource === "energy-star-catalog"
            ? "Annual ENERGY STAR rating divided by 12; not your household use"
            : "Annual photo rating divided by 12; not measured household use";
      }
      next["identificationConfidence"] = result.confidence;
      next["identificationEvidence"] = result.evidence ?? "";
      next["catalogSource"] = result.catalogMatch?.source ?? "";
      next["catalogMatchedModel"] = result.catalogMatch?.matchedModel ?? "";
      next["catalogMatchType"] = result.catalogMatch?.matchType ?? "";
      next["catalogSourceUrl"] = result.catalogMatch?.sourceUrl ?? "";
      return next;
    });
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    if (kind === "connection" && fields["from"] === fields["to"]) {
      toast.error("Choose two different assets.");
      return;
    }
    const savedFields = { ...fields };
    delete savedFields["presetId"];
    if (kind === "appliance" && selectedPreset) savedFields["presetId"] = selectedPreset.id;
    const generatedId =
      typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
        ? crypto.randomUUID()
        : `entry-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    const savedEntry: WorkspaceEntry = {
      id: entry?.id ?? generatedId,
      kind,
      name: name.trim(),
      fields: savedFields,
    };
    setSubmitting(true);
    try {
      await saveEntry(savedEntry);
      toast.success(`${entry ? "Updated" : "Added"} ${definition.label}`);
      onSaved?.(savedEntry);
      onClose();
    } catch (error) {
      toast.error(
        kind === "goal" && error instanceof Error
          ? error.message
          : `Could not save ${definition.label}. Please try again.`,
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent
        className={`max-h-[90vh] overflow-y-auto ${["asset", "connection", "scenario", "report"].includes(kind) ? "dark grid-theme" : ""}`}
      >
        <DialogHeader>
          <DialogTitle>
            {entry ? "Edit" : "Add"} {definition.label}
          </DialogTitle>
          <DialogDescription>
            {kind === "appliance"
              ? "Photograph the appliance information sticker or rating label to extract readable details. Review and edit every suggested field before saving. Appliances are saved in this browser."
              : "Enter your own details. Entries stay in this session only."}
          </DialogDescription>
        </DialogHeader>
        <form
          onSubmit={submit}
          onInvalid={(e) => {
            const target = e.target as HTMLInputElement | HTMLSelectElement;
            toast.error(
              target.validationMessage || "Please fill in the required appliance details.",
            );
          }}
          className="space-y-5"
        >
          {kind === "appliance" && (
            <AppliancePhotoScan
              onApply={applyScan}
              applianceLabel={stickerApplianceLabel}
              stickerLocation={stickerLocation}
            />
          )}
          <label className="block text-xs" htmlFor="entry-name">
            {kind === "usage" ? "Period or date" : kind === "appliance" ? "Appliance name" : "Name"}
            <input
              autoFocus
              id="entry-name"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full mt-2"
            />
          </label>
          <div className="form-grid">
            {definition.fields.map((field) => (
              <Fragment key={field.key}>
                <label htmlFor={`entry-${field.key}`}>
                  {field.label}
                  {field.required ? " *" : ""}
                  {kind === "connection" && (field.key === "from" || field.key === "to") ? (
                    <select
                      id={`entry-${field.key}`}
                      required
                      value={fields[field.key] ?? ""}
                      onChange={(e) => setFields((f) => ({ ...f, [field.key]: e.target.value }))}
                      className="w-full mt-2"
                    >
                      <option value="">Select asset</option>
                      {state.entries
                        .filter((e) => e.kind === "asset")
                        .map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.name}
                          </option>
                        ))}
                    </select>
                  ) : field.options ? (
                    <select
                      id={`entry-${field.key}`}
                      required={field.required}
                      value={fields[field.key] ?? ""}
                      onChange={(e) => {
                        if (kind === "appliance" && field.key === "category") {
                          changeApplianceCategory(e.target.value);
                        } else {
                          setFields((f) => ({ ...f, [field.key]: e.target.value }));
                        }
                      }}
                      className="w-full mt-2"
                    >
                      <option value="">Select {field.label.toLowerCase()}</option>
                      {(kind === "appliance" && field.key === "category"
                        ? categoryOptions
                        : field.options
                      ).map((option) => (
                        <option key={option}>{option}</option>
                      ))}
                    </select>
                  ) : field.type === "textarea" ? (
                    <textarea
                      id={`entry-${field.key}`}
                      rows={3}
                      value={fields[field.key] ?? ""}
                      onChange={(e) => setFields((f) => ({ ...f, [field.key]: e.target.value }))}
                      className="w-full mt-2 border border-border bg-card text-foreground rounded-md p-3 resize-y"
                    />
                  ) : (
                    <input
                      id={`entry-${field.key}`}
                      type={field.type ?? "text"}
                      required={field.required}
                      min={field.type === "number" ? 0 : undefined}
                      step={field.type === "number" ? "any" : undefined}
                      value={fields[field.key] ?? ""}
                      onChange={(e) => setFields((f) => ({ ...f, [field.key]: e.target.value }))}
                    />
                  )}
                </label>
                {kind === "appliance" && field.key === "category" && (
                  <label htmlFor="entry-device-preset">
                    Device
                    <select
                      id="entry-device-preset"
                      value={presetChoice}
                      disabled={!selectedCategory}
                      onChange={(e) => chooseAppliancePreset(e.target.value)}
                      className="w-full mt-2"
                    >
                      <option value="">
                        {selectedCategory ? "Select a device" : "Choose a category first"}
                      </option>
                      <option value="custom">Custom device / not listed</option>
                      {availablePresets.map((preset) => (
                        <option key={preset.id} value={preset.id}>
                          {preset.name} · {preset.watts} W
                        </option>
                      ))}
                    </select>
                  </label>
                )}
              </Fragment>
            ))}
          </div>
          {kind === "appliance" && (
            <p className="-mt-3 text-[11px] leading-5 text-muted-foreground">
              Preset wattages are typical starting points, not measurements. After saving, GridWise
              asks how often you use the appliance and estimates monthly kWh from its rated power.
            </p>
          )}
          <div className="flex justify-end gap-3 pt-3 border-t border-border">
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={submitting || applianceSaving}>
              {entry ? <Check /> : <Plus />}
              {submitting ? "Saving…" : entry ? "Save changes" : `Add ${definition.label}`}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
