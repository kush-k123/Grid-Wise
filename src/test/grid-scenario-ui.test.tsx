import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { CityProvider } from "@/components/gridwise/city-store";
import { GridBalancePanel } from "@/components/gridwise/grid-balance-panel";
import { GridFlowPanel } from "@/components/gridwise/grid-flow-panel";
import { WorkspaceProvider } from "@/components/gridwise/workspace-store";
import { createSampleGrid, SAMPLE_PREFIX } from "@/data/sample-grid";
import { ENGINEER_STORAGE_KEY } from "@/data/workspace-storage";

function renderPanels() {
  return render(
    <CityProvider>
      <WorkspaceProvider>
        <GridBalancePanel />
        <GridFlowPanel />
      </WorkspaceProvider>
    </CityProvider>,
  );
}

describe("scenario propagation across engineering panels", () => {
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
    window.localStorage.setItem(ENGINEER_STORAGE_KEY, JSON.stringify(createSampleGrid()));
  });

  it("updates balance, flow and selection immediately and resets to baseline", async () => {
    renderPanels();
    await screen.findAllByText("170 MW");
    const select = screen.getByLabelText("Active scenario") as HTMLSelectElement;
    expect(select.value).toBe("");

    fireEvent.change(select, {
      target: { value: `${SAMPLE_PREFIX}scenario-heat` },
    });
    expect(select.value).toBe(`${SAMPLE_PREFIX}scenario-heat`);
    expect(screen.getByText(/Active scenario: Heat wave \+35%/)).toBeInTheDocument();
    expect(screen.getAllByText("229.5 MW").length).toBeGreaterThan(0);
    expect(
      screen
        .getAllByText(/South feeder/)
        .some((element) => element.closest("li")?.textContent?.includes("overloaded")),
    ).toBe(true);
    expect(screen.getByText(/demand 1377 MWh/i)).toBeInTheDocument();
    const stepSelect = screen.getByLabelText("Scenario timeline step") as HTMLSelectElement;
    expect(stepSelect.options).toHaveLength(6);
    expect(stepSelect.value).toBe("0");
    expect(document.querySelector("[data-selected-timeline-step]")).toHaveAttribute(
      "data-selected-timeline-step",
      "0",
    );
    const firstStepText = document.querySelector("[data-selected-timeline-step]")?.textContent;
    fireEvent.click(screen.getByRole("button", { name: "Next step" }));
    expect(stepSelect.value).toBe("1");
    expect(document.querySelector("[data-selected-timeline-step]")).toHaveAttribute(
      "data-selected-timeline-step",
      "1",
    );
    expect(document.querySelector("[data-selected-timeline-step]")?.textContent).not.toBe(
      firstStepText,
    );
    fireEvent.change(stepSelect, { target: { value: "5" } });
    expect(stepSelect.value).toBe("5");
    expect(screen.getByRole("button", { name: "Next step" })).toBeDisabled();
    expect(document.querySelector("[data-selected-timeline-step]")?.textContent).toContain(
      "Selected step 6 of 6",
    );

    fireEvent.change(select, { target: { value: "" } });
    expect(select.value).toBe("");
    expect(screen.getAllByText("170 MW").length).toBeGreaterThan(0);
    expect(screen.queryByText(/Active scenario:/)).not.toBeInTheDocument();
  });

  it("shows flow diagnostics instead of disappearing when no valid branches exist", async () => {
    window.localStorage.setItem(ENGINEER_STORAGE_KEY, JSON.stringify([]));
    renderPanels();
    expect(await screen.findByText("No valid branches to solve")).toBeInTheDocument();
    expect(screen.getByText(/No grid assets are loaded in this city context/)).toBeInTheDocument();
    expect(screen.getByText("Line loading")).toBeInTheDocument();
    expect(
      screen.getByText(/No valid lines are available to show loading or flow/),
    ).toBeInTheDocument();

    window.localStorage.setItem(
      ENGINEER_STORAGE_KEY,
      JSON.stringify([
        {
          id: "only-load",
          kind: "asset",
          name: "Only load",
          fields: { type: "Residential", loadMw: "10" },
        },
      ]),
    );
    cleanup();
    renderPanels();
    expect(await screen.findByText(/No connections have been added/)).toBeInTheDocument();
  });

  it("surfaces unresolved scenario scopes instead of falling back to another asset", async () => {
    window.localStorage.setItem(
      ENGINEER_STORAGE_KEY,
      JSON.stringify([
        ...createSampleGrid(),
        {
          id: "bad-scope",
          kind: "scenario",
          name: "Missing generator",
          fields: {
            type: "Generator outage",
            scope: "asset:missing-generator",
            intensity: "100",
            duration: "6",
          },
        },
      ]),
    );
    renderPanels();
    await screen.findAllByText("170 MW");
    const select = screen.getByLabelText("Active scenario") as HTMLSelectElement;
    await waitFor(() => expect(select.textContent).toContain("Missing generator"));
    fireEvent.change(select, { target: { value: "bad-scope" } });
    expect(await screen.findByText(/Scenario scope validation:/)).toHaveTextContent(
      /not found in this network/,
    );
    expect(document.querySelector("[data-scenario-impact-summary]")).toHaveAttribute(
      "data-changed",
      "false",
    );
    expect(document.querySelector("[data-scenario-impact-summary]")?.textContent).toContain(
      "demand 170 → 170 MW",
    );
    expect(document.querySelector("[data-scenario-validation]")).toHaveTextContent(
      /not found in this network/,
    );
  });
});
