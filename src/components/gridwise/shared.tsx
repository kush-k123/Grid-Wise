import { Link } from "@tanstack/react-router";
import {
  Activity,
  ArrowDownLeft,
  ArrowRight,
  Bell,
  ChartNoAxesCombined,
  ChevronDown,
  Cpu,
  FileText,
  Gauge,
  Home,
  LayoutDashboard,
  Leaf,
  MapPin,
  Network,
  ScanLine,
  Settings,
  Target,
  UserRound,
  Wrench,
  Zap,
  type LucideIcon,
} from "lucide-react";
import { useState, type ReactNode } from "react";
import { useCity } from "./city-store";
import { useAuth } from "./auth-store";
import { AccountPanel } from "./account-panel";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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
export function SiteHeader() {
  const { user, loading } = useAuth();
  return (
    <header className="site-header">
      <nav className="site-nav">
        <Brand />
        <div className="site-nav-links">
          <Link to="/" activeOptions={{ exact: true }}>
            Home
          </Link>
          <Link to="/consumer">Consumer</Link>
          <Link to="/engineer">Grid Simulator</Link>
          <Link to="/about">About</Link>
        </div>
        <Button asChild variant="heroOutline" className="nav-cta">
          {user ? (
            <Link to="/consumer/appliances">
              My appliances <ArrowRight />
            </Link>
          ) : (
            <Link to="/auth" search={{ redirect: "/consumer" }}>
              {loading ? "Account" : "Sign in"} <ArrowRight />
            </Link>
          )}
        </Button>
      </nav>
    </header>
  );
}
export function Footer() {
  return (
    <footer className="site-footer">
      <Brand />
      <span>© 2026 GridWise. A brighter energy future.</span>
      <span className="flex items-center gap-2">
        <span className="status-dot" />
        Frontend prototype · Fictional data
      </span>
    </footer>
  );
}
const consumerNav = [
  { name: "Overview", path: "/consumer", icon: LayoutDashboard },
  { name: "My Appliances", path: "/consumer/appliances", icon: ScanLine },
  { name: "Energy Breakdown", path: "/consumer/breakdown", icon: ChartNoAxesCombined },
  { name: "Savings Opportunities", path: "/consumer/savings", icon: Leaf },
  { name: "Usage History", path: "/consumer/history", icon: Activity },
  { name: "Goals", path: "/consumer/goals", icon: Target },
] as const;
const engineerNav = [
  { name: "Electricity map", path: "/engineer", icon: MapPin },
  { name: "Network editor", path: "/engineer/topology", icon: Network },
  { name: "Flow workspace", path: "/engineer/power-flow", icon: Zap },
  { name: "Scenarios", path: "/engineer/scenarios", icon: Gauge },
  { name: "Assets", path: "/engineer/assets", icon: Cpu },
  { name: "Reports", path: "/engineer/reports", icon: FileText },
] as const;
export function AppShell({
  mode,
  children,
  title,
}: {
  mode: "consumer" | "engineer";
  children: ReactNode;
  title: string;
}) {
  const [dialog, setDialog] = useState<"profile" | "notifications" | null>(null);
  const engineer = mode === "engineer";
  const { dataset } = useCity();
  const { user, profile } = useAuth();
  return (
    <div className={`app-shell ${engineer ? "dark grid-shell" : ""}`}>
      <aside className="app-sidebar">
        <Brand />
        <div>
          <p className="mode-label">
            {engineer ? "Grid workspace" : "Your home, connected"}
          </p>
          <nav className="side-links">
            {(engineer ? engineerNav : consumerNav).map((item) => (
              <Link
                to={item.path}
                key={item.name}
                activeOptions={{ exact: true }}
                title={item.name}
              >
                <item.icon size={17} />
                <span>{item.name}</span>
              </Link>
            ))}
          </nav>
        </div>
        <div className="sidebar-bottom">
          {engineer && (
            <Link to="/engineer/city" title="City visualization">
              <MapPin size={16} />
              <span>City visualization</span>
            </Link>
          )}
          <Link to={engineer ? "/consumer" : "/engineer"} title="Switch workspace">
            <Wrench size={16} />
            <span>
              {engineer ? "Consumer energy" : "Engineering mode"}{" "}
              <ArrowRight size={12} className="inline ml-1" />
            </span>
          </Link>
          <Link to="/" title="Back to home">
            <Home size={16} />
            <span>Back to home</span>
          </Link>
        </div>
      </aside>
      <div className="app-main">
        <header className="app-topbar">
          <div className="topbar-breadcrumb">
            {engineer ? "Engineering" : "Consumer Energy"} <span className="mx-3">/</span>{" "}
            <strong>{title}</strong>
          </div>
          <div className="topbar-actions">
            <div className="household-name">
              {engineer
                ? (dataset?.city.name ?? "Your grid")
                : (profile?.displayName || user?.email || "Your household")}
              <small className="block text-muted-foreground text-[9px] mt-1">
                {engineer ? "Session workspace" : "Appliances saved to your account"}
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
        </header>
        {children}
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
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{dialog === "profile" ? "Your workspace" : "Notifications"}</DialogTitle>
            <DialogDescription>
              {dialog === "profile"
                ? engineer
                  ? "Your grid workspace"
                  : "Manage your display name, saved appliances, and sign-in session."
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
  return (
    <div className="metric">
      <div className="metric-label">
        {label}
        <Icon size={15} />
      </div>
      <div className="metric-value">
        {value} <small>{unit}</small>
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
