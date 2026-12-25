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

  const v1Ready = health?.models?.v1_dashcam?.ready ?? health?.model_available ?? false;
  const v2Ready = health?.models?.v2_closeup?.ready ?? false;
  const deviceLabel = health?.device ?? "ready";

  const label =
    connectionState === "online"
      ? `API Online · ${deviceLabel}`
      : connectionState === "degraded"
        ? "Model Unavailable"
        : connectionState === "offline"
          ? "API Offline"
          : "Checking API...";

  const tooltip =
    connectionState === "online"
      ? v2Ready
        ? `v1 YOLOv12s + v2 YOLO11s ready on ${deviceLabel}`
        : v1Ready
          ? `v1 YOLOv12s ready on ${deviceLabel} (v2 unavailable)`
          : `API online on ${deviceLabel}`
      : connectionState === "degraded"
        ? "Local detection model unavailable"
        : connectionState === "offline"
          ? "Cannot reach RoadVision FastAPI backend"
          : "Checking local backend health";

  return (
    <div
      role="status"
      aria-live="polite"
      title={tooltip}
      className="flex items-center gap-1.5 rounded-full border border-border bg-card pl-2.5 pr-1 py-0.5 text-xs"
    >
      <span className={cn("size-2 shrink-0 rounded-full", dotClass)} aria-hidden="true" />
      <span className="max-w-[160px] truncate font-medium text-foreground max-sm:sr-only">
        {label}
      </span>
      <button
        type="button"
        onClick={() => void refresh()}
        title="Refresh backend health status"
        aria-label="Refresh backend health status"
        className="flex size-7 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground cursor-pointer"
      >
        <HugeiconsIcon
          icon={RefreshIcon}
          size={14}
          className={cn(connectionState === "checking" && "animate-spin")}
        />
      </button>
    </div>
  );
}
