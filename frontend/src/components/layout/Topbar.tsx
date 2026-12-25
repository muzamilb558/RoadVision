import { Link, useLocation } from "react-router-dom";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { HugeiconsIcon } from "@hugeicons/react";
import { Menu01Icon, Moon02Icon, Sun01Icon, Upload04Icon } from "@hugeicons/core-free-icons";
import { EASE_OUT } from "@/components/motion/MotionPrimitives";
import { Button } from "@/components/ui/button";
import { useTheme } from "@/hooks/useTheme";
import { NAV_ITEMS } from "./Sidebar";

interface TopbarProps {
  onOpenMobile: () => void;
  statusSlot?: React.ReactNode;
}

export function Topbar({ onOpenMobile, statusSlot }: TopbarProps) {
  const { pathname } = useLocation();
  const { theme, toggleTheme } = useTheme();
  const prefersReduced = useReducedMotion();
  const sectionLabel = pathname.startsWith("/inspections/")
    ? "Inspection Report"
    : (
        NAV_ITEMS.find((item) =>
          item.to === "/" ? pathname === "/" : pathname.startsWith(item.to),
        ) ?? NAV_ITEMS[0]
      ).shortLabel;
  const nextThemeLabel = theme === "dark" ? "Switch to light mode" : "Switch to dark mode";

  return (
    <header className="sticky top-0 z-30 flex h-12 shrink-0 items-center justify-between gap-3 border-b border-border/80 bg-background/95 px-4 backdrop-blur-md md:px-6">
      <div className="flex min-w-0 items-center gap-2.5">
        <button
          type="button"
          onClick={onOpenMobile}
          aria-label="Open navigation menu"
          className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-border bg-card text-foreground hover:bg-secondary md:hidden cursor-pointer"
        >
          <HugeiconsIcon icon={Menu01Icon} size={17} />
        </button>
        <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1.5 text-xs">
          <span className="hidden text-muted-foreground sm:inline">RoadVision</span>
          <span className="hidden text-muted-foreground/70 sm:inline" aria-hidden="true">
            /
          </span>
          <span className="truncate font-medium text-foreground">{sectionLabel}</span>
        </nav>
      </div>

      <div className="flex shrink-0 items-center gap-2 sm:gap-2.5">
        <button
          type="button"
          onClick={toggleTheme}
          aria-label={nextThemeLabel}
          title={nextThemeLabel}
          className="relative flex size-8 shrink-0 items-center justify-center overflow-hidden rounded-full border border-border bg-card text-foreground transition-colors hover:bg-secondary cursor-pointer"
        >
          <AnimatePresence mode="wait" initial={false}>
            <motion.span
              key={theme}
              initial={prefersReduced ? false : { rotate: -70, scale: 0.6, opacity: 0 }}
              animate={{ rotate: 0, scale: 1, opacity: 1 }}
              exit={prefersReduced ? { opacity: 0 } : { rotate: 70, scale: 0.6, opacity: 0 }}
              transition={{ duration: prefersReduced ? 0 : 0.18, ease: EASE_OUT }}
              className="flex items-center justify-center"
            >
              <HugeiconsIcon icon={theme === "dark" ? Sun01Icon : Moon02Icon} size={16} />
            </motion.span>
          </AnimatePresence>
        </button>
        {statusSlot}
        {pathname !== "/inspect" ? (
          <Button asChild size="sm" className="h-8">
            <Link to="/inspect" aria-label="New Inspection">
              <HugeiconsIcon icon={Upload04Icon} size={15} />
              <span className="hidden sm:inline">New Inspection</span>
            </Link>
          </Button>
        ) : null}
      </div>
    </header>
  );
}
