import { describe, expect, it } from "vitest";
import {
  createWorkspaceState,
  workspaceReducer,
  type EntryKind,
  type WorkspaceEntry,
} from "@/data/workspace";
describe("Blank user workspaces", () => {
  it("starts every consumer and grid section without preloaded records", () => {
    const state = createWorkspaceState();
    expect(state.entries).toEqual([]);
    for (const kind of [
      "appliance",
      "usage",
      "saving",
      "goal",
      "asset",
      "connection",
      "scenario",
      "report",
    ])
      expect(state.entries.filter((e) => e.kind === kind)).toHaveLength(0);
  });
  it.each([
    "appliance",
    "usage",
    "saving",
    "goal",
    "asset",
    "connection",
    "scenario",
    "report",
  ] as EntryKind[])("accepts a user-created %s entry", (kind) => {
    const entry: WorkspaceEntry = {
      id: "user-entry",
      kind,
      name: "My entry",
      fields: { notes: "Entered by the user" },
    };
    const state = workspaceReducer(createWorkspaceState(), { type: "save", entry });
    expect(state.entries).toEqual([entry]);
  });
  it("retains exact user appliance details and edits the existing record", () => {
    const entry: WorkspaceEntry = {
      id: "lamp",
      kind: "appliance",
      name: "Desk lamp",
      fields: { power: "9", voltage: "120", usage: "2" },
    };
    const state = workspaceReducer(createWorkspaceState(), { type: "save", entry });
    const edited = workspaceReducer(state, {
      type: "save",
      entry: { ...entry, name: "Office lamp" },
    });
    expect(edited.entries).toEqual([{ ...entry, name: "Office lamp" }]);
  });
  it("removes a grid asset and its connections without removing other assets", () => {
    const first: WorkspaceEntry = {
      id: "solar",
      kind: "asset",
      name: "My solar",
      fields: { type: "Solar" },
    };
    const second: WorkspaceEntry = {
      id: "battery",
      kind: "asset",
      name: "My battery",
      fields: { type: "Battery" },
    };
    const connection: WorkspaceEntry = {
      id: "line",
      kind: "connection",
      name: "My connection",
      fields: { from: "solar", to: "battery" },
    };
    const state = workspaceReducer(
      { entries: [first, second, connection] },
      { type: "remove", id: "solar" },
    );
    expect(state.entries).toEqual([second]);
  });
  it("does not accept an unnamed record", () => {
    const state = createWorkspaceState();
    expect(
      workspaceReducer(state, {
        type: "save",
        entry: { id: "empty", kind: "asset", name: " ", fields: {} },
      }),
    ).toBe(state);
  });
});
