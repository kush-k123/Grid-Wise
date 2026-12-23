import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { categoryRatedPower } from "@/data/appliance-rated-power";
import { EntryDialog } from "@/components/gridwise/entry-dialog";
import { WorkspaceProvider } from "@/components/gridwise/workspace-store";
import { CityProvider } from "@/components/gridwise/city-store";
import { identifyAppliance, type ApplianceIdentification } from "@/lib/appliance-scan.functions";
import type { WorkspaceEntry } from "@/data/workspace";

vi.mock("@tanstack/react-start", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@tanstack/react-start")>();
  return { ...actual, useServerFn: <T,>(fn: T) => fn };
});

vi.mock("@/lib/appliance-scan.functions", () => ({
  identifyAppliance: vi.fn(),
}));

// jsdom in this project does not implement Blob/File#arrayBuffer, which the
// photo scan flow uses to read the selected image. Mock it so analysis can run.
Object.defineProperty(File.prototype, "arrayBuffer", {
  value: () => Promise.resolve(new ArrayBuffer(0)),
  configurable: true,
  writable: true,
});

const CATEGORIES = [
  "Refrigerator",
  "Freezer",
  "Dishwasher",
  "Washing machine",
  "Clothes dryer",
  "Microwave",
  "Electric oven",
  "Window air conditioner",
  "Space heater",
  "Electric water heater",
  "Vacuum cleaner",
  "Coffee maker",
  "Toaster",
  "Television",
];

function renderDialog(entry?: WorkspaceEntry) {
  const saved: WorkspaceEntry[] = [];
  const { container } = render(
    <WorkspaceProvider>
      <CityProvider>
        <EntryDialog
          kind="appliance"
          {...(entry !== undefined ? { entry } : {})}
          onClose={() => {}}
          onSaved={(savedEntry) => saved.push(savedEntry)}
        />
      </CityProvider>
    </WorkspaceProvider>,
  );
  return { saved, container };
}

beforeEach(() => {
  const values = new Map<string, string>();
  Object.defineProperty(window, "localStorage", {
    configurable: true,
    value: {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => values.set(key, String(value)),
      removeItem: (key: string) => values.delete(key),
      clear: () => values.clear(),
    },
  });
});

