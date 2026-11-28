import { describe, expect, it } from "vitest";
import {
  applianceNeedsStickerPhoto,
  getApplianceStickerLocation,
} from "@/data/appliance-sticker";

describe("Appliance information-sticker guidance", () => {
  it("asks for a sticker photo only after an appliance is selected with no rated power", () => {
    expect(applianceNeedsStickerPhoto(false, "")).toBe(false);
    expect(applianceNeedsStickerPhoto(true, "")).toBe(true);
    expect(applianceNeedsStickerPhoto(true, "900")).toBe(false);
  });

  it("uses the currently selected preset to locate the sticker", () => {
    expect(
      getApplianceStickerLocation({
        category: "Kitchen",
        presetId: "refrigerator",
        name: "Refrigerator",
      }),
    ).toContain("fresh-food compartment");
    expect(
      getApplianceStickerLocation({
        category: "Electronics",
        presetId: "phone-charger",
        name: "Phone charger",
      }),
    ).toContain("wall charger");
  });

  it("recognizes a scanned appliance even without a preset", () => {
    expect(
      getApplianceStickerLocation({ category: "Kitchen", name: "Countertop microwave" }),
    ).toContain("door frame");
  });

  it("gives category-specific guidance and a safe general fallback", () => {
    expect(getApplianceStickerLocation({ category: "Electronics", name: "Unlisted device" })).toContain(
      "power brick or wall charger",
    );
    expect(getApplianceStickerLocation({ category: "Other", name: "Unlisted device" })).toContain(
      "back or underside",
    );
  });
});
