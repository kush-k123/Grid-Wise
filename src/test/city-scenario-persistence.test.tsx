import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { CityProvider, SimulationProvider, useCity } from "@/components/gridwise/city-store";
import { GridFlowPanel } from "@/components/gridwise/grid-flow-panel";
import { WorkspaceProvider } from "@/components/gridwise/workspace-store";
import type { CityDataset, CityLocation } from "@/data/city";
import {
  CITY_STORAGE_KEY,
  ENGINEER_STORAGE_KEY,
  type StoredCityContext,
} from "@/data/workspace-storage";
import type { WorkspaceEntry } from "@/data/workspace";

const alpha: CityLocation = {
  id: 100,
  name: "Alpha",
  country: "India",
  region: "North",
  latitude: 28.6,
  longitude: 77.2,
};

const beta: CityLocation = {
  id: 200,
  name: "Beta",
  country: "India",
  region: "South",
  latitude: 12.9,
  longitude: 77.6,
};

const alphaContext: StoredCityContext = {
  city: alpha,
  center: { lat: alpha.latitude, lon: alpha.longitude },
  radius: 500,
};

const betaDataset: CityDataset = {
  city: beta,
  center: { lat: beta.latitude, lon: beta.longitude },
  radius: 500,
  features: [],
  weather: null,
  sources: [],
  loadedAt: "2026-01-01T00:00:00.000Z",
  osmTimestamp: "2026-01-01T00:00:00.000Z",
};

const asset = (id: string, cityId: string, fields: Record<string, string>): WorkspaceEntry => ({
  id,
  kind: "asset",
  name: id,
  fields: { cityId, ...fields },
});

const scenario = (
  id: string,
  cityId: string,
  name: string,
  fields: Record<string, string>,
): WorkspaceEntry => ({
  id,
  kind: "scenario",
  name,
  fields: { cityId, type: "Heat wave", intensity: "20", ...fields },
});

const seedEntries: WorkspaceEntry[] = [
  asset("a-load", "100", { type: "Residential", loadMw: "10" }),
  scenario("a-heat", "100", "Alpha heat", { scope: "city:100" }),
  asset("b-load", "200", { type: "Residential", loadMw: "40" }),
  scenario("b-heat", "200", "Beta heat", { scope: "city:200" }),
  scenario("global-heat", "100", "Global heat", { global: "true", scope: "all" }),
];

function CitySwitcher() {
  const { setDataset } = useCity();
  return (
    <button type="button" onClick={() => setDataset(betaDataset)}>
      Switch to Beta
    </button>
  );
}

function CityProbe() {
  const { city } = useCity();
  return <span data-testid="active-city">{city?.name ?? "none"}</span>;
}

function renderApp() {
  return render(
    <WorkspaceProvider>
      <CityProvider>
        <SimulationProvider>
          <CityProbe />
          <CitySwitcher />
          <GridFlowPanel />
        </SimulationProvider>
      </CityProvider>
    </WorkspaceProvider>,
  );
}

let values = new Map<string, string>();

beforeEach(() => {
  values = new Map<string, string>();
  Object.defineProperty(window, "localStorage", {
    configurable: true,
    value: {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => values.set(key, String(value)),
      removeItem: (key: string) => values.delete(key),
      clear: () => values.clear(),
    },
  });
  window.localStorage.setItem(ENGINEER_STORAGE_KEY, JSON.stringify(seedEntries));
  window.localStorage.setItem(CITY_STORAGE_KEY, JSON.stringify(alphaContext));
});

afterEach(() => cleanup());

describe("city context persistence and scenario lifecycle", () => {
  it("restores the saved city and its scenarios after reload and runs city-scoped scenarios", async () => {
    renderApp();
    await waitFor(() => expect(screen.getByTestId("active-city")).toHaveTextContent("Alpha"));
    const select = document.querySelector("#flow-scenario") as HTMLSelectElement;
    await waitFor(() => expect(select.textContent).toContain("Alpha heat"));
    expect(select.textContent).toContain("Global heat");
    expect(select.textContent).not.toContain("Beta heat");

    fireEvent.change(select, { target: { value: "a-heat" } });
    expect(select.value).toBe("a-heat");
    await waitFor(() =>
      expect(document.querySelector("[data-scenario-impact-summary]")?.textContent).toContain(
        "10 → 12 MW",
      ),
    );
  });

  it("persists city switches, clears a scenario from another city, and restores the new city on reload", async () => {
    const first = renderApp();
    await waitFor(() => expect(screen.getByTestId("active-city")).toHaveTextContent("Alpha"));
    const select = document.querySelector("#flow-scenario") as HTMLSelectElement;
    await waitFor(() => expect(select.textContent).toContain("Alpha heat"));
    fireEvent.change(select, { target: { value: "a-heat" } });
    expect(select.value).toBe("a-heat");

    fireEvent.click(screen.getByRole("button", { name: "Switch to Beta" }));
    await waitFor(() => expect(screen.getByTestId("active-city")).toHaveTextContent("Beta"));
    await waitFor(() => expect(select.textContent).toContain("Beta heat"));
    expect(select.textContent).not.toContain("Alpha heat");
    await waitFor(() => expect(select.value).toBe(""));
    expect(document.querySelector("[data-scenario-impact-summary]")).toBeNull();
    expect(JSON.parse(values.get(CITY_STORAGE_KEY) ?? "{}").city?.id).toBe(200);

    fireEvent.change(select, { target: { value: "b-heat" } });
    await waitFor(() =>
      expect(document.querySelector("[data-scenario-impact-summary]")?.textContent).toContain(
        "40 → 48 MW",
      ),
    );

    first.unmount();
    renderApp();
    await waitFor(() => expect(screen.getByTestId("active-city")).toHaveTextContent("Beta"));
    const reloaded = document.querySelector("#flow-scenario") as HTMLSelectElement;
    await waitFor(() => expect(reloaded.textContent).toContain("Beta heat"));
    expect(reloaded.textContent).not.toContain("Alpha heat");
  });

  it("keeps an active global scenario selected across city switches and reload", async () => {
    const first = renderApp();
    const select = document.querySelector("#flow-scenario") as HTMLSelectElement;
    await waitFor(() => expect(select.textContent).toContain("Global heat"));
    fireEvent.change(select, { target: { value: "global-heat" } });
    fireEvent.click(screen.getByRole("button", { name: "Switch to Beta" }));
    await waitFor(() => expect(screen.getByTestId("active-city")).toHaveTextContent("Beta"));
    await waitFor(() => expect(select.value).toBe("global-heat"));
    expect(select.textContent).toContain("Global heat");
    first.unmount();
    renderApp();
    const reloaded = document.querySelector("#flow-scenario") as HTMLSelectElement;
    await waitFor(() => expect(reloaded.textContent).toContain("Global heat"));
    expect(reloaded.value).toBe("");
  });
});
