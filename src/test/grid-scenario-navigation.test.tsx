import type { ReactNode } from "react";
import { useState } from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AuthProvider } from "@/components/gridwise/auth-store";
import { CityProvider } from "@/components/gridwise/city-store";
import { EngineeringWorkspace } from "@/components/gridwise/grid-workspace";
import { ScenarioImpactPanel } from "@/components/gridwise/scenario-impact";
import { WorkspaceProvider } from "@/components/gridwise/workspace-store";
import { createSampleGrid, SAMPLE_PREFIX } from "@/data/sample-grid";
import { ENGINEER_STORAGE_KEY } from "@/data/workspace-storage";
import { deriveGridScenario } from "@/data/grid-scenario";
import type { GridVisualState } from "@/data/grid-visuals";
import type { WorkspaceEntry } from "@/data/workspace";

vi.mock("@tanstack/react-router", () => ({
  Link: ({
    to,
    children,
    className,
  }: {
    to?: string | { pathname?: string };
    children?: ReactNode;
    className?: string;
  }) => (
    <a href={typeof to === "string" ? to : (to?.pathname ?? "#")} className={className}>
      {children}
    </a>
  ),
  ClientOnly: ({ children }: { children?: ReactNode }) => <>{children}</>,
}));

vi.mock("@/components/gridwise/user-grid-scene", () => ({
  default: ({ visualState }: { visualState: GridVisualState }) => (
    <div data-testid="mock-3d-scene">
      {Object.entries(visualState.lines).map(([id, line]) => (
        <span
          key={id}
          data-testid={`3d-line-${id}`}
          data-status={line.status}
          data-flow-mw={line.flowMw.toFixed(3)}
          data-loading-pct={line.loadingPct === null ? "" : line.loadingPct.toFixed(1)}
          data-direction={line.direction}
          data-animation-sec={
            line.animationDurationSec === null ? "" : line.animationDurationSec.toFixed(2)
          }
        />
      ))}
    </div>
  ),
}));

function PipelineHarness() {
  const [view, setView] = useState<"scenarios" | "power-flow" | "topology">("scenarios");
  return (
    <div>
      <button type="button" onClick={() => setView("scenarios")}>
        Go to scenario view
      </button>
      <button type="button" onClick={() => setView("power-flow")}>
        Go to power-flow view
      </button>
      <button type="button" onClick={() => setView("topology")}>
        Go to network view
      </button>
      {view === "scenarios" ? <ScenarioImpactPanel /> : <EngineeringWorkspace type={view} />}
    </div>
  );
}

