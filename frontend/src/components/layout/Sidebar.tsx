import { NavLink } from "react-router-dom";
import { motion, useReducedMotion } from "framer-motion";
import { HugeiconsIcon, type IconSvgElement } from "@hugeicons/react";
import {
  AiChipIcon,
  BalanceScaleIcon,
  Camera01Icon,
  Cancel01Icon,
  DashboardSquare01Icon,
  File02Icon,
  MapsLocation01Icon,
  Road01Icon,
  SidebarLeft01Icon,
  Target02Icon,
} from "@hugeicons/core-free-icons";
import { SPRING_CRISP } from "@/components/motion/MotionPrimitives";
import { ModalDialog } from "@/components/ui/modal-dialog";
import { cn } from "@/lib/utils";

export interface NavItemConfig {
  to: string;
  label: string;
  shortLabel: string;
  subtitle: string;
  icon: IconSvgElement;
}

export const NAV_ITEMS: NavItemConfig[] = [
  {
    to: "/",
    label: "Overview",
    shortLabel: "Overview",
    subtitle: "Road damage metrics across local and cloud inspections",
    icon: DashboardSquare01Icon,
  },
  {
    to: "/inspect",
    label: "Road Inspection",
    shortLabel: "Inspection",
    subtitle: "Inspect road photos locally or with optional cloud scan",
    icon: Camera01Icon,
  },
  {
    to: "/detections",
    label: "Detection Results",
    shortLabel: "Detections",
    subtitle: "Browse detections from both models with original labels",
    icon: Target02Icon,
  },
  {
    to: "/severity",
    label: "Severity Prioritization",
    shortLabel: "Severity",
    subtitle: "Local risk scores alongside unassessed cloud records",
    icon: BalanceScaleIcon,
  },
  {
    to: "/reports",
    label: "Inspection Reports",
    shortLabel: "Reports",
    subtitle: "Saved inspection history with filters and CSV/JSON exports",
    icon: File02Icon,
  },
  {
    to: "/map",
    label: "Damage Map",
    shortLabel: "Damage Map",
    subtitle: "Geolocated road damage inspections across the GIS map",
    icon: MapsLocation01Icon,
  },
  {
    to: "/model",
    label: "About the Model",
    shortLabel: "Model Info",
    subtitle: "Model specs, verified benchmarks, licensing, and limitations",
    icon: AiChipIcon,
  },
];

interface SidebarProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

function BrandMark({ collapsed }: { collapsed: boolean }) {
  return (
    <div className={cn("flex items-center gap-3", collapsed && "justify-center")}>
      <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground shadow-sm">
        <HugeiconsIcon icon={Road01Icon} size={20} strokeWidth={2} />
      </div>
      {!collapsed ? (
        <div className="min-w-0">
          <div className="truncate text-sm font-semibold tracking-tight text-foreground">
            RoadVision
          </div>
          <div className="truncate text-[11px] text-muted-foreground">
            Infrastructure AI
          </div>
        </div>
      ) : null}
    </div>
  );
}

function NavList({
  collapsed,
  layoutId,
  onNavigate,
}: {
  collapsed: boolean;
  layoutId: string;
  onNavigate?: () => void;
}) {
  const prefersReduced = useReducedMotion();

  return (
    <nav aria-label="Primary navigation" className="flex flex-col gap-1 px-3 py-4">
      {!collapsed ? (
        <div className="px-2.5 pb-1.5 text-[11px] font-medium tracking-wider text-muted-foreground/80 uppercase">
          Workspace
        </div>
      ) : null}
      {NAV_ITEMS.map((item) => (
        <NavLink
          key={item.to}
          to={item.to}
          end={item.to === "/"}
          onClick={onNavigate}
          title={collapsed ? item.label : undefined}
          className={({ isActive }) =>
            cn(
              "group relative flex h-10 items-center gap-3 rounded-lg px-2.5 text-sm font-medium transition-colors",
              collapsed && "justify-center px-0",
              isActive
                ? "text-primary-text"
                : "text-muted-foreground hover:bg-sidebar-accent hover:text-sidebar-foreground",
            )
          }
        >
          {({ isActive }) => (
            <>
              {isActive ? (
                <motion.span
                  layoutId={layoutId}
                  transition={prefersReduced ? { duration: 0 } : SPRING_CRISP}
                  aria-hidden="true"
                  className="absolute inset-0 rounded-lg bg-primary/28 ring-1 ring-inset ring-eucalyptus/25"
                />
              ) : null}
              <HugeiconsIcon
                icon={item.icon}
                size={19}
                className={cn(
                  "relative z-10 shrink-0 transition-colors",
                  isActive
                    ? "text-primary-text"
                    : "text-muted-foreground group-hover:text-foreground",
                )}
              />
              {!collapsed ? <span className="relative z-10 truncate">{item.shortLabel}</span> : null}
            </>
          )}
        </NavLink>
      ))}
    </nav>
  );
}

