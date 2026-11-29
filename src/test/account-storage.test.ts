import { describe, expect, it } from "vitest";
import { safeConsumerDestination } from "@/lib/auth-destination";
import { workspaceReducer, type WorkspaceEntry } from "@/data/workspace";

const appliance = (id: string, name: string): WorkspaceEntry => ({
  id,
  kind: "appliance",
  name,
  fields: { power: "120", room: "Kitchen" },
});

describe("Account appliance storage", () => {
  it("replaces the previous account inventory without removing session-only entries", () => {
    const goal: WorkspaceEntry = {
      id: "goal-1",
      kind: "goal",
      name: "Reduce usage",
      fields: { target: "10" },
    };
    const state = workspaceReducer(
      { entries: [appliance("old-account-appliance", "Old toaster"), goal] },
      {
        type: "replaceAppliances",
        entries: [appliance("new-account-appliance", "Saved refrigerator")],
      },
    );

    expect(state.entries).toEqual([goal, appliance("new-account-appliance", "Saved refrigerator")]);
  });

  it("clears saved appliances when the account signs out", () => {
    const state = workspaceReducer(
      { entries: [appliance("private-appliance", "Private heater")] },
      { type: "replaceAppliances", entries: [] },
    );
    expect(state.entries).toEqual([]);
  });
});

describe("Sign-in return destinations", () => {
  it("returns signed-in users to their requested household page", () => {
    expect(safeConsumerDestination("/consumer/appliances?query=toaster")).toBe(
      "/consumer/appliances",
    );
  });

  it("rejects external and non-household redirect targets", () => {
    expect(safeConsumerDestination("https://example.com")).toBe("/consumer");
    expect(safeConsumerDestination("//example.com/consumer")).toBe("/consumer");
    expect(safeConsumerDestination("/engineer")).toBe("/consumer");
  });
});
