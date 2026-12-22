import { HugeiconsIcon } from "@hugeicons/react";
import {
  CloudIcon,
  LaptopIcon,
  TestTube01Icon,
  Wifi01Icon,
  WifiOff01Icon,
} from "@hugeicons/core-free-icons";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import type { CloudStatusResponse, InspectionMode } from "@/types/api";

interface ModeSelectorProps {
  mode: InspectionMode;
  onChange: (nextMode: InspectionMode) => void;
  disabled?: boolean;
  localModelAvailable?: boolean;
  localDevice?: string;
  cloudStatus: CloudStatusResponse | null;
}

export function ModeSelector({
  mode,
  onChange,
  disabled = false,
  localModelAvailable = false,
  localDevice,
  cloudStatus,
}: ModeSelectorProps) {
  return (
    <div
      role="radiogroup"
      aria-label="Inspection model mode"
      className="grid gap-3 md:grid-cols-2"
    >
      {/* MODE A: Default Local Production Pipeline */}
      <button
        type="button"
        role="radio"
        aria-checked={mode === "standard"}
        disabled={disabled}
        onClick={() => onChange("standard")}
        className={cn(
          "flex min-w-0 flex-col gap-2.5 rounded-xl border p-4 text-left transition-colors cursor-pointer disabled:cursor-not-allowed disabled:opacity-60",
          mode === "standard"
            ? "border-primary bg-primary/8 ring-1 ring-primary/35"
            : "border-border bg-card hover:border-border/80 hover:bg-secondary/35",
        )}
      >
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span
              className={cn(
                "flex size-9 shrink-0 items-center justify-center rounded-lg",
                mode === "standard"
                  ? "bg-primary/18 text-primary"
                  : "bg-secondary text-muted-foreground",
              )}
            >
              <HugeiconsIcon icon={LaptopIcon} size={18} />
            </span>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-foreground">Standard Road Inspection</p>
              <p className="text-xs text-muted-foreground">Local YOLOv12s · RDD2022</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <Badge variant="default">Default</Badge>
            <Badge variant={localModelAvailable ? "success" : "muted"}>
              <HugeiconsIcon icon={WifiOff01Icon} size={12} />
              Offline{localDevice ? ` · ${localDevice}` : ""}
            </Badge>
          </div>
        </div>

        <p className="text-xs leading-relaxed text-muted-foreground">
          Production pipeline with full severity scoring, session analytics, and CSV reporting.
          Images stay strictly on this computer. Best for forward-facing dashcam views.
        </p>
      </button>

      {/* MODE B: Opt-In Experimental Cloud Pipeline */}
      <button
        type="button"
        role="radio"
        aria-checked={mode === "experimental_cloud"}
        disabled={disabled}
        onClick={() => onChange("experimental_cloud")}
        className={cn(
          "flex min-w-0 flex-col gap-2.5 rounded-xl border p-4 text-left transition-colors cursor-pointer disabled:cursor-not-allowed disabled:opacity-60",
          mode === "experimental_cloud"
            ? "border-warning bg-warning/8 ring-1 ring-warning/35"
            : "border-border bg-card hover:border-warning/40 hover:bg-secondary/35",
        )}
      >
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span
              className={cn(
                "flex size-9 shrink-0 items-center justify-center rounded-lg",
                mode === "experimental_cloud"
                  ? "bg-warning/20 text-warning"
                  : "bg-secondary text-muted-foreground",
              )}
            >
              <HugeiconsIcon icon={CloudIcon} size={18} />
            </span>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-foreground">
                Experimental Close-Up Pothole Scan
              </p>
              <p className="text-xs text-muted-foreground">Cloud Road Damage DET · YOLOv8n</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <Badge variant="warning">
              <HugeiconsIcon icon={TestTube01Icon} size={12} />
              Experimental
            </Badge>
            <Badge variant={cloudStatus?.configured ? "info" : "muted"}>
              <HugeiconsIcon icon={Wifi01Icon} size={12} />
              {cloudStatus === null
                ? "Cloud API"
                : cloudStatus.configured
                  ? "API Key Set"
                  : "Key Missing"}
            </Badge>
          </div>
        </div>

        <p className="text-xs leading-relaxed text-muted-foreground">
          Opt-in external Roboflow scan for close-up pothole views. Requires internet, server-side
          API key, and upload consent. Predictions stay separate from local analytics and severity.
        </p>
      </button>
    </div>
  );
}
