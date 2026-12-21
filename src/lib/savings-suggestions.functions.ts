import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { createSavingsSuggestions } from "@/data/savings-suggestions";
import { validateApplianceNumericFields } from "@/data/appliance-assumptions";
import { validateUsageHistoryField } from "@/data/appliance-usage-history";
import type { WorkspaceEntry } from "@/data/workspace";

const applianceSchema = z
  .object({
    id: z.string().min(1).max(120),
    kind: z.literal("appliance"),
    name: z.string().max(120),
    fields: z.record(z.string().max(80), z.string().max(2000)).default({}),
  })
  .superRefine(({ fields }, ctx) => {
    const issues = [
      ...validateApplianceNumericFields(fields),
      ...validateUsageHistoryField(fields["usageHistory"]),
    ];
    for (const message of issues) {
      ctx.addIssue({ code: "custom", message, path: ["fields"] });
    }
  });

const inputSchema = z.object({
  appliances: z.array(applianceSchema).max(100),
  electricityRate: z.number().finite().positive().max(10),
});

const suggestionSchema = z.object({
  id: z.string().min(1).max(160),
  applianceId: z.string().min(1).max(120),
  applianceName: z.string().min(1).max(120),
  title: z.string().min(1).max(160),
  detail: z.string().min(1).max(500),
  difficulty: z.enum(["Easy", "Moderate"]),
  monthlyKwhSaved: z.number().finite().positive(),
  monthlyCostSaved: z.number().finite().positive(),
  electricityRate: z.number().finite().positive().max(10),
  assumption: z.string().min(1).max(500),
});

/** Server-validated deterministic estimates; no model-generated savings claims. */
export const getSavingsSuggestions = createServerFn({ method: "POST" })
  .inputValidator(inputSchema)
  .handler(async ({ data }) => ({
    suggestions: z
      .array(suggestionSchema)
      .parse(createSavingsSuggestions(data.appliances as WorkspaceEntry[], data.electricityRate)),
  }));