function renderHarness(entries: WorkspaceEntry[] = createSampleGrid()) {
  window.localStorage.setItem(ENGINEER_STORAGE_KEY, JSON.stringify(entries));
  return render(
    <AuthProvider>
      <WorkspaceProvider>
        <CityProvider>
          <PipelineHarness />
        </CityProvider>
      </WorkspaceProvider>
    </AuthProvider>,
  );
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

afterEach(() => cleanup());

describe("engineering scenario navigation and visualization pipeline", () => {
  it("updates calculated scenario impact, 2D and 3D network, resets, and preserves the active scenario across views", async () => {
    renderHarness();
    await screen.findByRole("button", { name: /Heat wave \+35%/ });
    expect(document.querySelector('[data-metric="Demand"]')).toHaveAttribute(
      "data-after",
      "170.00",
    );
    expect(screen.getByRole("link", { name: /Open Power Flow/i })).toHaveAttribute(
      "href",
      "/engineer/power-flow",
    );
    expect(screen.getByRole("link", { name: /Open 2D \/ 3D network/i })).toHaveAttribute(
      "href",
      "/engineer/topology",
    );

    fireEvent.click(screen.getByRole("button", { name: /Heat wave \+35%/ }));

    await waitFor(() => {
      expect(document.querySelector('[data-metric="Demand"]')).toHaveAttribute(
        "data-after",
        "229.50",
      );
    });
    expect(document.querySelector('[data-metric="Demand"]')).toHaveAttribute(
      "data-before",
      "170.00",
    );
    expect(document.querySelector('[data-metric="Available generation"]')).toHaveAttribute(
      "data-before",
      "210.00",
    );
    expect(document.querySelector('[data-metric="Overloaded lines"]')).toHaveAttribute(
      "data-after",
      "1",
    );
    expect(document.querySelector('[data-metric="Demand energy (6 h)"]')).toHaveAttribute(
      "data-before",
      "1020.00",
    );
    expect(document.querySelector('[data-metric="Demand energy (6 h)"]')).toHaveAttribute(
      "data-after",
      "1377.00",
    );
    expect(
      Number(
        document
          .querySelector('[data-metric="Unserved energy (6 h)"]')
          ?.getAttribute("data-after"),
      ),
    ).toBeGreaterThan(0);
    expect(document.querySelector("[data-duration-simulation]")?.textContent).toContain(
      "Duration 6 h",
    );
    expect(document.querySelector("[data-metric=\"Demand\"]")).toHaveAttribute(
      "data-after",
      "229.50",
    );
    expect(screen.getByText(/Overloaded in this calculation: South feeder/)).toBeInTheDocument();
    expect(screen.getByText(/Environmental inputs:.*No temperature/i)).toBeInTheDocument();
    expect(screen.getByText(/no wind-generation model/i)).toBeInTheDocument();
    expect(document.querySelector(`[data-line-change="${SAMPLE_PREFIX}conn-fs"]`)).toHaveAttribute(
      "data-after-status",
      "overload",
    );

    fireEvent.click(screen.getByRole("button", { name: "Go to power-flow view" }));
    expect(await screen.findByText(/Scenario: Heat wave \+35%/)).toBeInTheDocument();
    expect(
      (document.querySelector('select[aria-label="Active scenario"]') as HTMLSelectElement).value,
    ).toBe(`${SAMPLE_PREFIX}scenario-heat`);

    await waitFor(() => {
      const line = document.querySelector(`line[data-line-id="${SAMPLE_PREFIX}conn-fs"]`);
      expect(line).toBeInTheDocument();
      expect(line).toHaveAttribute("data-status", "overload");
      expect(Number(line?.getAttribute("data-flow-magnitude-mw"))).toBeGreaterThan(0);
      expect(Number(line?.getAttribute("data-loading-pct"))).toBeGreaterThan(100);
      expect(line).toHaveAttribute("data-has-flow", "true");
      expect(line).toHaveAttribute("data-flow-direction", "forward");
    });
    const twoDLine = document.querySelector(`line[data-line-id="${SAMPLE_PREFIX}conn-fs"]`);
    expect(twoDLine).not.toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "3D" }));
    await waitFor(() => expect(screen.getByTestId("mock-3d-scene")).toBeInTheDocument());
    const threeDLine = screen.getByTestId(`3d-line-${SAMPLE_PREFIX}conn-fs`);
    expect(threeDLine).toHaveAttribute("data-status", "overload");
    expect(threeDLine).toHaveAttribute(
      "data-flow-mw",
      twoDLine?.getAttribute("data-flow-mw") ?? "",
    );
    expect(threeDLine).toHaveAttribute(
      "data-direction",
      twoDLine?.getAttribute("data-flow-direction") ?? "",
    );
    expect(threeDLine).toHaveAttribute(
      "data-animation-sec",
      twoDLine?.getAttribute("data-flow-animation-sec") ?? "",
    );
    expect(threeDLine).toHaveAttribute(
      "data-loading-pct",
      twoDLine?.getAttribute("data-loading-pct") ?? "",
    );

    const select = document.querySelector(
      'select[aria-label="Active scenario"]',
    ) as HTMLSelectElement;
    fireEvent.change(select, { target: { value: "" } });
    await waitFor(() => {
      expect(screen.getByTestId(`3d-line-${SAMPLE_PREFIX}conn-fs`)).not.toHaveAttribute(
        "data-status",
        "overload",
      );
    });
    expect(
      Number(
        screen.getByTestId(`3d-line-${SAMPLE_PREFIX}conn-fs`).getAttribute("data-loading-pct"),
      ),
    ).toBeLessThan(100);

    fireEvent.change(select, { target: { value: `${SAMPLE_PREFIX}scenario-heat` } });
    await waitFor(() => {
      expect(screen.getByTestId(`3d-line-${SAMPLE_PREFIX}conn-fs`)).toHaveAttribute(
        "data-status",
        "overload",
      );
    });

    fireEvent.click(screen.getByRole("button", { name: "Go to scenario view" }));
    await waitFor(() => {
      expect(document.querySelector("[data-active-scenario]")).toHaveAttribute(
        "data-active-scenario",
        `${SAMPLE_PREFIX}scenario-heat`,
      );
    });
    expect(document.querySelector('[data-metric="Demand"]')).toHaveAttribute(
      "data-after",
      "229.50",
    );

    fireEvent.click(screen.getByRole("button", { name: "Go to network view" }));
    expect(await screen.findByText(/Scenario: Heat wave \+35%/)).toBeInTheDocument();
    await waitFor(() => {
      expect(
        document.querySelector(`line[data-line-id="${SAMPLE_PREFIX}conn-fs"]`),
      ).toHaveAttribute("data-status", "overload");
    });
  });

  it("shows unsupported scenario types honestly without changing baseline calculations", async () => {
    const entries = createSampleGrid();
    entries.push({
      id: "wind-scenario",
      kind: "scenario",
      name: "Wind exposure",
      fields: { type: "Wind exposure", intensity: "100", scope: "All areas" },
    });
    renderHarness(entries);
    await screen.findByRole("button", { name: "Wind exposure" });
    fireEvent.click(screen.getByRole("button", { name: "Wind exposure" }));
    expect(
      await screen.findByText(/has no electrical model in this workspace/i),
    ).toBeInTheDocument();
    expect(screen.getByText(/no wind-generation model/i)).toBeInTheDocument();
    expect(document.querySelector('[data-metric="Demand"]')).toHaveAttribute(
      "data-after",
      "170.00",
    );
    expect(document.querySelector("[data-line-changes]")).toHaveTextContent(
      /No individual line flow, loading or service-state change/,
    );
  });
});

