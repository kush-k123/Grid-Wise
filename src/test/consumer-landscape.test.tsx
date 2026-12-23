import { render, screen } from "@testing-library/react";
import {
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  RouterProvider,
} from "@tanstack/react-router";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AuthProvider } from "@/components/gridwise/auth-store";
import { CityProvider } from "@/components/gridwise/city-store";
import {
  AppliancePage,
  ConsumerOverview,
  SavingsPage,
} from "@/components/gridwise/consumer-workspace";
import { WorkspaceProvider } from "@/components/gridwise/workspace-store";

function setStandaloneMedia({
  standalone,
  landscape,
}: {
  standalone: boolean;
  landscape: boolean;
}) {
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    value: vi.fn((query: string) => ({
      matches:
        query === "(display-mode: standalone)"
          ? standalone
          : query === "(orientation: landscape)"
            ? landscape
            : false,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  });
  Object.defineProperty(window.navigator, "standalone", {
    configurable: true,
    value: standalone,
  });
}

function withProviders(children: ReactNode) {
  return (
    <AuthProvider>
      <WorkspaceProvider>
        <CityProvider>{children}</CityProvider>
      </WorkspaceProvider>
    </AuthProvider>
  );
}

const rootRoute = createRootRoute({
  component: () => <Outlet />,
});

const consumerRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/consumer",
  component: () => <Outlet />,
});

const overviewRoute = createRoute({
  getParentRoute: () => consumerRoute,
  path: "/",
  component: () => withProviders(<ConsumerOverview />),
});

const appliancesRoute = createRoute({
  getParentRoute: () => consumerRoute,
  path: "appliances",
  component: () => withProviders(<AppliancePage />),
});

const savingsRoute = createRoute({
  getParentRoute: () => consumerRoute,
  path: "savings",
  component: () => withProviders(<SavingsPage />),
});

const routeTree = rootRoute.addChildren([
  consumerRoute.addChildren([overviewRoute, appliancesRoute, savingsRoute]),
]);

async function renderAt(path: string) {
  window.history.replaceState({}, "", path);
  const router = createRouter({ routeTree, defaultPreload: false });
  await router.load();
  render(<RouterProvider router={router} />);
}

describe("installed app landscape shell", () => {
  beforeEach(() => {
    if (!window.localStorage) {
      const store = new Map<string, string>();
      Object.defineProperty(window, "localStorage", {
        configurable: true,
        value: {
          getItem: (key: string) => store.get(key) ?? null,
          setItem: (key: string, value: string) => void store.set(key, value),
          removeItem: (key: string) => void store.delete(key),
          clear: () => store.clear(),
          key: () => null,
          length: 0,
        },
      });
    }
    try {
      window.localStorage.clear();
    } catch {
      // jsdom may not expose storage in this environment; suites start empty anyway.
    }
  });

  it.each(["/consumer", "/consumer/appliances", "/consumer/savings"])(
    "uses the website layout for %s in landscape",
    async (path) => {
      setStandaloneMedia({ standalone: true, landscape: true });
      renderAt(path);

      await vi.waitFor(() =>
        expect(document.querySelector(".consumer-desktop-shell")).not.toBeNull(),
      );
      expect(document.querySelector(".mobile-consumer-shell")).toBeNull();
      expect(document.querySelector(".mobile-consumer-nav")).toBeNull();
      // Still the installed app, so no links out of the consumer side.
      expect(screen.queryByTitle("Switch workspace")).not.toBeInTheDocument();
    },
  );

  it("keeps the portrait mobile overview unchanged when in portrait", async () => {
    setStandaloneMedia({ standalone: true, landscape: false });
    renderAt("/consumer");

    expect(await screen.findByText("Your estimated home energy")).toBeInTheDocument();
    expect(screen.getByText("Review appliance usage")).toBeInTheDocument();
    expect(document.querySelector(".mobile-consumer-header")).not.toBeNull();
    expect(document.querySelector(".mobile-consumer-nav")).not.toBeNull();
  });

  it("uses the same compact Insights header in portrait", async () => {
    setStandaloneMedia({ standalone: true, landscape: false });
    renderAt("/consumer/savings");

    expect(await screen.findByRole("heading", { name: "Insights" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /new goal/i })).toBeInTheDocument();
    expect(screen.queryByText("Usage history")).not.toBeInTheDocument();
    expect(screen.queryByText(/Up to 5 successful AI goal drafts/)).not.toBeInTheDocument();
    expect(screen.queryByText("Savings opportunities")).not.toBeInTheDocument();
  });
});
