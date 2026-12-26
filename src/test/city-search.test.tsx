import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { CityProvider, useCity } from "@/components/gridwise/city-store";
import { CitySearch } from "@/components/gridwise/city-search";
import type { CityDataset, CityLocation } from "@/data/city";

const { searchCitiesMock, loadCityMock } = vi.hoisted(() => ({
  searchCitiesMock: vi.fn(),
  loadCityMock: vi.fn(),
}));

vi.mock("@tanstack/react-start", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@tanstack/react-start")>()),
  useServerFn: (fn: unknown) => fn,
}));
vi.mock("@/lib/city.functions", () => ({
  searchCities: (...args: unknown[]) => searchCitiesMock(...args),
  loadCity: (...args: unknown[]) => loadCityMock(...args),
}));

const city: CityLocation = {
  id: 10,
  name: "Flower Mound",
  country: "US",
  region: "Texas",
  latitude: 33,
  longitude: -97,
};
const dataset: CityDataset = {
  city,
  center: { lat: 33, lon: -97 },
  radius: 600,
  features: [
    {
      id: "way/1",
      name: "Mapped building",
      kind: "building",
      tags: { building: "yes" },
      points: [
        { lat: 33, lon: -97 },
        { lat: 33.001, lon: -97 },
        { lat: 33.001, lon: -97.001 },
      ],
      height: 9,
      heightEstimated: true,
    },
  ],
  weather: null,
  sources: [],
  loadedAt: "now",
  osmTimestamp: "",
};

function CityState() {
  const { dataset: selected } = useCity();
  return <output aria-label="Loaded city">{selected?.city.name ?? "none"}</output>;
}

describe("city search selection and neighborhood loading", () => {
  beforeEach(() => {
    searchCitiesMock.mockReset();
    loadCityMock.mockReset();
  });
  it("loads a selected city and safely rerenders the neighborhood section", async () => {
    searchCitiesMock.mockResolvedValue([city]);
    loadCityMock.mockResolvedValue(dataset);
    render(
      <CityProvider>
        <CitySearch />
        <CityState />
      </CityProvider>,
    );
    fireEvent.change(screen.getByLabelText("Search city"), { target: { value: "Flower Mound" } });
    fireEvent.click(screen.getByRole("button", { name: "Search" }));
    fireEvent.click(await screen.findByRole("button", { name: /Flower Mound/ }));
    expect(await screen.findByLabelText("Loaded city")).toHaveTextContent("Flower Mound");
    expect(screen.getByText("Neighborhood location")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("loads a custom neighborhood from the selected city", async () => {
    loadCityMock.mockResolvedValue(dataset);
    render(
      <CityProvider>
        <CitySearch />
        <CityState />
      </CityProvider>,
    );
    fireEvent.change(screen.getByLabelText("Search city"), { target: { value: "Flower Mound" } });
    searchCitiesMock.mockResolvedValue([city]);
    fireEvent.click(screen.getByRole("button", { name: "Search" }));
    fireEvent.click(await screen.findByRole("button", { name: /Flower Mound/ }));
    await screen.findByText("Neighborhood location");
    fireEvent.click(screen.getByText("Neighborhood location"));
    fireEvent.change(screen.getByLabelText("Neighborhood latitude"), {
      target: { value: "33.01" },
    });
    fireEvent.change(screen.getByLabelText("Neighborhood longitude"), {
      target: { value: "-97.01" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Load neighborhood" }));
    await waitFor(() => expect(loadCityMock).toHaveBeenCalledTimes(2));
    expect(loadCityMock.mock.calls[1]?.[0]).toMatchObject({
      data: { city, latitude: 33.01, longitude: -97.01, radius: 600 },
    });
  });
});
