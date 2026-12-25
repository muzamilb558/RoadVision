import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  CheckmarkCircle02Icon,
  CloudIcon,
  LaptopIcon,
  Wifi01Icon,
  WifiOff01Icon,
} from "@hugeicons/core-free-icons";
import { SPRING_CRISP } from "@/components/motion/MotionPrimitives";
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
  cloudStatus,
}: ModeSelectorProps) {
  const isStandard = mode === "standard";
  const isCloud = mode === "experimental_cloud";
  const prefersReduced = useReducedMotion();

  return (
    <div
      role="radiogroup"
      aria-label="Inspection mode"
      className="grid gap-3 md:grid-cols-2"
    >
      {/* MODE A: Default Local Inspection */}
      <button
        type="button"
        role="radio"
        aria-checked={isStandard}
        disabled={disabled}
        onClick={() => onChange("standard")}
        className={cn(
          "relative flex min-w-0 flex-col gap-1.5 rounded-xl p-3.5 text-left transition-colors cursor-pointer disabled:cursor-not-allowed disabled:opacity-60",
          isStandard
            ? "border-2 border-primary bg-primary/14 ring-1 ring-inset ring-eucalyptus/30"
            : "border border-border bg-card hover:border-primary/70 hover:bg-secondary/35",
        )}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2.5">
            <span
              className={cn(
                "flex size-8 shrink-0 items-center justify-center rounded-lg",
                isStandard
                  ? "bg-primary/28 text-primary-text"
                  : "bg-secondary text-muted-foreground",
              )}
            >
              <HugeiconsIcon icon={LaptopIcon} size={17} />
            </span>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-foreground">
                Standard inspection
              </p>
              <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                <Badge variant="default">Default</Badge>
                <Badge variant={localModelAvailable ? "success" : "muted"}>
                  <HugeiconsIcon icon={WifiOff01Icon} size={11} />
                  Runs locally
                </Badge>
              </div>
            </div>
          </div>

          <span aria-hidden="true" className="flex size-6 shrink-0 items-center justify-center">
            <AnimatePresence initial={false}>
              {isStandard ? (
                <motion.span
                  key="std-check"
                  initial={prefersReduced ? false : { scale: 0.4, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  exit={prefersReduced ? { opacity: 0 } : { scale: 0.4, opacity: 0 }}
                  transition={prefersReduced ? { duration: 0 } : SPRING_CRISP}
                  className="flex items-center justify-center text-primary-text"
                >
                  <HugeiconsIcon icon={CheckmarkCircle02Icon} size={20} />
                </motion.span>
              ) : null}
            </AnimatePresence>
          </span>
        </div>

        <p className="text-xs leading-relaxed text-muted-foreground">
          Best for street and dashcam photos. Photos stay on this computer and include severity scores.
        </p>
      </button>

      {/* MODE B: Optional Cloud Close-Up Scan */}
      <button
        type="button"
        role="radio"
        aria-checked={isCloud}
        disabled={disabled}
        onClick={() => onChange("experimental_cloud")}
        className={cn(
          "relative flex min-w-0 flex-col gap-1.5 rounded-xl p-3.5 text-left transition-colors cursor-pointer disabled:cursor-not-allowed disabled:opacity-60",
          isCloud
            ? "border-2 border-sage bg-sage/12 ring-1 ring-inset ring-sage/35"
            : "border border-border bg-card hover:border-sage/70 hover:bg-secondary/35",
        )}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2.5">
            <span
              className={cn(
                "flex size-8 shrink-0 items-center justify-center rounded-lg",
                isCloud
                  ? "bg-sage/24 text-sage-text"
                  : "bg-secondary text-muted-foreground",
              )}
            >
              <HugeiconsIcon icon={CloudIcon} size={17} />
            </span>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-foreground">
                Close-up pothole scan
              </p>
              <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                <Badge variant="warning">Experimental</Badge>
                <Badge variant={cloudStatus?.configured ? "sage" : "muted"}>
                  <HugeiconsIcon icon={Wifi01Icon} size={11} />
                  {cloudStatus === null
                    ? "Cloud"
                    : cloudStatus.configured
                      ? "Ready"
                      : "Unavailable"}
                </Badge>
              </div>
            </div>
          </div>

          <span aria-hidden="true" className="flex size-6 shrink-0 items-center justify-center">
            <AnimatePresence initial={false}>
              {isCloud ? (
                <motion.span
                  key="cloud-check"
                  initial={prefersReduced ? false : { scale: 0.4, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  exit={prefersReduced ? { opacity: 0 } : { scale: 0.4, opacity: 0 }}
                  transition={prefersReduced ? { duration: 0 } : SPRING_CRISP}
                  className="flex items-center justify-center text-sage-text"
                >
                  <HugeiconsIcon icon={CheckmarkCircle02Icon} size={20} />
                </motion.span>
              ) : null}
            </AnimatePresence>
          </span>
        </div>

        <p className="text-xs leading-relaxed text-muted-foreground">
          Optional external scan for close-up potholes. Requires consent; results stay not assessed.
        </p>
      </button>
    </div>
  );
}
