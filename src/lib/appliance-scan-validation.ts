import { z } from "zod";

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
export const ALLOWED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;

export const catalogMatchSchema = z.object({
  source: z.string().max(200),
  sourceUrl: z.url(),
  matchedManufacturer: z.string().max(200),
  matchedModel: z.string().max(200),
  matchType: z.enum(["exact", "family"]),
  annualEnergyKwh: z.number().finite().min(0).nullable(),
  ratedPowerW: z.number().finite().min(0).nullable().default(null),
  voltageV: z.number().finite().min(0).nullable(),
});

export type CatalogMatch = z.infer<typeof catalogMatchSchema>;

export const specLookupSchema = z.object({
  ratedPowerW: z.number().finite().min(0).nullable(),
  annualEnergyKwh: z.number().finite().min(0).nullable(),
  voltageV: z.number().finite().min(0).nullable(),
  confidence: z.enum(["high", "medium", "low"]),
  evidence: z.string().max(1000).nullable(),
});

export type SpecLookup = z.infer<typeof specLookupSchema>;

export const specValueSourceSchema = z.enum([
  "photo-analysis",
  "energy-star-catalog",
  "model-reference-ai",
  "unknown",
]);

export const identificationSchema = z.object({
  category: z.string().max(200).nullable(),
  manufacturer: z.string().max(200).nullable(),
  model: z.string().max(200).nullable(),
  ratedPowerW: z.number().finite().min(0).nullable(),
  ratedPowerSource: specValueSourceSchema.default("unknown"),
  annualEnergyKwh: z.number().finite().min(0).nullable(),
  annualEnergySource: specValueSourceSchema.default("unknown"),
  voltageV: z.number().finite().min(0).nullable(),
  voltageSource: specValueSourceSchema.default("unknown"),
  confidence: z.enum(["high", "medium", "low"]),
  evidence: z.string().max(2000).nullable(),
  catalogMatch: catalogMatchSchema.nullable().default(null),
});

export type ApplianceIdentification = z.infer<typeof identificationSchema>;

export const imagePayloadSchema = z.object({
  imageBase64: z.string().min(1, "Choose an appliance photo first."),
  mimeType: z.enum(ALLOWED_IMAGE_TYPES, {
    message: "Use a JPG, PNG, or WebP photo.",
  }),
  fileName: z.string().max(255).optional(),
});

export type ImagePayload = z.infer<typeof imagePayloadSchema>;

function hasValidMagicBytes(bytes: Uint8Array, mimeType: string): boolean {
  const startsWith = (signature: number[]) =>
    signature.every((value, index) => bytes[index] === value);

  return (
    (mimeType === "image/jpeg" && startsWith([0xff, 0xd8, 0xff])) ||
    (mimeType === "image/png" &&
      startsWith([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) ||
    (mimeType === "image/webp" &&
      startsWith([0x52, 0x49, 0x46, 0x46]) &&
      bytes[8] === 0x57 &&
      bytes[9] === 0x45 &&
      bytes[10] === 0x42 &&
      bytes[11] === 0x50)
  );
}

export function validateBase64ImageContent(payload: ImagePayload): string {
  const cleanBase64 = payload.imageBase64.replace(/^data:[^;]+;base64,/, "");
  const buffer = Buffer.from(cleanBase64, "base64");
  if (buffer.byteLength === 0 || buffer.byteLength > MAX_IMAGE_BYTES) {
    throw new Error("Choose a non-empty image up to 5 MB.");
  }
  const bytes = new Uint8Array(buffer);
  if (!hasValidMagicBytes(bytes, payload.mimeType)) {
    throw new Error("The file content does not match a JPG, PNG, or WebP photo.");
  }
  return `data:${payload.mimeType};base64,${cleanBase64}`;
}

export function validateImageForm(input: unknown): FormData {
  if (!(input instanceof FormData)) throw new Error("Choose an appliance photo first.");
  const image = input.get("image");
  if (!(image instanceof File)) throw new Error("Choose an appliance photo first.");
  if (!ALLOWED_IMAGE_TYPES.some((type) => type === image.type)) {
    throw new Error("Use a JPG, PNG, or WebP photo.");
  }
  if (image.size === 0 || image.size > MAX_IMAGE_BYTES) {
    throw new Error("Choose a non-empty image up to 5 MB.");
  }
  return input;
}

export async function validateImageContent(image: File): Promise<ArrayBuffer> {
  const buffer = await image.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  if (!hasValidMagicBytes(bytes, image.type)) {
    throw new Error("The file content does not match a JPG, PNG, or WebP photo.");
  }
  return buffer;
}

export function toBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = "";
  for (let offset = 0; offset < bytes.length; offset += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000));
  }
  return btoa(binary);
}
