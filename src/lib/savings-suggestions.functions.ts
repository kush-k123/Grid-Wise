import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { createSavingsSuggestions, sanitizeGoalText } from "@/data/savings-suggestions";
import {
  resolveRatedPowerFields,
  validateRatedPowerFields,
} from "@/data/appliance-rated-power";
import { validateUsageFields } from "@/data/appliance-usage-estimate";
import type { WorkspaceEntry } from "@/data/workspace";

const ALLOWED_APPLIANCE_FIELD_KEYS = [
  "category",
  "power",
  "ratedPowerSource",
  "usage",
  "usageBasis",
  "usageMode",
  "usageFrequency",
  "usageTimesPerPeriod",
  "usageHoursPerUse",
  "usageDurationUnit",
  "usageEnergyPerCycleKwh",
  "room",
  "customRoom",
] as const;

const applianceFieldsSchema = z
  .record(z.string(), z.string().max(200))
  .default({})
  .transform((fields) => {
    const allowed: Record<string, string> = {};
    for (const key of ALLOWED_APPLIANCE_FIELD_KEYS) {
      const value = fields[key];
      if (typeof value === "string" && value.trim()) {
        allowed[key] = sanitizeGoalText(value, 200);
      }
    }
    return allowed;
  })
  .superRefine((fields, ctx) => {
    for (const issue of validateRatedPowerFields(fields)) {
      ctx.addIssue({ code: "custom", message: issue.message, path: [issue.field] });
    }
    for (const issue of validateUsageFields(fields)) {
      ctx.addIssue({ code: "custom", message: issue.message, path: [issue.field] });
    }
  })
  .transform(resolveRatedPowerFields);

const applianceSchema = z.object({
  id: z.string().min(1).max(120),
  kind: z.literal("appliance"),
  name: z
    .string()
    .max(120)
    .transform((value) => sanitizeGoalText(value, 120)),
  fields: applianceFieldsSchema,
});

const inputSchema = z.object({
  appliances: z.array(applianceSchema).max(100),
  electricityRate: z.number().finite().positive().max(10),
  rateSource: z.enum(["bill", "default"]).optional(),
});

const suggestionSchema = z.object({
  id: z.string().min(1).max(160),
  applianceId: z.string().min(1).max(120),
  applianceName: z.string().min(1).max(120),
  title: z.string().min(1).max(160),
  detail: z.string().min(1).max(500),
  difficulty: z.enum(["Easy", "Moderate"]),
  effort: z.enum(["Low", "Medium", "High"]),
  impact: z.enum(["Low", "Medium", "High"]),
  rationale: z.string().min(1).max(500),
  monthlyKwhSaved: z.number().finite().positive(),
  monthlyCostSaved: z.number().finite().positive(),
  annualCostSaved: z.number().finite().positive(),
  electricityRate: z.number().finite().positive().max(10),
  rateSource: z.enum(["bill", "default"]),
  confidence: z.enum(["Pattern-based", "Entered estimate"]),
  priorityScore: z.number().finite().nonnegative(),
  actionKey: z.string().min(1).max(80),
  assumption: z.string().min(1).max(500),
  timeSavedPerUseHours: z.number().finite().nonnegative().nullable(),
  dailyTimeSavedHours: z.number().finite().nonnegative().nullable(),
  weeklyTimeSavedHours: z.number().finite().nonnegative().nullable(),
  monthlyTimeSavedHours: z.number().finite().nonnegative().nullable(),
  timeSavedPeriod: z.enum(["day", "week", "month"]).nullable(),
  timeSavedPerPeriodHours: z.number().finite().nonnegative().nullable(),
});

/** Server-validated deterministic estimates; no model-generated savings claims. */
export const getSavingsSuggestions = createServerFn({ method: "POST" })
  .inputValidator(inputSchema)
  .handler(async ({ data }) => ({
    suggestions: z.array(suggestionSchema).parse(
      createSavingsSuggestions(data.appliances as WorkspaceEntry[], data.electricityRate, {
        rateSource: data.rateSource ?? "default",
      }),
    ),
  }));
