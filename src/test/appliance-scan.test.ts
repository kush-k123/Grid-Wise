// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
  identificationSchema,
  MAX_IMAGE_BYTES,
  toBase64,
  validateImageContent,
  validateImageForm,
} from "@/lib/appliance-scan-validation";

function form(image: File | string) {
  const data = new FormData();
  data.append("image", image);
  return data;
}

describe("Appliance photo validation", () => {
  it("requires a file in FormData", () => {
    expect(() => validateImageForm({ image: "photo" })).toThrow();
    expect(() => validateImageForm(new FormData())).toThrow();
    expect(() => validateImageForm(form("not a file"))).toThrow();
  });
  it("allows JPG, PNG and WebP only", () => {
    for (const type of ["image/jpeg", "image/png", "image/webp"]) {
      expect(validateImageForm(form(new File(["image"], "photo", { type })))).toBeInstanceOf(
        FormData,
      );
    }
    expect(() =>
      validateImageForm(form(new File(["image"], "photo.gif", { type: "image/gif" }))),
    ).toThrow();
  });
  it("rejects empty files", () => {
    expect(() =>
      validateImageForm(form(new File([], "photo.png", { type: "image/png" }))),
    ).toThrow();
  });
  it("enforces the 5 MB maximum", () => {
    expect(MAX_IMAGE_BYTES).toBe(5 * 1024 * 1024);
    expect(
      validateImageForm(
        form(new File([new Uint8Array(5 * 1024 * 1024)], "photo.png", { type: "image/png" })),
      ),
    ).toBeInstanceOf(FormData);
    expect(() =>
      validateImageForm(
        form(new File([new Uint8Array(5 * 1024 * 1024 + 1)], "photo.png", { type: "image/png" })),
      ),
    ).toThrow();
  });
  it("rejects disguised non-image content", async () => {
    await expect(
      validateImageContent(new File(["not an image"], "photo.png", { type: "image/png" })),
    ).rejects.toThrow();
  });
  it("accepts matching file signatures and rejects mismatched types", async () => {
    const cases = [
      { type: "image/png", bytes: [137, 80, 78, 71, 13, 10, 26, 10] },
      { type: "image/jpeg", bytes: [255, 216, 255] },
      { type: "image/webp", bytes: [82, 73, 70, 70, 0, 0, 0, 0, 87, 69, 66, 80] },
    ];
    for (const { type, bytes } of cases) {
      await expect(
        validateImageContent(new File([new Uint8Array(bytes)], "photo", { type })),
      ).resolves.toBeInstanceOf(ArrayBuffer);
    }
    await expect(
      validateImageContent(
        new File([new Uint8Array([255, 216, 255])], "photo.png", { type: "image/png" }),
      ),
    ).rejects.toThrow();
  });
  it("keeps unknown values null and rejects invented negative or string electrical ratings", () => {
    const unknown = {
      category: null,
      manufacturer: null,
      model: null,
      ratedPowerW: null,
      annualEnergyKwh: null,
      voltageV: null,
      confidence: "low",
      evidence: null,
    };
    expect(identificationSchema.parse(unknown).ratedPowerW).toBeNull();
    expect(() => identificationSchema.parse({ ...unknown, ratedPowerW: -1 })).toThrow();
    expect(() => identificationSchema.parse({ ...unknown, voltageV: "120" })).toThrow();
  });
  it("encodes uploaded bytes without altering them", () => {
    expect(toBase64(new Uint8Array([0, 127, 255]).buffer)).toBe("AH//");
  });
});