export function Sidebar({
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  return (
    <>
      {/* Desktop collapsible sidebar */}
      <aside
        className={cn(
          "hidden h-screen shrink-0 flex-col border-r border-sidebar-border bg-sidebar transition-[width] duration-200 md:sticky md:top-0 md:flex",
          collapsed ? "w-[74px]" : "w-64",
        )}
      >
        <div
          className={cn(
            "flex h-12 shrink-0 items-center border-b border-sidebar-border px-4",
            collapsed ? "justify-center" : "justify-between",
          )}
        >
          <BrandMark collapsed={collapsed} />
          {!collapsed ? (
            <button
              type="button"
              onClick={onToggleCollapse}
              aria-label="Collapse sidebar"
              className="flex size-8 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-sidebar-accent hover:text-foreground cursor-pointer"
            >
              <HugeiconsIcon icon={SidebarLeft01Icon} size={18} />
            </button>
          ) : null}
        </div>

        <div className="flex-1 overflow-y-auto">
          <NavList collapsed={collapsed} layoutId="sidebar-active-indicator" />
        </div>

        <div className="border-t border-sidebar-border p-3">
          {collapsed ? (
            <button
              type="button"
              onClick={onToggleCollapse}
              aria-label="Expand sidebar"
              title="Expand sidebar"
              className="flex h-10 w-full items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-sidebar-accent hover:text-foreground cursor-pointer"
            >
              <HugeiconsIcon icon={SidebarLeft01Icon} size={18} />
            </button>
          ) : (
            <p className="truncate px-1 text-center text-[11px] text-muted-foreground">
              RoadVision v2 · Local-first AI
            </p>
          )}
        </div>
      </aside>

      {/* Mobile slide-over drawer */}
      <ModalDialog
        open={mobileOpen}
        onClose={onCloseMobile}
        ariaLabel="Navigation menu"
        variant="drawer-left"
        backdropClassName="items-stretch justify-start bg-black/60 p-0 md:hidden"
        className="flex h-full"
      >
        <aside className="relative flex h-full w-72 max-w-[85vw] flex-col border-r border-sidebar-border bg-sidebar shadow-xl">
          <div className="flex h-12 items-center justify-between border-b border-sidebar-border px-4">
            <BrandMark collapsed={false} />
            <button
              type="button"
              onClick={onCloseMobile}
              aria-label="Close navigation menu"
              className="flex size-8 items-center justify-center rounded-md text-muted-foreground hover:bg-sidebar-accent hover:text-foreground cursor-pointer"
            >
              <HugeiconsIcon icon={Cancel01Icon} size={18} />
            </button>
          </div>
          <div className="flex-1 overflow-y-auto">
            <NavList
              collapsed={false}
              layoutId="mobile-sidebar-active-indicator"
              onNavigate={onCloseMobile}
            />
          </div>
          <div className="border-t border-sidebar-border p-3">
            <p className="truncate px-1 text-center text-[11px] text-muted-foreground">
              RoadVision v2 · Local-first AI
            </p>
          </div>
        </aside>
      </ModalDialog>
    </>
  );
}
