import { cleanup, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { useEffect } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CityProvider, useCity } from "@/components/gridwise/city-store";
import { EngineeringOverviewAnalysis } from "@/components/gridwise/engineering-overview-analysis";
import { WorkspaceProvider } from "@/components/gridwise/workspace-store";
import { createSampleGrid } from "@/data/sample-grid";
import type { CityDataset, CityFeature } from "@/data/city";
import { ENGINEER_STORAGE_KEY } from "@/data/workspace-storage";

vi.mock("@tanstack/react-router", () => ({
  Link: ({ to, children }: { to?: string; children?: ReactNode }) => (
    <a href={to ?? "#"}>{children}</a>
  ),
}));

let values = new Map<string, string>();
beforeEach(() => {
  values = new Map();
  Object.defineProperty(window, "localStorage", {
    configurable: true,
    value: {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => void values.set(key, String(value)),
      removeItem: (key: string) => void values.delete(key),
      clear: () => values.clear(),
    },
  });
  window.localStorage.setItem(ENGINEER_STORAGE_KEY, JSON.stringify(createSampleGrid()));
});
afterEach(() => cleanup());

const powerFeature: CityFeature = {
  id: "osm-1",
  name: "Mapped substation",
  kind: "power",
  tags: { power: "substation", voltage: "12" },
  points: [],
  height: 0,
  heightEstimated: false,
};

const dataset: CityDataset = {
  city: { id: 1, name: "Alpha", country: "India", region: "N", latitude: 1, longitude: 1 },
  center: { lat: 1, lon: 1 },
  radius: 500,
  features: [powerFeature],
  weather: null,
  sources: [],
  loadedAt: "2026-01-01T00:00:00.000Z",
  osmTimestamp: "2026-01-01T00:00:00.000Z",
};

function SeedDataset() {
  const { setDataset } = useCity();
  useEffect(() => {
    setDataset(dataset);
  }, [setDataset]);
  return null;
}

function renderOverview() {
  return render(
    <WorkspaceProvider>
      <CityProvider>
        <EngineeringOverviewAnalysis />
      </CityProvider>
    </WorkspaceProvider>,
  );
}

describe("Engineering overview extras", () => {
  it("keeps reports and network records without calculated network analysis", async () => {
    renderOverview();
    expect(await screen.findByText("Keep your own engineering notes.")).toBeInTheDocument();
    expect(screen.queryByText("Sample network analysis")).toBeNull();
    expect(screen.getByText(/15 assets · 15 connections/)).toBeInTheDocument();
    expect(screen.queryByText("Network analysis")).toBeNull();
    expect(screen.queryByText("Calculated power flow")).toBeNull();
    expect(screen.queryByText("Scenario impact")).toBeNull();
  });

  it("does not duplicate mapped power infrastructure beneath the map", async () => {
    render(
      <WorkspaceProvider>
        <CityProvider>
          <SeedDataset />
          <EngineeringOverviewAnalysis />
        </CityProvider>
      </WorkspaceProvider>,
    );
    expect(await screen.findByText("Alpha · local context")).toBeInTheDocument();
    expect(screen.queryByText("Mapped power infrastructure")).toBeNull();
    expect(screen.queryByText("Mapped substation")).toBeNull();
    expect(screen.queryByText("Network analysis")).toBeNull();
  });

  it("keeps the workspace records available when no assets are loaded", async () => {
    window.localStorage.setItem(ENGINEER_STORAGE_KEY, JSON.stringify([]));
    renderOverview();
    expect(await screen.findByText("Keep your own engineering notes.")).toBeInTheDocument();
    expect(screen.queryByText("Sample network analysis")).toBeNull();
  });
});
