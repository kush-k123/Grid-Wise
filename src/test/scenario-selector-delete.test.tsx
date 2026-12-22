import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CityProvider } from "@/components/gridwise/city-store";
import { ScenarioSelector } from "@/components/gridwise/scenario-selector";
import { WorkspaceProvider } from "@/components/gridwise/workspace-store";
import { createSampleGrid } from "@/data/sample-grid";
import { ENGINEER_STORAGE_KEY } from "@/data/workspace-storage";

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

describe("scenario delete confirmation", () => {
  it("opens an AlertDialog instead of window.confirm and deletes the scenario after confirmation", async () => {
    const confirmSpy = vi.spyOn(window, "confirm");
    render(
      <WorkspaceProvider>
        <CityProvider>
          <ScenarioSelector allowDelete />
        </CityProvider>
      </WorkspaceProvider>,
    );
    const deleteButton = await screen.findByRole("button", {
      name: "Delete scenario Heat wave +35%",
    });
    fireEvent.click(deleteButton);
    expect(await screen.findByText("Delete scenario")).toBeInTheDocument();
    expect(
      screen.getByText(/Delete "Heat wave \+35%"\? This cannot be undone./),
    ).toBeInTheDocument();
    expect(confirmSpy).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Delete" }));
    await waitFor(() => {
      expect(screen.queryByRole("button", { name: "Delete scenario Heat wave +35%" })).toBeNull();
    });
    expect(screen.queryByRole("button", { name: /Heat wave \+35%/ })).toBeNull();
  });
});