describe("scenario reset control", () => {
  it("restores exact baseline values and status after every supported scenario without changing topology", async () => {
    const source = createSampleGrid();
    const sourceSnapshot = JSON.stringify(source);
    const baseline = deriveGridScenario(source, null);
    const baselineSouthFeeder = baseline.flow.branches.find(
      (branch) => branch.id === `${SAMPLE_PREFIX}conn-fs`,
    );
    if (!baselineSouthFeeder) throw new Error("missing baseline South feeder branch");
    const baselineNorthCentral = baseline.flow.branches.find(
      (branch) => branch.id === `${SAMPLE_PREFIX}conn-n-c`,
    );
    if (!baselineNorthCentral) throw new Error("missing baseline North-Central branch");

    renderHarness(source);
    await screen.findByRole("button", { name: /Heat wave \+35%/ });

    const demand = () => document.querySelector('[data-metric="Demand"]');
    const available = () => document.querySelector('[data-metric="Available generation"]');
    const dispatched = () => document.querySelector('[data-metric="Dispatched generation"]');
    const served = () => document.querySelector('[data-metric="Served load"]');
    const unserved = () => document.querySelector('[data-metric="Unserved load"]');
    const overloaded = () => document.querySelector('[data-metric="Overloaded lines"]');
    const assertBaselineImpact = async () => {
      await waitFor(() => {
        expect(demand()).toHaveAttribute("data-after", "170.00");
        expect(available()).toHaveAttribute("data-after", "210.00");
        expect(dispatched()).toHaveAttribute("data-after", "170.00");
        expect(served()).toHaveAttribute("data-after", "170.00");
        expect(unserved()).toHaveAttribute("data-after", "0.00");
        expect(overloaded()).toHaveAttribute("data-after", "0");
      });
      expect(document.querySelector("[data-active-scenario]")).toHaveAttribute(
        "data-active-scenario",
        "baseline",
      );
      expect(screen.getByText(/Baseline selected: no scenario is applied/)).toBeInTheDocument();
      expect(screen.getByText(/Environmental inputs: Baseline:/)).toBeInTheDocument();
      expect(document.querySelector("[data-line-change]")).toBeNull();
      expect(document.querySelector("[data-generation-change]")).toBeNull();
      expect(document.querySelector("[data-line-changes]")).toBeNull();
      expect(document.querySelector("[data-unsupported-scenario]")).toBeNull();
    };

    fireEvent.click(screen.getByRole("button", { name: "Reset" }));
    await assertBaselineImpact();

    const selectScenario = async (name: RegExp, afterDemand?: string) => {
      fireEvent.click(screen.getByRole("button", { name }));
      if (afterDemand) {
        await waitFor(() => expect(demand()).toHaveAttribute("data-after", afterDemand));
      }
    };

    await selectScenario(/Heat wave \+35%/, "229.50");
    expect(overloaded()).toHaveAttribute("data-after", "1");
    fireEvent.click(screen.getByRole("button", { name: "Reset" }));
    await assertBaselineImpact();

    await selectScenario(/Gas plant outage/);
    await waitFor(() => expect(available()).toHaveAttribute("data-after", "90.00"));
    expect(Number(served()?.getAttribute("data-after"))).toBeLessThan(170);
    fireEvent.click(screen.getByRole("button", { name: "Reset" }));
    await assertBaselineImpact();

    await selectScenario(/North-Central tie lost/);
    await waitFor(() => {
      expect(
        document.querySelector(`[data-line-change="${SAMPLE_PREFIX}conn-n-c"]`),
      ).toHaveAttribute("data-after-status", "outage");
    });
    fireEvent.click(screen.getByRole("button", { name: "Reset" }));
    await assertBaselineImpact();

    await selectScenario(/Heat wave \+35%/, "229.50");
    await selectScenario(/North-Central tie lost/);
    await selectScenario(/Gas plant outage/);
    fireEvent.click(screen.getByRole("button", { name: "Reset" }));
    await assertBaselineImpact();

    fireEvent.click(screen.getByRole("button", { name: "Reset" }));
    await assertBaselineImpact();
    expect(JSON.stringify(source)).toBe(sourceSnapshot);

    await selectScenario(/Heat wave \+35%/, "229.50");
    fireEvent.click(screen.getByRole("button", { name: "Go to power-flow view" }));
    await screen.findByText(/Scenario: Heat wave \+35%/);
    await waitFor(() => {
      expect(
        document.querySelector(`line[data-line-id="${SAMPLE_PREFIX}conn-fs"]`),
      ).toHaveAttribute("data-status", "overload");
    });

    fireEvent.click(screen.getByRole("button", { name: "Reset" }));
    await waitFor(() => {
      expect(screen.getByText(/connections · Baseline$/)).toBeInTheDocument();
      const line = document.querySelector(`line[data-line-id="${SAMPLE_PREFIX}conn-fs"]`);
      expect(line).toHaveAttribute("data-status", "ok");
      expect(line).toHaveAttribute("data-flow-mw", baselineSouthFeeder.flowMw.toFixed(3));
      expect(line).toHaveAttribute(
        "data-loading-pct",
        baselineSouthFeeder.loadingPct?.toFixed(1) ?? "",
      );
      expect(
        document.querySelector(`line[data-line-id="${SAMPLE_PREFIX}conn-n-c"]`),
      ).toBeInTheDocument();
    });
    expect(
      (document.querySelector('select[aria-label="Active scenario"]') as HTMLSelectElement).value,
    ).toBe("");

    fireEvent.change(
      document.querySelector('select[aria-label="Active scenario"]') as HTMLSelectElement,
      {
        target: { value: `${SAMPLE_PREFIX}scenario-heat` },
      },
    );
    await waitFor(() => {
      expect(
        document.querySelector(`line[data-line-id="${SAMPLE_PREFIX}conn-fs"]`),
      ).toHaveAttribute("data-status", "overload");
    });
    fireEvent.click(screen.getByRole("button", { name: "3D" }));
    await screen.findByTestId("mock-3d-scene");
    expect(screen.getByTestId(`3d-line-${SAMPLE_PREFIX}conn-fs`)).toHaveAttribute(
      "data-status",
      "overload",
    );

    fireEvent.click(screen.getByRole("button", { name: "Reset" }));
    await waitFor(() => {
      expect(screen.getByText(/connections · Baseline$/)).toBeInTheDocument();
      const line = screen.getByTestId(`3d-line-${SAMPLE_PREFIX}conn-fs`);
      expect(line).toHaveAttribute("data-status", "ok");
      expect(line).toHaveAttribute("data-flow-mw", baselineSouthFeeder.flowMw.toFixed(3));
      expect(line).toHaveAttribute(
        "data-loading-pct",
        baselineSouthFeeder.loadingPct?.toFixed(1) ?? "",
      );
    });

    fireEvent.click(screen.getByRole("button", { name: "Go to network view" }));
    await screen.findByText(/connections · Baseline$/);
    fireEvent.click(screen.getByRole("button", { name: "2D" }));
    await waitFor(() => {
      expect(
        document.querySelector(`line[data-line-id="${SAMPLE_PREFIX}conn-n-c"]`),
      ).toBeInTheDocument();
    });
    fireEvent.change(
      document.querySelector('select[aria-label="Active scenario"]') as HTMLSelectElement,
      {
        target: { value: `${SAMPLE_PREFIX}scenario-tie-out` },
      },
    );
    await waitFor(() => {
      expect(
        document.querySelector(`line[data-line-id="${SAMPLE_PREFIX}conn-n-c"]`),
      ).toHaveAttribute("data-status", "outage");
    });
    fireEvent.click(screen.getByRole("button", { name: "Reset" }));
    await waitFor(() => {
      const line = document.querySelector(`line[data-line-id="${SAMPLE_PREFIX}conn-n-c"]`);
      expect(line).toHaveAttribute("data-status", "ok");
      expect(line).toHaveAttribute("data-flow-mw", baselineNorthCentral.flowMw.toFixed(3));
      expect(line).toHaveAttribute(
        "data-loading-pct",
        baselineNorthCentral.loadingPct?.toFixed(1) ?? "",
      );
    });
  });
});
