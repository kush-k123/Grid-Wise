import { Link } from "@tanstack/react-router";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  ArrowDownLeft,
  ArrowRight,
  Bell,
  ChevronDown,
  Home,
  LayoutDashboard,
  Menu,
  Moon,
  Settings,
  Sun,
  UserRound,
  Wrench,
  Zap,
  BarChart3,
  Target,
  type LucideIcon,
} from "lucide-react";
import { useLayoutEffect, useState, type ReactNode } from "react";
import { useCity } from "./city-store";
import { useAuth } from "./auth-store";
import { AccountPanel } from "./account-panel";
import { useWorkspace } from "./workspace-store";
import { useConsumerTheme } from "./consumer-theme";
import { AnimatedValueString } from "./consumer-motion";
import { Button } from "@/components/ui/button";
import { useAppMode, useStandaloneMobileMode, useLandscape } from "./app-mode";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

/** Current pathname from the browser location (updates on popstate and nav clicks). */
function usePathname() {
  const [pathname, setPathname] = useState(() =>
    typeof window !== "undefined" ? window.location.pathname : "/",
  );
  useLayoutEffect(() => {
    const sync = () => setPathname(window.location.pathname);
    window.addEventListener("popstate", sync);
    return () => window.removeEventListener("popstate", sync);
  }, []);
  return [pathname, setPathname] as const;
}

/** The consumer nav entry matching the current pathname (exact match, matching Link behavior). */
function activeConsumerNav(pathname: string) {
  return consumerNav.find((item) => item.path === pathname) ?? null;
}

