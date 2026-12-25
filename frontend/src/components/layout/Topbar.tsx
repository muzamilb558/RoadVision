import { Link, useLocation } from "react-router-dom";
import { HugeiconsIcon } from "@hugeicons/react";
import { Menu01Icon, Upload04Icon } from "@hugeicons/core-free-icons";
import { Button } from "@/components/ui/button";
import { NAV_ITEMS } from "./Sidebar";

interface TopbarProps {
  onOpenMobile: () => void;
  statusSlot?: React.ReactNode;
}

export function Topbar({ onOpenMobile, statusSlot }: TopbarProps) {
  const { pathname } = useLocation();
  const active = pathname.startsWith("/inspections/")
    ? {
        label: "Inspection Report",
        subtitle: "Persisted inspection details, imagery, and exports",
      }
    : (NAV_ITEMS.find((item) =>
        item.to === "/" ? pathname === "/" : pathname.startsWith(item.to),
      ) ?? NAV_ITEMS[0]);

  return (
    <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center justify-between gap-4 border-b border-border/80 bg-background/95 px-4 backdrop-blur-md md:px-6">
      <div className="flex min-w-0 items-center gap-3">
        <button
          type="button"
          onClick={onOpenMobile}
          aria-label="Open navigation menu"
          className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-border bg-card text-foreground hover:bg-secondary md:hidden cursor-pointer"
        >
          <HugeiconsIcon icon={Menu01Icon} size={18} />
        </button>
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-foreground sm:text-[15px]">
            {active.label}
          </p>
          <p className="hidden truncate text-[11px] text-muted-foreground sm:block">
            {active.subtitle}
          </p>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-2.5 sm:gap-3">
        {statusSlot}
        {pathname !== "/inspect" ? (
          <Button asChild size="sm" className="h-9">
            <Link to="/inspect" aria-label="New Inspection">
              <HugeiconsIcon icon={Upload04Icon} size={16} />
              <span className="hidden sm:inline">New Inspection</span>
            </Link>
          </Button>
        ) : null}
      </div>
    </header>
  );
}
