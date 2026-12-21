import { HugeiconsIcon } from "@hugeicons/react";
import { RefreshIcon } from "@hugeicons/core-free-icons";
import { useInspection } from "@/context/InspectionContext";
import { cn } from "@/lib/utils";

export function BackendStatusBadge() {
  const {
    healthState: { health, connectionState, refresh },
  } = useInspection();

  const dotClass =
    connectionState === "online"
      ? "bg-success"
      : connectionState === "degraded"
        ? "bg-warning"
        : connectionState === "offline"
          ? "bg-destructive"
          : "bg-muted-foreground animate-pulse";

  const label =
    connectionState === "online"
      ? `API Online · ${health?.device ?? "ready"}`
      : connectionState === "degraded"
        ? "Model Unavailable"
        : connectionState === "offline"
          ? "API Offline"
          : "Checking API...";

  return (
    <div className="flex items-center gap-1.5 rounded-full border border-border bg-card px-2.5 py-1 text-xs">
      <span className={cn("size-2 shrink-0 rounded-full", dotClass)} aria-hidden="true" />
      <span className="hidden max-w-[160px] truncate font-medium text-foreground sm:inline">
        {label}
      </span>
      <button
        type="button"
        onClick={() => void refresh()}
        title="Refresh backend health status"
        aria-label="Refresh backend health status"
        className="ml-0.5 flex size-5 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground cursor-pointer"
      >
        <HugeiconsIcon
          icon={RefreshIcon}
          size={12}
          className={cn(connectionState === "checking" && "animate-spin")}
        />
      </button>
    </div>
  );
}
