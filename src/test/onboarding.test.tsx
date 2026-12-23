import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AuthProvider } from "@/components/gridwise/auth-store";
import { WorkspaceProvider } from "@/components/gridwise/workspace-store";
import { Onboarding, ONBOARDING_COMPLETION_KEY } from "@/components/gridwise/onboarding";

const { navigate } = vi.hoisted(() => ({ navigate: vi.fn() }));
vi.mock("@tanstack/react-router", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@tanstack/react-router")>();
  return { ...actual, useNavigate: () => navigate };
});

function renderOnboarding(onDone = vi.fn()) {
  return {
    onDone,
    ...render(
      <AuthProvider>
        <WorkspaceProvider><Onboarding onDone={onDone} /></WorkspaceProvider>
      </AuthProvider>,
    ),
  };
}

describe("onboarding completion", () => {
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
    navigate.mockClear();
  });

  it("finishes Skip immediately and records completion", () => {
    const { onDone } = renderOnboarding();
    fireEvent.click(screen.getByRole("button", { name: "Skip" }));
    expect(onDone).toHaveBeenCalledOnce();
    expect(window.localStorage.getItem(ONBOARDING_COMPLETION_KEY)).toBe("yes");
    expect(navigate).toHaveBeenCalledWith({ to: "/consumer", replace: true });
  });

  it("validates and persists a selected rate before culprit selection", () => {
    renderOnboarding();
    fireEvent.click(screen.getByRole("button", { name: "Show me how" }));
    expect(screen.getByText("What do you pay per kWh?")).toBeTruthy();
    fireEvent.change(screen.getByRole("spinbutton", { name: "Rate per kWh" }), { target: { value: "0" } });
    expect(screen.getByRole("button", { name: "Continue" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Not sure, use $0.17" }));
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));
    expect(screen.getByText("Pick what might be running up your bill.")).toBeTruthy();
    expect(window.localStorage.getItem("gridwise.electricity-rate.v1")).toBe("0.17");
  });
});
