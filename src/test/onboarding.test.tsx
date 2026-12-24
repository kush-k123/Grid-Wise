import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AuthProvider } from "@/components/gridwise/auth-store";
import { WorkspaceProvider, useWorkspace } from "@/components/gridwise/workspace-store";
import { Onboarding, ONBOARDING_COMPLETION_KEY } from "@/components/gridwise/onboarding";
import type { WorkspaceEntry } from "@/data/workspace";

const { navigate } = vi.hoisted(() => ({ navigate: vi.fn() }));
vi.mock("@/components/gridwise/app-mode", () => ({ useStandaloneMobileMode: () => true }));

vi.mock("@tanstack/react-router", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@tanstack/react-router")>();
  return { ...actual, useNavigate: () => navigate };
});

vi.mock("@/components/gridwise/entry-dialog", async () => {
  const React = await import("react");
  const { useWorkspace } = await import("@/components/gridwise/workspace-store");
  return {
    EntryDialog: ({
      initialFields,
      initialName,
      scanPrompt,
      onClose,
      onSaved,
    }: {
      initialFields: Record<string, string>;
      initialName?: string;
      scanPrompt?: string;
      onClose: () => void;
      onSaved: (entry: WorkspaceEntry) => void;
    }) => {
      const { saveEntry } = useWorkspace();
      const [category, setCategory] = React.useState(initialFields["category"] ?? "");
      const [scanOnly, setScanOnly] = React.useState(initialFields["_openScan"] === "true");
      return (
        <div role="dialog" aria-label={scanOnly ? scanPrompt : "Manual appliance entry"}>
          <label>
            Appliance category
            <input
              aria-label="Appliance category"
              value={category}
              onChange={(event) => setCategory(event.target.value)}
            />
          </label>
          {scanOnly && (
            <button onClick={() => setScanOnly(false)}>Can&apos;t find it? Enter manually</button>
          )}
          <button onClick={onClose}>Cancel appliance</button>
          <button
            onClick={() => {
              const entry: WorkspaceEntry = {
                id: "onboarding-appliance",
                kind: "appliance",
                name: initialName || "My heater",
                fields: {
                  category,
                  power: "1500",
                  ratedPowerSource: "user-entered",
                  usageMode: "runtime",
                  usageFrequency: "daily",
                  usageTimesPerPeriod: "4",
                  usageHoursPerUse: "1",
                  usageDurationUnit: "hours",
                  usage: "360",
                  usageBasis: "usage-pattern",
                },
              };
              void saveEntry(entry).then(() => {
                onSaved(entry);
                onClose();
              });
            }}
          >
            Save appliance
          </button>
        </div>
      );
    },
  };
});

vi.mock("@/components/gridwise/appliance-usage-checkin", async () => {
  const { useWorkspace } = await import("@/components/gridwise/workspace-store");
  return {
    ApplianceUsageCheckin: ({
      appliance,
      onClose,
      onSaved,
    }: {
      appliance: WorkspaceEntry;
      onClose: () => void;
      onSaved: (entry: WorkspaceEntry) => void;
    }) => {
      const { saveEntry } = useWorkspace();
      return (
        <div role="dialog" aria-label="Usage check-in">
          <h2>How long does it run, and how often?</h2>
          <button
            onClick={() =>
              void saveEntry(appliance).then(() => {
                onSaved(appliance);
                onClose();
              })
            }
          >
            See my estimate
          </button>
          <button onClick={onClose}>Cancel usage</button>
        </div>
      );
    },
  };
});

function renderOnboarding(onDone = vi.fn()) {
  function Snapshot() {
    const { state } = useWorkspace();
    return <output data-testid="workspace-snapshot">{JSON.stringify(state.entries)}</output>;
  }
  return {
    onDone,
    ...render(
      <AuthProvider>
        <WorkspaceProvider>
          <Onboarding onDone={onDone} />
          <Snapshot />
        </WorkspaceProvider>
      </AuthProvider>,
    ),
  };
}

describe("mobile onboarding", () => {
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
    navigate.mockClear();
  });

  it("finishes Skip immediately", () => {
    const { onDone } = renderOnboarding();
    fireEvent.click(screen.getByRole("button", { name: "Skip" }));
    expect(onDone).toHaveBeenCalledOnce();
  });

  it("requires an appliance pick and opens scan entry", async () => {
    renderOnboarding();
    fireEvent.click(screen.getByRole("button", { name: "Find my culprit" }));
    expect(screen.getByRole("button", { name: "Continue" })).toBeDisabled();
    fireEvent.click(await screen.findByRole("button", { name: /Space heater/ }));
    fireEvent.click(await screen.findByRole("button", { name: "Continue" }));
    expect(await screen.findByText(/Find the label on your space heater/)).toBeTruthy();
    fireEvent.click(await screen.findByRole("button", { name: "Scan the label" }));
    expect(
      screen.getByRole("dialog", { name: "Scan the label on your space heater" }),
    ).toBeTruthy();
  });

  it("saves a runtime estimate and exposes goal and rate change", async () => {
    renderOnboarding();
    fireEvent.click(screen.getByRole("button", { name: "Find my culprit" }));
    fireEvent.click(await screen.findByRole("button", { name: /Space heater/ }));
    fireEvent.click(await screen.findByRole("button", { name: "Continue" }));
    fireEvent.click(screen.getByRole("button", { name: "Enter watts manually" }));
    fireEvent.click(screen.getByRole("button", { name: "Save appliance" }));
    fireEvent.click(await screen.findByRole("button", { name: "See my estimate" }));
    expect(await screen.findByText(/estimate, not a meter reading/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Go back" }));
    expect(await screen.findByRole("dialog", { name: "Usage check-in" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Cancel usage" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Cancel usage" }));
    fireEvent.click(screen.getByRole("button", { name: "Add usage" }));
    expect(await screen.findByRole("dialog", { name: "Usage check-in" })).toBeTruthy();
  });

  it("keeps the saved appliance after usage is cancelled and can reopen usage", async () => {
    renderOnboarding();
    fireEvent.click(screen.getByRole("button", { name: "Find my culprit" }));
    fireEvent.click(await screen.findByRole("button", { name: /Space heater/ }));
    fireEvent.click(await screen.findByRole("button", { name: "Continue" }));
    fireEvent.click(screen.getByRole("button", { name: "Enter watts manually" }));
    fireEvent.click(screen.getByRole("button", { name: "Save appliance" }));
    fireEvent.click(await screen.findByRole("button", { name: "Cancel usage" }));
    expect(await screen.findByRole("heading", { name: "Add usage" })).toBeTruthy();
    expect(screen.getByTestId("workspace-snapshot").textContent).toContain("onboarding-appliance");
    fireEvent.click(screen.getByRole("button", { name: "Add usage" }));
    expect(await screen.findByRole("dialog", { name: "Usage check-in" })).toBeTruthy();
    expect(screen.getAllByText(/onboarding-appliance/)).toHaveLength(1);
  });
});
