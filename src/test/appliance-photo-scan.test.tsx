import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ identify: vi.fn() }));
vi.mock("@tanstack/react-start", () => ({ useServerFn: () => mocks.identify }));
vi.mock("@/lib/appliance-scan.functions", () => ({ identifyAppliance: vi.fn() }));

import { AppliancePhotoScan } from "@/components/gridwise/appliance-photo-scan";

describe("appliance photo scan recovery", () => {
  beforeEach(() => {
    mocks.identify.mockReset();
    vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:test-label");
    vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => undefined);
  });

  it("keeps the failed photo, exposes retry, and leaves manual entry available", async () => {
    mocks.identify.mockRejectedValueOnce(
      new Error("Google’s Gemini service is temporarily unavailable."),
    );
    const file = new File(["label"], "label.png", { type: "image/png" });
    Object.defineProperty(file, "arrayBuffer", {
      value: async () => new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]).buffer,
    });
    render(
      <AppliancePhotoScan onApply={vi.fn()} applianceLabel="refrigerator" stickerLocation={null} />,
    );
    const photoInput = document.querySelector<HTMLInputElement>(
      'input[type="file"][accept="image/jpeg,image/png,image/webp"]',
    );
    expect(photoInput).not.toBeNull();
    fireEvent.change(photoInput!, { target: { files: [file] } });
    fireEvent.click(screen.getByRole("button", { name: "Upload and read label" }));

    expect(
      await screen.findByText("Google’s Gemini service is temporarily unavailable."),
    ).toBeInTheDocument();
    expect(screen.getByAltText("Selected appliance")).toHaveAttribute("src", "blob:test-label");
    expect(screen.getByRole("button", { name: "Retry analysis" })).toBeInTheDocument();
    expect(screen.getByText(/continue manually/)).toBeInTheDocument();
  });
});
