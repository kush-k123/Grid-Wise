import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { useStandaloneMobileMode } from "@/components/gridwise/app-mode";

function Probe() {
  const mobile = useStandaloneMobileMode();
  return <div data-testid="mode">{mobile ? "mobile-shell" : "existing-shell"}</div>;
}

function setMedia(matches: Record<string, boolean>) {
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    value: vi.fn((query: string) => ({
      matches: matches[query] ?? false,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  });
}

describe("standalone mobile shell selection", () => {
  it("selects violet shell only for a standalone mobile viewport", () => {
    setMedia({ "(display-mode: standalone)": true, "(max-width: 767px)": true });
    render(<Probe />);
    expect(screen.getByTestId("mode")).toHaveTextContent("mobile-shell");
  });

  it("leaves a mobile browser and installed desktop app on existing shell", () => {
    setMedia({ "(display-mode: standalone)": false, "(max-width: 767px)": true });
    const first = render(<Probe />);
    expect(screen.getByTestId("mode")).toHaveTextContent("existing-shell");
    first.unmount();
    setMedia({ "(display-mode: standalone)": true, "(max-width: 767px)": false });
    render(<Probe />);
    expect(screen.getByTestId("mode")).toHaveTextContent("existing-shell");
  });

  it("supports iOS navigator.standalone", () => {
    setMedia({ "(display-mode: standalone)": false, "(max-width: 767px)": true });
    Object.defineProperty(window.navigator, "standalone", { configurable: true, value: true });
    render(<Probe />);
    expect(screen.getByTestId("mode")).toHaveTextContent("mobile-shell");
    Object.defineProperty(window.navigator, "standalone", { configurable: true, value: false });
  });

  it("updates when the standalone viewport crosses the mobile breakpoint", () => {
    const state = { standalone: true, mobile: false };
    window.matchMedia = vi.fn((query: string) => ({
      get matches() {
        return query === "(display-mode: standalone)" ? state.standalone : state.mobile;
      },
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })) as typeof window.matchMedia;
    render(<Probe />);
    expect(screen.getByTestId("mode")).toHaveTextContent("existing-shell");
    state.mobile = true;
    fireEvent.resize(window);
    expect(screen.getByTestId("mode")).toHaveTextContent("mobile-shell");
    state.mobile = false;
    fireEvent.resize(window);
    expect(screen.getByTestId("mode")).toHaveTextContent("existing-shell");
  });
});
