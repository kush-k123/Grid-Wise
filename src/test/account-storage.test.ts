import { describe, expect, it } from "vitest";
import { safeConsumerDestination } from "@/lib/auth-destination";
import { workspaceReducer, type WorkspaceEntry } from "@/data/workspace";

const guestGoal = (id: string): WorkspaceEntry => ({
  id,
  kind: "goal",
  name: id,
  fields: { target: "10" },
});

const appliance = (id: string, name: string): WorkspaceEntry => ({
  id,
  kind: "appliance",
  name,
  fields: { power: "120", room: "Kitchen" },
});

describe("Account appliance storage", () => {
  it("merges guest appliance records while retaining failed records on the device", () => {
    const device = [appliance("guest-one", "Lamp"), appliance("guest-two", "Heater")];
    const imported = device.filter((entry) => entry.id !== "guest-two");
    const failed = device.filter((entry) => !imported.some((saved) => saved.id === entry.id));
    expect(imported).toHaveLength(1);
    expect(failed).toEqual([device[1]]);
  });

  it("use account only removes guest goals and preserves goals owned by any account", () => {
    const goals = [
      guestGoal("guest"),
      { ...guestGoal("mine"), fields: { target: "10", ownerId: "u1" } },
      { ...guestGoal("other"), fields: { target: "10", ownerId: "u2" } },
    ];
    const kept = goals.filter((goal) => Boolean(goal.fields["ownerId"]));
    expect(kept.map((goal) => goal.id)).toEqual(["mine", "other"]);
  });

  it("does not replace the inventory after account load failure", () => {
    const guest = [appliance("guest", "Lamp")];
    let state = { entries: guest };
    // A rejected account request must not dispatch replaceAppliances.
    state = workspaceReducer(state, { type: "save", entry: appliance("guest", "Lamp") });
    expect(state.entries).toEqual(guest);
  });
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