describe("appliance category dropdown", () => {
  it("opens with a Select category placeholder and requires a choice", () => {
    renderDialog();
    const select = screen.getByLabelText(/Category \*/) as HTMLSelectElement;
    expect(select.value).toBe("");
    expect(select.reportValidity()).toBe(false);
    expect(document.getElementById("entry-custom-category")).not.toBeInTheDocument();
  });

  it("choosing a preset saves the category and fills the wattage estimate", async () => {
    const { saved } = renderDialog();
    const name = screen.getByLabelText(/Appliance name/) as HTMLInputElement;
    fireEvent.change(name, { target: { value: "Kitchen fridge" } });
    const select = screen.getByLabelText(/Category \*/) as HTMLSelectElement;
    fireEvent.change(select, { target: { value: "Refrigerator" } });
    await waitFor(() => {
      const power = screen.getByLabelText(/Rated power \(W\)/) as HTMLInputElement;
      expect(power.value).toBe("400");
    });
    const room = screen.getByLabelText(/Room \*/) as HTMLSelectElement;
    fireEvent.change(room, { target: { value: "Kitchen" } });
    fireEvent.click(screen.getByRole("button", { name: /Add appliance/ }));
    await waitFor(() => expect(saved).toHaveLength(1));
    expect(saved[0]!.fields["category"]).toBe("Refrigerator");
    expect(saved[0]!.fields["power"]).toBe("400");
    expect(saved[0]!.fields["ratedPowerSource"]).toBe("category-estimate");
  });

  it("resolves a wattage for every listed preset", () => {
    for (const option of CATEGORIES) {
      expect(categoryRatedPower(option), option).not.toBeNull();
    }
  });

  it("fills the category wattage estimate for every preset chosen in the dialog", async () => {
    const { saved } = renderDialog();
    const name = screen.getByLabelText(/Appliance name/) as HTMLInputElement;
    fireEvent.change(name, { target: { value: "Appliance" } });
    const select = screen.getByLabelText(/Category \*/) as HTMLSelectElement;
    for (const option of CATEGORIES) {
      fireEvent.change(select, { target: { value: option } });
      await waitFor(() => {
        const power = screen.getByLabelText(/Rated power \(W\)/) as HTMLInputElement;
        expect(Number(power.value)).toBeGreaterThan(0);
        expect(power.value).toBe(String(categoryRatedPower(option)));
      });
    }
    expect(saved).toEqual([]);
  });

  it("choosing Other shows a required text box and saves the typed text, not 'Other'", async () => {
    const { saved } = renderDialog();
    const name = screen.getByLabelText(/Appliance name/) as HTMLInputElement;
    fireEvent.change(name, { target: { value: "Custom appliance" } });
    const select = screen.getByLabelText(/Category \*/) as HTMLSelectElement;
    fireEvent.change(select, { target: { value: "Other" } });
    const box = document.getElementById("entry-custom-category") as HTMLInputElement;
    expect(box).toBeInTheDocument();
    expect(box.required).toBe(true);
    expect(box.maxLength).toBe(80);
    expect(box.reportValidity()).toBe(false);

    fireEvent.change(box, { target: { value: "Old wine cooler" } });
    expect(box.value).toBe("Old wine cooler");
    expect(select.value).toBe("Other");
    const room = screen.getByLabelText(/Room \*/) as HTMLSelectElement;
    fireEvent.change(room, { target: { value: "Kitchen" } });
    fireEvent.click(screen.getByRole("button", { name: /Add appliance/ }));
    await waitFor(() => expect(saved).toHaveLength(1));
    expect(saved[0]!.fields["category"]).toBe("Old wine cooler");
    expect(saved[0]!.fields["category"]).not.toBe("Other");
  });

  it("editing an old custom category selects Other and shows the existing text", () => {
    const entry: WorkspaceEntry = {
      id: "e1",
      kind: "appliance",
      name: "Old cooler",
      fields: { category: "Odd Appliance", power: "123", ratedPowerSource: "user-entry" },
    };
    renderDialog(entry);
    const select = screen.getByLabelText(/Category \*/) as HTMLSelectElement;
    expect(select.value).toBe("Other");
    const box = document.getElementById("entry-custom-category") as HTMLInputElement;
    expect(box.value).toBe("Odd Appliance");

    fireEvent.change(select, { target: { value: "Refrigerator" } });
    expect(document.getElementById("entry-custom-category")).not.toBeInTheDocument();
    const power = screen.getByLabelText(/Rated power \(W\)/) as HTMLInputElement;
    expect(power.value).toBe("123");
    expect(screen.getByText(/Entered by you/)).toBeInTheDocument();
  });

  async function scanPhoto(result: ApplianceIdentification) {
    vi.mocked(identifyAppliance).mockResolvedValue(result);
    const [photoInput] = document.querySelectorAll('input[type="file"]');
    Object.defineProperty(photoInput!, "files", {
      value: [new File(["x"], "label.jpg", { type: "image/jpeg" })],
    });
    fireEvent.change(photoInput!);
    fireEvent.click(screen.getByRole("button", { name: /Upload and read label/ }));
    await new Promise((resolve) => setTimeout(resolve, 0));
  }

  it("applying a label scan selects the matching preset ignoring case", async () => {
    renderDialog();
    await scanPhoto({
      category: "CLOTHES DRYER",
      manufacturer: "Acme",
      model: "Dryer 1",
      ratedPowerW: 4600,
      ratedPowerSource: "photo-analysis",
      annualEnergyKwh: 4000,
      annualEnergySource: "photo-analysis",
      confidence: "high",
      evidence: "rating label",
    } as ApplianceIdentification);
    await waitFor(() => {
      const select = screen.getByLabelText(/Category \*/) as HTMLSelectElement;
      expect(select.value).toBe("Clothes dryer");
    });
    expect((screen.getByLabelText(/Rated power \(W\)/) as HTMLInputElement).value).toBe("4600");
  });

  it("applying a scan with no matching preset selects Other and shows the scanned text", async () => {
    renderDialog();
    await scanPhoto({
      category: "Quantum toaster",
      manufacturer: "Acme",
      model: "QT-1",
      ratedPowerW: null,
      ratedPowerSource: "photo-analysis",
      annualEnergyKwh: null,
      annualEnergySource: "photo-analysis",
      confidence: "low",
      evidence: "blurry label",
    } as ApplianceIdentification);
    await waitFor(() => {
      const select = screen.getByLabelText(/Category \*/) as HTMLSelectElement;
      expect(select.value).toBe("Other");
    });
    const box = document.getElementById("entry-custom-category") as HTMLInputElement;
    expect(box.value).toBe("Quantum toaster");
  });
});