export function Brand() {
  return (
    <Link to="/" className="brand" aria-label="GridWise home">
      <svg className="brand-symbol" viewBox="0 0 30 35" fill="none" aria-hidden="true">
        <path
          d="M16 2 3 19h10l-2 14 16-20H17l3-11Z"
          stroke="currentColor"
          strokeWidth="2.3"
          strokeLinejoin="round"
        />
        <path d="m4 12 7-9M21 30l6-8" stroke="currentColor" strokeWidth="1.3" />
      </svg>
      <span>
        Grid<span className="mark-word">Wise</span>
      </span>
    </Link>
  );
}
export function SiteHeader({ showHomeEnergy = true }: { showHomeEnergy?: boolean } = {}) {
  const appMode = useAppMode();
  return (
    <header className="site-header">
      <nav className={`site-nav${showHomeEnergy ? "" : " site-nav-centered"}`}>
        <Brand />
        <div className="site-nav-links">
          {!appMode && (
            <Link to="/" activeOptions={{ exact: true }}>
              Home
            </Link>
          )}
          <Link to="/consumer">Consumer</Link>
          {!appMode && (
            <>
              <Link to="/engineer">Grid Simulator</Link>
              <Link to="/judges">For Judges</Link>
            </>
          )}
        </div>
      </nav>
    </header>
  );
}
const consumerNav = [
  { name: "Overview", path: "/consumer", icon: LayoutDashboard },
  { name: "Appliances", path: "/consumer/appliances", icon: Zap },
  { name: "Insights", path: "/consumer/savings", icon: BarChart3 },
  { name: "Goals", path: "/consumer/goals", icon: Target },
] as const;
export function AppShell({
  mode,
  children,
  title,
  embedded = false,
}: {
  mode: "consumer" | "engineer";
  children: ReactNode;
  title: string;
  embedded?: boolean;
}) {
  const [dialog, setDialog] = useState<"profile" | "notifications" | null>(null);
  const [websiteMenuOpen, setWebsiteMenuOpen] = useState(false);
  const engineer = mode === "engineer";
  const appMode = useAppMode();
  const mobileStandalone = useStandaloneMobileMode();
  const landscape = useLandscape();
  const { dataset } = useCity();
  const { user, profile } = useAuth();
  const {
    appliancesLoading,
    accountAppliancesLoaded,
    accountApplianceCount,
    guestApplianceCount,
    importingGuestAppliances,
    importGuestAppliances,
    dismissGuestImport,
    useAccountOnly: clearGuestData,
    applianceSyncError,
  } = useWorkspace();
  const [confirmAccountOnly, setConfirmAccountOnly] = useState(false);
  const consumerTheme = useConsumerTheme();
  const reduceMotion = useReducedMotion() ?? false;
  const [pathname] = usePathname();
  const activeConsumer = activeConsumerNav(pathname);
  useLayoutEffect(() => {
    if (!engineer) return;
    const root = document.documentElement;
    const addedDark = !root.classList.contains("dark");
    const addedEngineerTheme = !root.classList.contains("engineer-theme");
    root.classList.add("dark", "engineer-theme");
    return () => {
      if (addedDark) root.classList.remove("dark");
      if (addedEngineerTheme) root.classList.remove("engineer-theme");
    };
  }, [engineer]);
  if (embedded) return <>{children}</>;
  return (
    <div
      className={`app-shell ${engineer ? "dark grid-shell" : consumerTheme.dialogClassName} ${!engineer && mobileStandalone ? "mobile-consumer-shell" : ""} ${!engineer && !mobileStandalone ? "consumer-desktop-shell" : ""}`}
    >
      {!engineer && (
        <aside className="app-sidebar">
          <Brand />
          <div>
            <p className="mode-label">
              {mobileStandalone ? "Your home, connected" : "Home workspace"}
            </p>
            <nav className="side-links">
              {consumerNav.map((item) => (
                <Link
                  to={item.path}
                  key={item.name}
                  activeOptions={{ exact: true }}
                  activeProps={{ className: "active" }}
                  title={item.name}
                >
                  <item.icon size={17} />
                  <span>{item.name}</span>
                </Link>
              ))}
            </nav>
          </div>
          <div className="sidebar-bottom">
            {(!mobileStandalone || landscape) && (
              <button
                type="button"
                className="desktop-settings"
                onClick={() => setDialog("profile")}
              >
                <Settings size={17} />
                <span>Settings</span>
              </button>
            )}
            {!appMode && (
              <Link to="/engineer" title="Switch workspace">
                <Wrench size={16} />
                <span>
                  Engineering mode <ArrowRight size={12} className="inline ml-1" />
                </span>
              </Link>
            )}
            {!appMode && (
              <Link to="/" title="Back to home">
                <Home size={16} />
                <span>Back to home</span>
              </Link>
            )}
          </div>
        </aside>
      )}
      <div className="app-main">
        {!engineer && !mobileStandalone && (
          <header className="consumer-website-header">
            <Brand />
            <div className="consumer-website-header-actions">
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label={websiteMenuOpen ? "Close navigation menu" : "Open navigation menu"}
                aria-expanded={websiteMenuOpen}
                aria-controls="consumer-website-menu"
                onClick={() => setWebsiteMenuOpen((open) => !open)}
              >
                <Menu size={20} />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label="Profile and settings"
                onClick={() => setDialog("profile")}
              >
                <span className="avatar">
                  <UserRound size={15} />
                </span>
              </Button>
            </div>
            <nav
              id="consumer-website-menu"
              className="consumer-website-menu"
              aria-label="Consumer navigation"
              hidden={!websiteMenuOpen}
            >
              <AnimatePresence initial={false}>
                {websiteMenuOpen && (
                  <motion.div
                    className="consumer-website-menu-inner"
                    initial={
                      reduceMotion
                        ? { opacity: 1, y: 0, scale: 1 }
                        : { opacity: 0, y: -8, scale: 0.98 }
                    }
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: reduceMotion ? 0 : -6, scale: reduceMotion ? 1 : 0.985 }}
                    transition={{ duration: reduceMotion ? 0 : 0.22, ease: [0.22, 1, 0.36, 1] }}
                  >
                    {consumerNav.map((item) => (
                      <Link
                        key={item.name}
                        to={item.path}
                        activeOptions={{ exact: true }}
                        onClick={() => setWebsiteMenuOpen(false)}
                      >
                        <item.icon size={17} />
                        <span>{item.name}</span>
                      </Link>
                    ))}
                    <button
                      type="button"
                      onClick={() => {
                        setWebsiteMenuOpen(false);
                        setDialog("profile");
                      }}
                    >
                      <Settings size={17} />
                      <span>Settings</span>
                    </button>
                  </motion.div>
                )}
              </AnimatePresence>
            </nav>
          </header>
        )}
        {!engineer && mobileStandalone && !landscape && (
          <header className="mobile-consumer-header">
            <span aria-hidden="true" />
            <span className="mobile-header-title" />
            <Button
              variant="ghost"
              size="icon"
              aria-label="Profile and settings"
              onClick={() => setDialog("profile")}
            >
              <Settings size={18} />
            </Button>
          </header>
        )}
        <header className="app-topbar">
          {engineer ? (
            <>
              <Brand />
              <div className="engineering-topbar-right">
                <nav className="engineering-topbar-nav" aria-label="Workspace navigation">
                  <Link
                    to="/consumer"
                    title="Switch to consumer energy"
                    activeProps={{ "aria-current": "page", "data-status": "active" }}
                  >
                    Consumer energy
                  </Link>
                  <Link
                    to="/"
                    title="Back to home"
                    activeProps={{ "aria-current": "page", "data-status": "active" }}
                  >
                    Home
                  </Link>
                </nav>
                <div className="topbar-actions">
                  <div className="household-name">
                    {dataset?.city.name ?? "Your grid"}
                    <small className="block text-muted-foreground text-[9px] mt-1">
                      Session workspace
                    </small>
                  </div>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label="Notifications"
                    title="Notifications"
                    onClick={() => setDialog("notifications")}
                  >
                    <Bell size={16} />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label="Profile menu"
                    title="Profile menu"
                    onClick={() => setDialog("profile")}
                  >
                    <span className="avatar">
                      <UserRound size={15} />
                    </span>
                  </Button>
                </div>
              </div>
            </>
          ) : (
            <>
              <div className="topbar-breadcrumb">
                Consumer Energy <span className="mx-3">/</span> <strong>{title}</strong>
              </div>
              <div className="topbar-actions">
                <div className="household-name">{profile?.displayName || "Your household"}</div>
                <Button
                  variant="ghost"
                  size="icon"
                  className="consumer-theme-toggle"
                  aria-label={consumerTheme.isDark ? "Switch to light mode" : "Switch to dark mode"}
                  title={consumerTheme.isDark ? "Switch to light mode" : "Switch to dark mode"}
                  onClick={consumerTheme.toggleTheme}
                >
                  {consumerTheme.isDark ? <Sun size={16} /> : <Moon size={16} />}
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label="Notifications"
                  title="Notifications"
                  onClick={() => setDialog("notifications")}
                >
                  <Bell size={16} />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label="Profile menu"
                  title="Profile menu"
                  onClick={() => setDialog("profile")}
                >
                  <span className="avatar">
                    <UserRound size={15} />
                  </span>
                </Button>
              </div>
            </>
          )}
        </header>
        {children}
        {!engineer && Boolean(user) && accountAppliancesLoaded && guestApplianceCount > 0 && (
          <Dialog open onOpenChange={() => undefined}>
            <DialogContent className={consumerTheme.dialogClassName}>
              <DialogHeader>
                <DialogTitle>Choose your appliance list</DialogTitle>
                <DialogDescription>
                  This device has {guestApplianceCount} appliance
                  {guestApplianceCount === 1 ? "" : "s"}; your account has {accountApplianceCount}.
                </DialogDescription>
              </DialogHeader>
              {applianceSyncError && (
                <p role="alert" className="text-sm text-destructive">
                  {applianceSyncError}
                </p>
              )}
              <div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
                <Button variant="outline" onClick={() => setConfirmAccountOnly(true)}>
                  Use account only
                </Button>
                <Button
                  disabled={importingGuestAppliances}
                  onClick={() => {
                    void importGuestAppliances()
                      .then(dismissGuestImport)
                      .catch(() => undefined);
                  }}
                >
                  {importingGuestAppliances ? "Importing…" : "Merge both"}
                </Button>
              </div>
            </DialogContent>
          </Dialog>
        )}
        <Dialog open={confirmAccountOnly} onOpenChange={setConfirmAccountOnly}>
          <DialogContent className={consumerTheme.dialogClassName}>
            <DialogHeader>
              <DialogTitle>Delete guest data?</DialogTitle>
              <DialogDescription>
                This permanently deletes the appliances and goals saved as a guest in this browser.
              </DialogDescription>
            </DialogHeader>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setConfirmAccountOnly(false)}>
                Cancel
              </Button>
              <Button
                variant="destructive"
                onClick={() => {
                  clearGuestData();
                  setConfirmAccountOnly(false);
                }}
              >
                Delete guest data
              </Button>
            </div>
          </DialogContent>
        </Dialog>
        {!engineer && mobileStandalone && !landscape && (
          <nav className="mobile-consumer-nav" aria-label="Consumer navigation">
            {(
              [
                ["Overview", "/consumer", LayoutDashboard],
                ["Appliances", "/consumer/appliances", Zap],
                ["Insights", "/consumer/savings", BarChart3],
                ["Goals", "/consumer/goals", Target],
              ] as const
            ).map(([label, path, Icon]) => {
              const isActive = activeConsumer?.path === path;
              return (
                <Link
                  key={label}
                  to={path}
                  activeOptions={{ exact: true }}
                  activeProps={{ className: "active" }}
                  aria-label={label}
                  className="mobile-consumer-nav-item"
                >
                  {isActive && (
                    <motion.span
                      {...(reduceMotion ? {} : { layoutId: "consumer-mobile-tab-indicator" })}
                      className="mobile-nav-indicator"
                      transition={{ type: "spring", stiffness: 420, damping: 36, mass: 0.7 }}
                      aria-hidden="true"
                    />
                  )}
                  <Icon size={19} strokeWidth={1.8} />
                  <span>{label}</span>
                </Link>
              );
            })}
          </nav>
        )}
        {engineer && (
          <div className="status-bar">
            <span className="flex gap-2 items-center">Your grid workspace</span>
            <span>Entries saved for this session only</span>
          </div>
        )}
      </div>
      <Dialog
        open={dialog !== null}
        onOpenChange={(open) => {
          if (!open) setDialog(null);
        }}
      >
        <DialogContent
          className={
            engineer
              ? undefined
              : `${consumerTheme.dialogClassName}${mobileStandalone ? " mobile-consumer-dialog" : ""}`
          }
        >
          <div className="mobile-consumer-dialog-scroll">
            <DialogHeader>
              <DialogTitle>{dialog === "profile" ? "Your workspace" : "Notifications"}</DialogTitle>
              <DialogDescription>
                {dialog === "profile"
                  ? engineer
                    ? "Your grid workspace"
                    : "Manage your account, display name, and appliance workspace."
                  : "No notifications yet"}
              </DialogDescription>
            </DialogHeader>
            {dialog === "profile" ? (
              engineer ? (
                <>
                  <div className="analysis-metric">
                    <span>Workspace</span>
                    <strong>Your grid</strong>
                  </div>
                  <Link
                    to="/consumer"
                    onClick={() => setDialog(null)}
                    className="text-success flex items-center gap-2"
                  >
                    Switch to consumer mode <ArrowRight size={14} />
                  </Link>
                </>
              ) : (
                <AccountPanel />
              )
            ) : (
              <p className="text-xs text-muted-foreground">You’re all caught up.</p>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
export function PageHeading({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="page-heading">
      <div>
        <h1>{title}</h1>
        <p>{description}</p>
      </div>
      {action}
    </div>
  );
}
export function PanelTitle({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="panel-title">
      <div>
        <h2>{title}</h2>
        {description && <p>{description}</p>}
      </div>
      {action}
    </div>
  );
}
export function Metric({
  label,
  value,
  unit,
  foot,
  icon: Icon,
  positive = false,
}: {
  label: string;
  value: string;
  unit?: string;
  foot: string;
  icon: LucideIcon;
  positive?: boolean;
}) {
  const valueIsNumeric = /^-?\d[\d,.]*$/.test(value.trim());
  const [prefix, suffix] = unit ? [value, unit] : [value, undefined];
  return (
    <div className="metric">
      <div className="metric-label">
        <span className="metric-icon">
          <Icon size={14} strokeWidth={2} />
        </span>
        {label}
      </div>
      <div className="metric-value">
        {valueIsNumeric ? <AnimatedValueString value={prefix} /> : value}{" "}
        {suffix && <small>{suffix}</small>}
      </div>
      <div className="metric-foot">
        {positive && <ArrowDownLeft size={12} className="inline text-success mr-1" />}
        <span className={positive ? "text-success" : ""}>{foot}</span>
      </div>
    </div>
  );
}
export const pageHead = (title: string, description: string) => ({
  meta: [
    { title: `${title} | GridWise` },
    { name: "description", content: description },
    { property: "og:title", content: `${title} | GridWise` },
    { property: "og:description", content: description },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary_large_image" },
  ],
});
