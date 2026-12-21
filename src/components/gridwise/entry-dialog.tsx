import { Fragment, useEffect, useRef, useState, type FormEvent } from "react";
import { Check, LoaderCircle, Plus, Sparkles } from "lucide-react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { getAppliancePreset } from "@/data/appliance-presets";
import { applianceNeedsStickerPhoto, getApplianceStickerLocation } from "@/data/appliance-sticker";
import { cleanApplianceText, entryDefinitions, normalizeApplianceFields, type EntryKind, type WorkspaceEntry } from "@/data/workspace";
import { categoryRatedPower, ratedPowerSourceLabel } from "@/data/appliance-rated-power";
import {
  operatingAssumption,
  validateApplianceNumericFields,
} from "@/data/appliance-assumptions";
import { validateUsageHistoryField } from "@/data/appliance-usage-history";
import {
  usageFieldsFor,
  usagePatternFromFields,
} from "@/data/appliance-usage-estimate";
import type { ApplianceIdentification } from "@/lib/appliance-scan.functions";
import { AppliancePhotoScan } from "./appliance-photo-scan";
import { useWorkspace } from "./workspace-store";
import { useCity } from "./city-store";
import {
  getAiGoalQuota,
  suggestEnergyGoal,
  type GoalSuggestionHistory,
} from "@/lib/goal-suggestion.functions";
import { costPerKwhFromRecords } from "@/data/savings-suggestions";
import { MAX_AI_GOALS_PER_DAY } from "@/data/workspace";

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
  const { state, saveEntry, applianceSaving, recentAiGoalSuggestions, recordAiGoalSuggestion } =
    useWorkspace();
  const [submitting, setSubmitting] = useState(false);
  const [generatingGoal, setGeneratingGoal] = useState(false);
  const [goalSuggestionError, setGoalSuggestionError] = useState<string | null>(null);
  const [aiGoalQuota, setAiGoalQuota] = useState<{
    used: number;
    limit: number;
    scope: "network" | "shared";
  } | null>(null);
  const [aiQuotaLoading, setAiQuotaLoading] = useState(kind === "goal" && !entry);
  const [aiQuotaError, setAiQuotaError] = useState<string | null>(null);
  const suggestGoal = useServerFn(suggestEnergyGoal);
  const loadGoalQuota = useServerFn(getAiGoalQuota);
  const { dataset } = useCity();
  const definition = entryDefinitions[kind];
  const [name, setName] = useState(entry?.name ?? "");
  const [fields, setFields] = useState<Record<string, string>>(
    (entry?.kind === "appliance" ? normalizeApplianceFields(entry.fields) : entry?.fields) ?? {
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
  const selectedPreset = getAppliancePreset(selectedCategory, presetChoice);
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

  useEffect(() => {
    if (kind !== "appliance") return;
    setFields((current) => {
      const source = current["ratedPowerSource"];
      const power = current["power"]?.trim() ?? "";
      if (source === "user-cleared") return current;
      if (power && source !== "category-estimate") {
        if (source) return current;
        return { ...current, ratedPowerSource: "user-entry" };
      }
      const fallback = categoryRatedPower(current["category"]);
      if (fallback === null) {
        if (source !== "category-estimate") return current;
        return { ...current, power: "", ratedPowerSource: "" };
      }
      const nextPower = String(fallback);
      if (power === nextPower && source === "category-estimate") return current;
      return { ...current, power: nextPower, ratedPowerSource: "category-estimate" };
    });
  }, [kind, fields["category"], fields["power"], fields["ratedPowerSource"]]);

  function updateField(key: string, value: string) {
    setFields((current) => {
      const next = { ...current, [key]: value };
      if (kind === "goal" && key === "notes") delete next["aiAction"];
      return next;
    });
  }

  useEffect(() => {
    if (kind !== "goal" || entry) {
      setAiQuotaLoading(false);
      return;
    }
    let active = true;
    setAiQuotaLoading(true);
    setAiQuotaError(null);
    void loadGoalQuota({
      data: { timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC" },
    })
      .then((quota) => {
        if (active) {
          setAiGoalQuota(quota);
          setAiQuotaError(null);
        }
      })
      .catch(() => {
        if (active) {
          setAiGoalQuota(null);
          setAiQuotaError(
            "Could not check the AI generation limit. Try again shortly; manual goal creation is still available.",
          );
        }
      })
      .finally(() => {
        if (active) setAiQuotaLoading(false);
      });
    return () => {
      active = false;
    };
  }, [kind, entry, loadGoalQuota]);

  async function makeGoalWithAi() {
    setGeneratingGoal(true);
    setGoalSuggestionError(null);
    try {
      if (!aiGoalQuota || aiQuotaError) {
        throw new Error(
          aiQuotaError ?? "Could not check the AI generation limit. Try again shortly.",
        );
      }
      const aiFieldKeys = [
        "category",
        "power",
        "ratedPowerSource",
        "usage",
        "usageBasis",
        "usageFrequency",
        "usageTimesPerPeriod",
        "usageHoursPerUse",
        "averagePowerW",
        "dutyCyclePercent",
        "usageHistory",
      ];
      const appliances = state.entries
        .filter(
          (item): item is WorkspaceEntry & { kind: "appliance" } => item.kind === "appliance",
        )
        .map((item) => ({
          ...item,
          fields: Object.fromEntries(
            aiFieldKeys.map((key) => [key, item.fields[key] ?? ""]),
          ),
        }));
      const savedGoals: GoalSuggestionHistory[] = state.entries
        .filter((item) => item.kind === "goal")
        .map((goal) => ({
          title: goal.name.trim().slice(0, 120),
          ...(goal.fields["applianceId"]
            ? { applianceId: goal.fields["applianceId"].slice(0, 120) }
            : {}),
          ...(goal.fields["applianceName"]
            ? { applianceName: goal.fields["applianceName"].slice(0, 120) }
            : {}),
          ...(goal.fields["suggestionId"]
            ? { suggestionId: goal.fields["suggestionId"].slice(0, 160) }
            : {}),
          ...(goal.fields["aiAction"] ? { action: goal.fields["aiAction"].slice(0, 120) } : {}),
        }))
        .filter((goal) => goal.title.length > 0)
        .slice(-200);
      const electricityRate = costPerKwhFromRecords(state.entries).rate;
      const result = await suggestGoal({
        data: {
          appliances,
          electricityRate,
          savedGoals,
          recentSuggestions: recentAiGoalSuggestions,
          timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
        },
      });
      const draft = result.draft;
      if (draft.applianceId && draft.action) {
        recordAiGoalSuggestion({
          applianceId: draft.applianceId,
          ...(draft.applianceName ? { applianceName: draft.applianceName } : {}),
          ...(draft.suggestionId ? { suggestionId: draft.suggestionId } : {}),
          title: draft.title,
          action: draft.action,
        });
      }
      setAiGoalQuota(result.quota);
      setAiQuotaError(null);
      setName(draft.title);
      setFields((current) => ({
        ...current,
        notes: draft.description,
        ...(draft.applianceId ? { applianceId: draft.applianceId } : {}),
        ...(draft.applianceName ? { applianceName: draft.applianceName } : {}),
        ...(draft.action ? { aiAction: draft.action } : {}),
        ...(draft.monthlyKwh !== undefined ? { monthlyKwh: String(draft.monthlyKwh) } : {}),
        ...(draft.monthlyCost !== undefined ? { monthlyCost: String(draft.monthlyCost) } : {}),
        ...(draft.basis ? { basis: draft.basis } : {}),
        ...(draft.suggestionId ? { suggestionId: draft.suggestionId } : {}),
      }));
    } catch (error) {
      if (error instanceof Error && /used all \d+ AI goal suggestions/.test(error.message)) {
        setAiGoalQuota({
          used: aiGoalQuota?.limit ?? MAX_AI_GOALS_PER_DAY,
          limit: aiGoalQuota?.limit ?? MAX_AI_GOALS_PER_DAY,
          scope: /for this network today/.test(error.message) ? "network" : "shared",
        });
      }
      setGoalSuggestionError(
        error instanceof Error
          ? error.message
          : "Could not make a goal suggestion. You can still enter a goal manually.",
      );
      try {
        const quota = await loadGoalQuota({
          data: { timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC" },
        });
        setAiGoalQuota(quota);
        setAiQuotaError(null);
      } catch {
        setAiQuotaError(
          "Could not check the AI generation limit. Try again shortly; manual goal creation is still available.",
        );
      }
    } finally {
      setGeneratingGoal(false);
    }
  }

  const suggestedName = useRef("");
  const applianceAssumptionPreview =
    kind === "appliance" ? operatingAssumption({ name, fields }) : null;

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
          "averagePowerW",
          "dutyCyclePercent",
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
    if (kind === "appliance") {
      Object.assign(savedFields, normalizeApplianceFields(savedFields));
      for (const key of ["averagePowerW", "dutyCyclePercent"]) {
        const trimmed = savedFields[key]?.trim() ?? "";
        if (trimmed) savedFields[key] = trimmed;
        else delete savedFields[key];
      }
      const issues = [
        ...validateApplianceNumericFields(savedFields),
        ...validateUsageHistoryField(savedFields["usageHistory"]),
      ];
      if (issues.length > 0) {
        toast.error(issues[0]!);
        return;
      }
      const pattern = usagePatternFromFields(savedFields);
      const assumption = operatingAssumption({ name: name.trim(), fields: savedFields });
      if (pattern && assumption) {
        Object.assign(
          savedFields,
          usageFieldsFor(assumption.averageWatts, pattern, assumption),
        );
      }
    }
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
          {kind === "goal" && !entry && (
            <section className="space-y-2">
              <Button
                type="button"
                variant="outline"
                className="w-full sm:w-auto"
                disabled={
                  generatingGoal ||
                  submitting ||
                  aiQuotaLoading ||
                  Boolean(aiQuotaError) ||
                  !aiGoalQuota ||
                  (aiGoalQuota !== null && aiGoalQuota.used >= aiGoalQuota.limit)
                }
                onClick={() => void makeGoalWithAi()}
                aria-busy={generatingGoal}
              >
                {generatingGoal ? <LoaderCircle className="animate-spin" /> : <Sparkles />}
                {generatingGoal ? "Making a suggestion…" : "Make with AI"}
              </Button>
              {aiQuotaLoading && (
                <p className="text-xs text-muted-foreground" role="status" aria-live="polite">
                  Checking today’s AI goal limit…
                </p>
              )}
              {aiQuotaError && (
                <p className="text-xs text-destructive" role="alert">
                  {aiQuotaError}
                </p>
              )}
              {aiGoalQuota && aiGoalQuota.used < aiGoalQuota.limit && (
                <p className="text-xs text-muted-foreground">
                  {aiGoalQuota.limit - aiGoalQuota.used} of {aiGoalQuota.limit} AI drafts left
                  today.{" "}
                  {aiGoalQuota.scope === "network"
                    ? "The server limit is shared by requests from the same network; it is not account-based."
                    : "The server is using a shared limit because it cannot identify the client network."}{" "}
                  Manual goals are unlimited.
                </p>
              )}
              {aiGoalQuota && aiGoalQuota.used >= aiGoalQuota.limit && (
                <p className="text-xs text-muted-foreground" role="status">
                  You’ve used all {aiGoalQuota.limit} AI goal suggestions for today. This limit
                  {aiGoalQuota.scope === "network"
                    ? " is shared by requests from the same network"
                    : " is shared by unidentified requests on this server"}{" "}
                  and resets tomorrow in your local time. Manual goal creation is still available.
                </p>
              )}
              {generatingGoal && (
                <p className="text-xs text-muted-foreground" role="status" aria-live="polite">
                  Looking at your appliance and usage details…
                </p>
              )}
              {goalSuggestionError && (
                <p className="text-xs text-destructive" role="alert">
                  {goalSuggestionError} You can still enter a goal manually.
                </p>
              )}
            </section>
          )}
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
              onChange={(e) => {
                setName(e.target.value);
                if (kind === "goal") {
                  setFields((current) => {
                    const next = { ...current };
                    delete next["aiAction"];
                    return next;
                  });
                }
              }}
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
                        setFields((f) => ({ ...f, [field.key]: e.target.value }));
                      }}
                      className="w-full mt-2"
                    >
                      <option value="">Select {field.label.toLowerCase()}</option>
                      {field.options.map((option) => (
                        <option key={option}>{option}</option>
                      ))}
                    </select>
                  ) : field.type === "textarea" ? (
                    <textarea
                      id={`entry-${field.key}`}
                      rows={3}
                      value={fields[field.key] ?? ""}
                      onChange={(e) => updateField(field.key, e.target.value)}
                      className="w-full mt-2 border border-border bg-card text-foreground rounded-md p-3 resize-y"
                    />
                  ) : (
                    <input
                      id={`entry-${field.key}`}
                      type={field.type ?? "text"}
                      required={field.required}
                      maxLength={kind === "appliance" && field.key === "category" ? 80 : undefined}
                      min={field.type === "number" ? (kind === "appliance" && field.key === "power" ? 0.01 : 0) : undefined}
                      max={kind === "appliance" && field.key === "power" ? 30000 : undefined}
                      step={field.type === "number" ? "any" : undefined}
                      value={fields[field.key] ?? ""}
                      onChange={(e) => setFields((f) => {
                        const value = kind === "appliance" && field.key === "category" ? cleanApplianceText(e.target.value, 80) : e.target.value;
                        return kind === "appliance" && field.key === "power"
                          ? { ...f, power: value, ratedPowerSource: value.trim() ? "user-entry" : "user-cleared" }
                          : { ...f, [field.key]: value, ...(kind === "appliance" && field.key === "category" && f.ratedPowerSource === "user-cleared" ? { ratedPowerSource: "" } : {}) };
                      })}
                    />
                  )}
                </label>
                {kind === "appliance" && field.key === "power" && fields["ratedPowerSource"] && (
                  <p className={`col-span-full -mt-2 text-xs ${fields["ratedPowerSource"] === "category-estimate" ? "text-amber-700 dark:text-amber-300" : "text-muted-foreground"}`}>
                    {fields["ratedPowerSource"] === "category-estimate"
                      ? `${fields["power"]} W is an approximate category estimate. Edit or clear it; it is not measured.`
                      : ratedPowerSourceLabel(fields["ratedPowerSource"])}
                  </p>
                )}
                {kind === "appliance" && field.key === "room" && fields["room"] === "Other" && (
                  <label htmlFor="entry-custom-room">
                    Room name *
                    <input id="entry-custom-room" required maxLength={80} value={fields["customRoom"] ?? ""}
                      onChange={(e) => setFields((f) => ({ ...f, customRoom: cleanApplianceText(e.target.value, 80) }))} />
                  </label>
                )}
              </Fragment>
            ))}
          </div>
          {kind === "appliance" && (
            <details
              className="rounded-md border border-border p-4"
              open={Boolean(fields["averagePowerW"]?.trim() || fields["dutyCyclePercent"]?.trim())}
            >
              <summary className="cursor-pointer text-xs font-medium">
                Operating assumptions (optional)
              </summary>
              <p className="mt-2 text-[11px] leading-5 text-muted-foreground">
                Rated power is the nameplate rating. If the appliance cycles or idles, you can
                optionally enter an estimated average operating power or duty cycle instead of
                treating rated power as continuous. These are estimates, not measurements.
              </p>
              <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="text-xs" htmlFor="entry-average-power">
                  Average operating power (W)
                  <input
                    id="entry-average-power"
                    type="number"
                    min="0.01"
                    max="30000"
                    step="any"
                    placeholder="Optional"
                    className="mt-2 w-full"
                    value={fields["averagePowerW"] ?? ""}
                    onChange={(event) =>
                      setFields((current) => ({
                        ...current,
                        averagePowerW: event.target.value,
                      }))
                    }
                  />
                </label>
                <label className="text-xs" htmlFor="entry-duty-cycle">
                  Duty cycle (% of rated power)
                  <input
                    id="entry-duty-cycle"
                    type="number"
                    min="1"
                    max="100"
                    step="any"
                    placeholder="Optional"
                    className="mt-2 w-full"
                    value={fields["dutyCyclePercent"] ?? ""}
                    onChange={(event) =>
                      setFields((current) => ({
                        ...current,
                        dutyCyclePercent: event.target.value,
                      }))
                    }
                  />
                </label>
              </div>
              <p className="mt-3 text-[11px] leading-5 text-muted-foreground">
                {fields["averagePowerW"]?.trim()
                  ? "Average operating power takes precedence over duty cycle."
                  : "Leave both blank to use rated power, with a clearly labeled typical duty-cycle estimate for cycling appliance types."}
              </p>
              {applianceAssumptionPreview && (
                <p className="mt-1 text-[11px] leading-5 text-muted-foreground">
                  Estimated operating power: {Math.round(applianceAssumptionPreview.averageWatts * 10) / 10} W ·{" "}
                  {applianceAssumptionPreview.label}
                </p>
              )}
            </details>
          )}
          {kind === "goal" && (fields["monthlyKwh"] || fields["monthlyCost"]) && (
            <section className="space-y-3 rounded-md border border-border p-4">
              <div>
                <h3 className="text-sm font-medium">Estimated monthly savings</h3>
                <p className="mt-1 text-xs text-muted-foreground">
                  Based on your saved appliance use and electricity rate. Review or edit these
                  estimates.
                </p>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="text-xs" htmlFor="goal-estimated-kwh">
                  Estimated energy savings (kWh/month)
                  <input
                    id="goal-estimated-kwh"
                    type="number"
                    min="0"
                    step="any"
                    className="mt-2 w-full"
                    value={fields["monthlyKwh"] ?? ""}
                    onChange={(event) =>
                      setFields((current) => ({ ...current, monthlyKwh: event.target.value }))
                    }
                  />
                </label>
                <label className="text-xs" htmlFor="goal-estimated-cost">
                  Estimated cost savings ($/month)
                  <input
                    id="goal-estimated-cost"
                    type="number"
                    min="0"
                    step="any"
                    className="mt-2 w-full"
                    value={fields["monthlyCost"] ?? ""}
                    onChange={(event) =>
                      setFields((current) => ({ ...current, monthlyCost: event.target.value }))
                    }
                  />
                </label>
              </div>
              {fields["basis"] && (
                <p className="text-[11px] leading-5 text-muted-foreground">{fields["basis"]}</p>
              )}
            </section>
          )}
          {kind === "appliance" && (
            <p className="-mt-3 text-[11px] leading-5 text-muted-foreground">
              Preset wattages are typical starting points, not measurements. After saving, GridWise
              asks how often you use the appliance and estimates monthly kWh from its operating
              assumptions, using rated power only as a fallback when no cycling estimate exists.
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
