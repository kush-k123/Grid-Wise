import { fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AuthProvider } from "@/components/gridwise/auth-store";
import { Onboarding, ONBOARDING_COMPLETION_KEY } from "@/components/gridwise/onboarding";
import { OverviewReplayButton } from "@/components/gridwise/consumer-workspace";

const { navigate } = vi.hoisted(() => ({ navigate: vi.fn() }));
vi.mock("@tanstack/react-router", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@tanstack/react-router")>();
  return { ...actual, useNavigate: () => navigate };
});

function renderOnboarding(onDone = vi.fn()) {
  return { onDone, ...render(<AuthProvider><Onboarding onDone={onDone} /></AuthProvider>) };
}

describe("onboarding completion and replay", () => {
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

  it("finishes Go to GridWise from the Done step", () => {
    const { onDone } = renderOnboarding();
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));
    fireEvent.click(screen.getByRole("button", { name: "Go to GridWise" }));
    expect(onDone).toHaveBeenCalledOnce();
    expect(window.localStorage.getItem(ONBOARDING_COMPLETION_KEY)).toBe("yes");
  });

  it("replays onboarding when the mobile overview button is tapped", () => {
    function ReplayHarness() {
      const [showing, setShowing] = useState(false);
      return <>
        <p>Overview</p>
        <OverviewReplayButton onClick={() => { window.scrollTo({ top: 0, behavior: "auto" }); setShowing(true); }} />
        {showing && <AuthProvider><Onboarding onDone={() => setShowing(false)} /></AuthProvider>}
      </>;
    }
    render(<ReplayHarness />);
    const button = screen.getByRole("button", { name: "View onboarding again" });
    expect(button).toHaveClass("md:hidden", "min-h-11");
    fireEvent.click(button);
    expect(screen.getByRole("heading", { name: "Welcome to GridWise" })).toBeInTheDocument();
  });
});
