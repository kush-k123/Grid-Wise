import { cleanup, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { useEffect } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CityMap } from "@/components/gridwise/city-map";
import { CityProvider, useCity } from "@/components/gridwise/city-store";
import { WorkspaceProvider } from "@/components/gridwise/workspace-store";
import type { CityDataset } from "@/data/city";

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
});
afterEach(() => cleanup());

const dataset: CityDataset = {
  city: { id: 1, name: "Alpha", country: "India", region: "N", latitude: 1, longitude: 1 },
  center: { lat: 1, lon: 1 },
  radius: 500,
  features: [],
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

describe("city map scenario legend", () => {
  it("surfaces the scenario description with aria-live in .map-scenario-legend", async () => {
    render(
      <WorkspaceProvider>
        <CityProvider>
          <SeedDataset />
          <CityMap />
        </CityProvider>
      </WorkspaceProvider>,
    );
    const legend = await screen.findByText(
      "Illustrative map styling only (baseline); not calculated power flow.",
    );
    expect(legend).toHaveAttribute("aria-live", "polite");
    expect(document.querySelector(".map-scenario-legend")).not.toBeNull();
  });
});
