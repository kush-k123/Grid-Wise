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
  it("selects the installed app layout at a narrow standalone viewport", () => {
    setMedia({ "(display-mode: standalone)": true, "(max-width: 767px)": true });
    render(<Probe />);
    expect(screen.getByTestId("mode")).toHaveTextContent("mobile-shell");
  });

  it("keeps a mobile browser on website layout and an installed app on app layout", () => {
    setMedia({ "(display-mode: standalone)": false, "(max-width: 767px)": true });
    const first = render(<Probe />);
    expect(screen.getByTestId("mode")).toHaveTextContent("existing-shell");
    first.unmount();
    setMedia({ "(display-mode: standalone)": true, "(max-width: 767px)": false });
    render(<Probe />);
    expect(screen.getByTestId("mode")).toHaveTextContent("mobile-shell");
  });

  it("supports iOS navigator.standalone", () => {
    setMedia({ "(display-mode: standalone)": false, "(max-width: 767px)": true });
    Object.defineProperty(window.navigator, "standalone", { configurable: true, value: true });
    render(<Probe />);
    expect(screen.getByTestId("mode")).toHaveTextContent("mobile-shell");
    Object.defineProperty(window.navigator, "standalone", { configurable: true, value: false });
  });

  it("switches to the website layout in landscape and back in portrait", () => {
    const state = { landscape: false };
    window.matchMedia = vi.fn((query: string) => ({
      get matches() {
        if (query === "(display-mode: standalone)") return true;
        return query === "(orientation: landscape)" && state.landscape;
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
    expect(screen.getByTestId("mode")).toHaveTextContent("mobile-shell");
    state.landscape = true;
    fireEvent.resize(window);
    expect(screen.getByTestId("mode")).toHaveTextContent("existing-shell");
    state.landscape = false;
    fireEvent.resize(window);
    expect(screen.getByTestId("mode")).toHaveTextContent("mobile-shell");
  });

  it.each([320, 375, 390, 414, 430])(
    "keeps a %ipx mobile browser on the responsive website shell",
    (width) => {
      setMedia({ "(display-mode: standalone)": false, "(max-width: 767px)": width <= 767 });
      render(<Probe />);
      expect(screen.getByTestId("mode")).toHaveTextContent("existing-shell");
    },
  );
});
