import { createServerFn } from "@tanstack/react-start";
import {
  imagePayloadSchema,
  validateBase64ImageContent,
  type ApplianceIdentification,
} from "./appliance-scan-validation";
import { parseRatedPowerWatts } from "@/data/appliance-rated-power";
import { findCatalogMatch } from "./energystar-catalog";
import {
  DEFAULT_GEMINI_MODEL,
  GeminiScanError,
  requestGeminiIdentification,
} from "./appliance-scan-gemini";

export type { ApplianceIdentification, CatalogMatch } from "./appliance-scan-validation";

function readPositiveInt(value: string | undefined, fallback: number): number {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
}

function scanErrorMessage(error: GeminiScanError): string {
  switch (error.category) {
    case "missing_credentials":
    case "invalid_credentials":
      return "Photo analysis is not configured correctly. Please enter the appliance details manually or contact the site administrator.";
    case "model_unavailable":
      return "The configured Gemini model is unavailable. You can enter details manually; please contact the site administrator.";
    case "rate_limited":
      return "Gemini is busy. Wait a minute and retry this photo, or enter the details manually.";
    case "timeout":
      return "Photo analysis took too long. Check your connection and retry the selected photo.";
    case "cancelled":
      return "Photo analysis was cancelled. Your selected photo and entered fields are still available.";
    case "blocked":
      return "Gemini could not process this image. Try a clearer label photo or enter details manually.";
    case "truncated":
    case "empty_response":
    case "invalid_response":
      return "Gemini returned an incomplete or unreadable result. Retry the selected photo or enter details manually.";
    case "service_error":
      return "Google’s Gemini service is temporarily unavailable. Retry this photo in a moment or enter the details manually.";
    case "invalid_request":
      return "Gemini could not process this scan request. Try another photo or enter the details manually.";
    case "network_error":
      return "Could not reach Gemini. Check your connection and retry the selected photo.";
  }
}

export const identifyAppliance = createServerFn({ method: "POST" })
  .inputValidator(imagePayloadSchema)
  .handler(async ({ data }): Promise<ApplianceIdentification> => {
    const { getRequest } = await import("@tanstack/react-start/server");
    const requestSignal = getRequest().signal;
    let imageData: string;
    try {
      imageData = validateBase64ImageContent(data);
    } catch (error) {
      throw new Error(
        error instanceof Error
          ? error.message
          : "Choose a valid JPG, PNG, or WebP photo up to 5 MB.",
      );
    }

    let extracted: ApplianceIdentification;
    const model = process.env["GEMINI_MODEL"]?.trim() || DEFAULT_GEMINI_MODEL;
    try {
      extracted = await requestGeminiIdentification(imageData, {
        apiKey: process.env["GEMINI_API_KEY"],
        model,
        signal: requestSignal,
        timeoutMs: readPositiveInt(process.env["GEMINI_SCAN_ATTEMPT_TIMEOUT_MS"], 7_000),
        deadlineMs: readPositiveInt(process.env["GEMINI_SCAN_DEADLINE_MS"], 24_000),
      });
    } catch (error) {
      const failure =
        error instanceof GeminiScanError ? error : new GeminiScanError("network_error");
      console.error("Appliance scan failed", {
        provider: "google-gemini-developer-api",
        category: failure.category,
        status: failure.status ?? null,
        providerCode: failure.providerCode ?? null,
        providerMessage: failure.providerMessage ?? null,
        model,
      });
      throw new Error(scanErrorMessage(failure));
    }

    let catalogMatch: ApplianceIdentification["catalogMatch"] = null;
    try {
      const catalogSignal = AbortSignal.any([requestSignal, AbortSignal.timeout(8_000)]);
      catalogMatch = await findCatalogMatch(
        extracted.category,
        extracted.manufacturer,
        extracted.model,
        catalogSignal,
      );
    } catch {
      // Catalog outage does not block photo results.
    }
    const catalogRatedPowerW = parseRatedPowerWatts(catalogMatch?.ratedPowerW);
    const extractedRatedPowerW = parseRatedPowerWatts(extracted.ratedPowerW);
    return {
      ...extracted,
      catalogMatch,
      annualEnergyKwh: catalogMatch?.annualEnergyKwh ?? extracted.annualEnergyKwh,
      annualEnergySource:
        catalogMatch?.annualEnergyKwh != null
          ? "energy-star-catalog"
          : extracted.annualEnergyKwh !== null
            ? "photo-analysis"
            : "unknown",
      ratedPowerW: catalogRatedPowerW ?? extractedRatedPowerW,
      ratedPowerSource:
        catalogRatedPowerW !== null
          ? "energy-star-catalog"
          : extractedRatedPowerW !== null
            ? "photo-analysis"
            : "unknown",
      voltageV: catalogMatch?.voltageV ?? extracted.voltageV,
      voltageSource:
        catalogMatch?.voltageV != null
          ? "energy-star-catalog"
          : extracted.voltageV !== null
            ? "photo-analysis"
            : "unknown",
    };
  });
