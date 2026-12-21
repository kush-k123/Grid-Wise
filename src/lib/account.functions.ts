import { createServerFn } from "@tanstack/react-start";
import { setResponseHeader } from "@tanstack/react-start/server";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { WorkspaceEntry } from "@/data/workspace";
import { normalizeApplianceFields } from "@/data/workspace";
<<<<<<< HEAD
import {
  resolveRatedPowerFields,
  validateRatedPowerFields,
} from "@/data/appliance-rated-power";
import { validateUsageFields } from "@/data/appliance-usage-estimate";
=======
import { categoryRatedPower } from "@/data/appliance-rated-power";
import { validateApplianceNumericFields } from "@/data/appliance-assumptions";
import {
  normalizeStoredApplianceFields,
  validateUsageHistoryField,
} from "@/data/appliance-usage-history";
>>>>>>> elder-cape

export type AccountProfile = {
  id: string;
  displayName: string;
};

const applianceFieldsSchema = z
  .record(z.string().min(1).max(80), z.string().max(2000))
  .refine((fields) => Object.keys(fields).length <= 50, "Too many appliance fields");

const applianceInput = z.object({
  id: z.string().uuid(),
  name: z.string().trim().min(1).max(160),
  fields: applianceFieldsSchema.transform(normalizeApplianceFields),
}).superRefine(({ fields }, ctx) => {
  if (!fields["category"]?.trim())
    ctx.addIssue({ code: "custom", message: "Category is required", path: ["fields", "category"] });
  if (fields["room"] === "Other" && !fields["customRoom"]?.trim())
    ctx.addIssue({ code: "custom", message: "Room name is required", path: ["fields", "customRoom"] });
  if (!fields["room"])
    ctx.addIssue({ code: "custom", message: "Room is required", path: ["fields", "room"] });
  for (const issue of validateRatedPowerFields(fields)) {
    ctx.addIssue({ code: "custom", message: issue.message, path: ["fields", issue.field] });
  }
  for (const issue of validateUsageFields(fields)) {
    ctx.addIssue({ code: "custom", message: issue.message, path: ["fields", issue.field] });
  }
<<<<<<< HEAD
=======
  const source = fields["ratedPowerSource"];
  if (source && !["category-estimate", "user-entry", "user-cleared", "photo-analysis", "energy-star-catalog", "unknown"].includes(source))
    ctx.addIssue({ code: "custom", message: "Invalid rated power source", path: ["fields", "ratedPowerSource"] });
  if (source === "category-estimate" && Number(powerText) !== categoryRatedPower(fields["category"]))
    ctx.addIssue({ code: "custom", message: "Category estimate does not match the appliance category", path: ["fields", "power"] });
  for (const message of [
    ...validateApplianceNumericFields(fields),
    ...validateUsageHistoryField(fields["usageHistory"]),
  ]) {
    ctx.addIssue({ code: "custom", message, path: ["fields"] });
  }
>>>>>>> elder-cape
});

function stringFields(value: unknown): Record<string, string> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  return Object.fromEntries(
    Object.entries(value).filter(
      (entry): entry is [string, string] => typeof entry[1] === "string",
    ),
  );
}

function applianceEntry(row: { id: string; name: string; fields: unknown }): WorkspaceEntry {
  return { id: row.id, kind: "appliance", name: row.name, fields: stringFields(row.fields) };
}

function privateResponse() {
  setResponseHeader("Cache-Control", "private, no-store");
}

export const getMyProfile = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<AccountProfile> => {
    privateResponse();
    const { supabase, userId } = context;
    const existing = await supabase
      .from("profiles")
      .select("id, display_name")
      .eq("id", userId)
      .maybeSingle();
    if (existing.error) throw new Error("Could not load your profile");

    const profile =
      existing.data ??
      (
        await supabase
          .from("profiles")
          .insert({ id: userId, display_name: "" })
          .select("id, display_name")
          .single()
      ).data;
    if (!profile) throw new Error("Could not create your profile");
    return { id: profile.id, displayName: profile.display_name };
  });

export const updateMyDisplayName = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ displayName: z.string().trim().max(80) }))
  .handler(async ({ data, context }): Promise<AccountProfile> => {
    privateResponse();
    const { data: profile, error } = await context.supabase
      .from("profiles")
      .update({ display_name: data.displayName })
      .eq("id", context.userId)
      .select("id, display_name")
      .single();
    if (error || !profile) throw new Error("Could not save your display name");
    return { id: profile.id, displayName: profile.display_name };
  });

export const listMyAppliances = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<WorkspaceEntry[]> => {
    privateResponse();
    const { data, error } = await context.supabase
      .from("appliances")
      .select("id, name, fields")
      .order("created_at", { ascending: true });
    if (error) throw new Error("Could not load your saved appliances");
  return data.map((row) => {
    const entry = applianceEntry(row);
    return { ...entry, fields: normalizeStoredApplianceFields(entry.fields) };
  });
  });

export const saveMyAppliance = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(applianceInput)
  .handler(async ({ data, context }): Promise<WorkspaceEntry> => {
    privateResponse();
    const { supabase, userId } = context;
    const { error: profileError } = await supabase
      .from("profiles")
      .upsert({ id: userId, display_name: "" }, { onConflict: "id", ignoreDuplicates: true });
    if (profileError) throw new Error("Could not prepare your account for saving");

    const resolvedFields = resolveRatedPowerFields(data.fields);
    const { data: saved, error } = await supabase
      .from("appliances")
      .upsert(
        { id: data.id, user_id: userId, name: data.name, fields: resolvedFields },
        { onConflict: "id" },
      )
      .select("id, name, fields")
      .single();
    if (error || !saved) throw new Error("Could not save this appliance");
    const entry = applianceEntry(saved);
<<<<<<< HEAD
    return {
      ...entry,
      fields: resolveRatedPowerFields(normalizeApplianceFields(entry.fields)),
    };
=======
    return { ...entry, fields: normalizeStoredApplianceFields(entry.fields) };
>>>>>>> elder-cape
  });

export const deleteMyAppliance = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ id: z.string().uuid() }))
  .handler(async ({ data, context }) => {
    privateResponse();
    const { error } = await context.supabase
      .from("appliances")
      .delete()
      .eq("id", data.id)
      .eq("user_id", context.userId);
    if (error) throw new Error("Could not delete this appliance");
    return { id: data.id };
  });
