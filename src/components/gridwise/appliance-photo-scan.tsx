import { useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Camera, ScanLine, UploadCloud } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { identifyAppliance, type ApplianceIdentification } from "@/lib/appliance-scan.functions";
import { ALLOWED_IMAGE_TYPES, MAX_IMAGE_BYTES } from "@/lib/appliance-scan-validation";
import { useStandaloneMobileMode } from "./app-mode";

type AllowedMimeType = (typeof ALLOWED_IMAGE_TYPES)[number];

function normalizeMimeType(type: string, fileName = ""): AllowedMimeType | null {
  const lower = type.toLowerCase();
  if (lower === "image/jpg" || lower === "image/jpeg") return "image/jpeg";
  if (lower === "image/png") return "image/png";
  if (lower === "image/webp") return "image/webp";
  const ext = fileName.toLowerCase();
  if (ext.endsWith(".jpg") || ext.endsWith(".jpeg")) return "image/jpeg";
  if (ext.endsWith(".png")) return "image/png";
  if (ext.endsWith(".webp")) return "image/webp";
  return null;
}

function formatScanError(error: unknown): string {
  const fallback =
    "The appliance photo could not be analyzed. Try another photo or enter the details manually.";
  if (!(error instanceof Error) || !error.message) return fallback;

  const trimmed = error.message.trim();
  if (trimmed.startsWith("[") || trimmed.startsWith("{")) {
    try {
      const parsed = JSON.parse(trimmed);
      const firstMessage = Array.isArray(parsed) ? parsed[0]?.message : parsed?.message;
      if (typeof firstMessage === "string" && firstMessage.length > 0) {
        return firstMessage;
      }
    } catch {
      return fallback;
    }
  }

  return trimmed;
}

/**
 * Photo identification used inside the appliance form.
 * Every value it returns is an editable suggestion, never a verified measurement.
 */
