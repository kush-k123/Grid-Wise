import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { CityProvider, useCity } from "@/components/gridwise/city-store";
import { EntryDialog } from "@/components/gridwise/entry-dialog";
import { WorkspaceProvider, useWorkspace } from "@/components/gridwise/workspace-store";
import { CITY_STORAGE_KEY, ENGINEER_STORAGE_KEY } from "@/data/workspace-storage";
import type { WorkspaceEntry } from "@/data/workspace";

vi.mock("@tanstack/react-start", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@tanstack/react-start")>();
  return { ...actual, useServerFn: <T,>(fn: T) => fn };
});

const entries: WorkspaceEntry[] = [
  {
    id: "a-gen",
    kind: "asset",
    name: "Alpha generator",
    fields: { type: "Generation", capacityMw: "20", cityId: "100" },
  },
  {
    id: "a-load",
    kind: "asset",
    name: "Alpha load",
    fields: { type: "Residential", loadMw: "10", cityId: "100" },
  },
  {
    id: "b-load",
    kind: "asset",
    name: "Beta load",
    fields: { type: "Residential", loadMw: "10", cityId: "200" },
  },
];

function Harness({ onSaved }: { onSaved: (entry: WorkspaceEntry) => void }) {
  const { city } = useCity();
  const { state } = useWorkspace();
  if (city?.id !== 100 || state.entries.length < entries.length) return null;
  return <EntryDialog kind="connection" onClose={() => {}} onSaved={onSaved} />;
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
  window.localStorage.setItem(ENGINEER_STORAGE_KEY, JSON.stringify(entries));
  window.localStorage.setItem(
    CITY_STORAGE_KEY,
    JSON.stringify({
      city: {
        id: 100,
        name: "Alpha",
        country: "India",
        region: "North",
        latitude: 28.6,
        longitude: 77.2,
      },
      center: { lat: 28.6, lon: 77.2 },
      radius: 500,
    }),
  );
});

describe("connection editor city scope", () => {
  it("lists only active-city assets and tags the saved connection with that city", async () => {
    const saved: WorkspaceEntry[] = [];
    render(
      <WorkspaceProvider>
        <CityProvider>
          <Harness onSaved={(entry) => saved.push(entry)} />
        </CityProvider>
      </WorkspaceProvider>,
    );

    const from = (await screen.findByLabelText(/From asset/)) as HTMLSelectElement;
    const to = screen.getByLabelText(/To asset/) as HTMLSelectElement;
    const options = Array.from(from.options).map((option) => option.textContent);
    expect(options).toContain("Alpha generator");
    expect(options).toContain("Alpha load");
    expect(options).not.toContain("Beta load");
    expect(Array.from(to.options).map((option) => option.textContent)).toEqual(options);

    fireEvent.change(screen.getByLabelText(/^Name/), { target: { value: "Alpha feeder" } });
    fireEvent.change(from, { target: { value: "a-gen" } });
    fireEvent.change(to, { target: { value: "a-load" } });
    fireEvent.click(screen.getByRole("button", { name: "Add connection" }));

    await waitFor(() => expect(saved).toHaveLength(1));
    expect(saved[0]?.fields).toMatchObject({
      from: "a-gen",
      to: "a-load",
      cityId: "100",
      cityName: "Alpha",
    });
  });
});