export function AppliancePhotoScan({
  onApply,
  applianceLabel,
  stickerLocation,
}: {
  onApply: (result: ApplianceIdentification) => void;
  applianceLabel: string;
  stickerLocation: string | null;
}) {
  const mobileStandalone = useStandaloneMobileMode();
  const input = useRef<HTMLInputElement>(null);
  const camera = useRef<HTMLInputElement>(null);
  const requestInFlight = useRef(false);
  const requestController = useRef<AbortController | null>(null);
  const [file, setFile] = useState<string | null>(null);
  const [image, setImage] = useState<string | null>(null);
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [identification, setIdentification] = useState<ApplianceIdentification | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);
  const [drag, setDrag] = useState(false);
  const identify = useServerFn(identifyAppliance);

  useEffect(() => {
    return () => {
      if (image) URL.revokeObjectURL(image);
    };
  }, [image]);

  useEffect(() => () => requestController.current?.abort(), []);

  function pick(f: File | undefined) {
    if (!f || analyzing) return;
    if (!normalizeMimeType(f.type, f.name)) {
      toast.error("Unsupported image format. Please choose a JPG, PNG, or WebP image.");
      return;
    }
    if (f.size === 0) {
      toast.error("The selected image file is empty.");
      return;
    }
    if (f.size > MAX_IMAGE_BYTES) {
      toast.error("Image too large. Please choose an image smaller than 5 MB.");
      return;
    }
    setFile(f.name);
    setPhotoFile(f);
    setImage((current) => {
      if (current) URL.revokeObjectURL(current);
      return URL.createObjectURL(f);
    });
    setIdentification(null);
    setScanError(null);
  }

  async function analyzePhoto() {
    if (!photoFile || requestInFlight.current) return;
    const mimeType = normalizeMimeType(photoFile.type, photoFile.name);
    if (!mimeType) {
      toast.error("Unsupported image format. Please choose a JPG, PNG, or WebP image.");
      return;
    }

    requestInFlight.current = true;
    const controller = new AbortController();
    requestController.current = controller;
    setAnalyzing(true);
    setScanError(null);
    try {
      let uploadFile: Blob = photoFile;
      let uploadMimeType = mimeType;
      if (typeof createImageBitmap === "function") {
        try {
          const bitmap = await createImageBitmap(photoFile);
          const maxDimension = 2800;
          const scale = Math.min(1, maxDimension / Math.max(bitmap.width, bitmap.height));
          if (scale < 1 || photoFile.size > 2 * 1024 * 1024) {
            const canvas = document.createElement("canvas");
            canvas.width = Math.round(bitmap.width * scale);
            canvas.height = Math.round(bitmap.height * scale);
            const context = canvas.getContext("2d");
            if (context) {
              context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
              uploadFile = await new Promise<Blob>((resolve, reject) => {
                canvas.toBlob(
                  (blob) => (blob ? resolve(blob) : reject(new Error("Image resize failed."))),
                  "image/jpeg",
                  0.92,
                );
              });
              uploadMimeType = "image/jpeg";
            }
          }
          bitmap.close();
        } catch {
          // Keep the original selected photo if browser decoding or resizing is unavailable.
        }
      }
      const buffer = await uploadFile.arrayBuffer();
      const bytes = new Uint8Array(buffer);
      let binary = "";
      for (let offset = 0; offset < bytes.length; offset += 0x8000) {
        binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000));
      }
      const imageBase64 = btoa(binary);
      controller.signal.throwIfAborted();

      const result = await identify({
        data: {
          imageBase64,
          mimeType: uploadMimeType,
          fileName: photoFile.name,
        },
        signal: controller.signal,
      });
      setIdentification(result);
      onApply(result);
      if (!result.manufacturer && !result.model) {
        toast.info(
          "Review the extracted fields below. Unreadable details are left blank and can be entered manually.",
        );
      } else if (result.ratedPowerW === null) {
        toast.info("Review the editable suggestions below. Unreadable details are left blank.");
      } else {
        toast.success("Photo analyzed. Review the editable details below before saving.");
      }
    } catch (error) {
      const message = formatScanError(error);
      if (!controller.signal.aborted) {
        setScanError(message);
        toast.error(message);
      }
    } finally {
      if (requestController.current === controller) requestController.current = null;
      requestInFlight.current = false;
      setAnalyzing(false);
    }
  }

  const identified = identification
    ? [identification.manufacturer, identification.model].filter(Boolean).join(" ") ||
      identification.category ||
      "Could not identify appliance"
    : null;

  return (
    <section className="panel">
      <div
        className={`upload-area h-auto! min-h-44 px-4 py-5 ${drag ? "ring-2 ring-primary" : ""} ${!mobileStandalone ? "[&_svg]:text-[#A78BFA] [&_svg]:hover:text-[#A78BFA] [&_svg]:focus-visible:text-[#A78BFA]" : ""}`}
        onDragOver={(e) => {
          e.preventDefault();
          setDrag(true);
        }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDrag(false);
          pick(e.dataTransfer.files[0]);
        }}
      >
        {image ? (
          <img
            src={image}
            alt="Selected appliance"
            className="h-24 w-32 object-contain rounded-md"
          />
        ) : (
          <UploadCloud
            size={30}
            className="text-[#A78BFA] hover:text-[#A78BFA] focus-visible:text-[#A78BFA]"
          />
        )}
        <div>
          <h2 className="max-w-full break-words text-sm">
            {file ?? "Photograph the appliance information sticker or rating label"}
          </h2>
          <p className="mt-1">
            {file
              ? "Label photo selected · Ready to upload"
              : "Include the full label and any values marked W, watts, V, or volts."}
          </p>
        </div>
        <div className="flex flex-wrap justify-center gap-2">
          <Button
            type="button"
            size="sm"
            disabled={analyzing}
            onClick={() => {
              input.current?.click();
            }}
          >
            <UploadCloud />
            Choose label photo
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={analyzing}
            onClick={() => {
              camera.current?.click();
            }}
          >
            <Camera />
            Take label photo
          </Button>
        </div>
        <p>JPG, PNG, WebP · Up to 5 MB</p>
        <input
          ref={input}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="hidden"
          onChange={(e) => {
            pick(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
        <input
          ref={camera}
          type="file"
          accept="image/*"
          capture="environment"
          className="hidden"
          onChange={(e) => {
            pick(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
      </div>

      <Button
        type="button"
        className="w-full mt-3"
        disabled={!photoFile || analyzing}
        onClick={analyzePhoto}
      >
        <ScanLine />
        {analyzing ? "Uploading and analyzing…" : "Upload and read label"}
      </Button>
      {analyzing && (
        <div
          className="mt-2 flex items-center justify-between gap-3"
          role="status"
          aria-live="polite"
        >
          <span className="text-xs text-muted-foreground">
            Reading the label. You can cancel and enter details manually.
          </span>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() => requestController.current?.abort()}
          >
            Cancel
          </Button>
        </div>
      )}
      {scanError && photoFile && (
        <div
          className="mt-3 rounded-md border border-destructive/40 bg-destructive/5 p-3"
          role="alert"
        >
          <p className="text-xs leading-5">{scanError}</p>
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="mt-2"
            disabled={analyzing}
            onClick={() => void analyzePhoto()}
          >
            <ScanLine /> Retry analysis
          </Button>
          <p className="mt-2 text-[11px] text-muted-foreground">
            Your selected photo and entered fields are still here. You can retry or continue
            manually.
          </p>
        </div>
      )}
      <p className="text-[10px] text-muted-foreground leading-5 mt-2">
        The photo is sent to the server and AI service for analysis. GridWise does not save it to
        your appliance inventory.
      </p>

      {stickerLocation && (
        <div className="mt-4 rounded-md border border-border bg-accent/40 p-4" role="note">
          <div className="flex items-start gap-3">
            <ScanLine size={18} className="mt-0.5 shrink-0 text-primary" />
            <div className="min-w-0">
              <h3 className="text-sm font-medium">Information sticker photo tip</h3>
              <p className="mt-1 text-xs leading-5 text-muted-foreground">
                Photograph the full information sticker or rating label on your {applianceLabel}.
                Keep the text in focus and include any values marked W, watts, V, or volts.
              </p>
              <p className="mt-2 text-xs leading-5">
                <strong>Where to look:</strong> {stickerLocation}
              </p>
            </div>
          </div>
        </div>
      )}

      {identification && (
        <div className="mt-4 border-t border-border pt-4">
          <p className="text-xs font-medium break-words">{identified}</p>
          <p className="text-muted-foreground text-[11px] mt-1 leading-5">
            {identification.evidence ??
              "Review the extracted text and the editable appliance fields below."}
          </p>
          <span className="badge good mt-2">{identification.confidence} confidence</span>
          {identification.ratedPowerW !== null && (
            <p className="mt-2 text-[11px] leading-5">
              Rated power suggestion: {identification.ratedPowerW} W ·{" "}
              {identification.ratedPowerSource === "energy-star-catalog"
                ? "from the linked ENERGY STAR catalog"
                : "read from the photo; confirm against the rating label"}
            </p>
          )}
          {identification.ratedPowerW === null && (
            <div className="mt-3 rounded-md border border-border bg-accent/40 p-3" role="note">
              <p className="text-[11px] leading-5">
                No rating value could be read from this image. Review the editable fields in the
                appliance form; if the label is blurry or incomplete, you can optionally retake it.
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={analyzing}
                  onClick={() => camera.current?.click()}
                >
                  <Camera /> Retake label photo
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  disabled={analyzing}
                  onClick={() => input.current?.click()}
                >
                  <UploadCloud /> Choose another photo
                </Button>
              </div>
            </div>
          )}
          {identification.catalogMatch ? (
            <div className="mt-2 text-[11px]">
              <p className="font-medium">{identification.catalogMatch.source}</p>
              <p className="text-muted-foreground mt-1">
                {identification.catalogMatch.matchType === "exact"
                  ? "Exact model match"
                  : "Model family match"}
                {" · "}
                {identification.catalogMatch.matchedManufacturer}{" "}
                {identification.catalogMatch.matchedModel}
              </p>
              {(() => {
                const parts = [
                  identification.catalogMatch.annualEnergyKwh !== null
                    ? `${identification.catalogMatch.annualEnergyKwh} kWh/year`
                    : null,
                  identification.catalogMatch.ratedPowerW !== null
                    ? `${identification.catalogMatch.ratedPowerW} W`
                    : null,
                  identification.catalogMatch.voltageV !== null
                    ? `${identification.catalogMatch.voltageV} V`
                    : null,
                ].filter(Boolean);
                return parts.length > 0 ? (
                  <p className="text-muted-foreground mt-1">Catalog rating: {parts.join(" · ")}</p>
                ) : null;
              })()}
              <a
                className="text-primary underline mt-1 inline-block"
                href={identification.catalogMatch.sourceUrl}
                target="_blank"
                rel="noreferrer"
              >
                View catalog source
              </a>
            </div>
          ) : (
            <p className="text-muted-foreground text-[11px] mt-2 leading-5">
              No matching product record was found in the supported ENERGY STAR catalogs. Any
              details not readable in the photo remain blank for you to enter or edit.
            </p>
          )}
        </div>
      )}
    </section>
  );
}
