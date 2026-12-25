import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { HugeiconsIcon, type IconSvgElement } from "@hugeicons/react";
import {
  CheckmarkCircle02Icon,
  CloudIcon,
  GitCompareIcon,
  LaptopIcon,
  WifiOff01Icon,
  ZoomInAreaIcon,
} from "@hugeicons/core-free-icons";
import { SPRING_CRISP } from "@/components/motion/MotionPrimitives";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import type { CloudStatusResponse, InspectionUiMode } from "@/types/api";

interface ModeSelectorProps {
  mode: InspectionUiMode;
  onChange: (nextMode: InspectionUiMode) => void;
  disabled?: boolean;
  v1Ready?: boolean;
  v2Ready?: boolean;
  cloudStatus: CloudStatusResponse | null;
}

interface LocalCardDef {
  id: "v1_dashcam" | "v2_closeup" | "compare";
  title: string;
  badgeText: string;
  badgeVariant: "default" | "success" | "secondary";
  ready: boolean;
  summary: string;
  icon: IconSvgElement;
}

export function ModeSelector({
  mode,
  onChange,
  disabled = false,
  v1Ready = false,
  v2Ready = false,
  cloudStatus,
}: ModeSelectorProps) {
  const prefersReduced = useReducedMotion();
  const isCloud = mode === "experimental_cloud";

  const localCards: LocalCardDef[] = [
    {
      id: "v1_dashcam",
      title: "Standard Dashcam",
      badgeText: "Default",
      badgeVariant: "default",
      ready: v1Ready,
      summary: "YOLOv12s · 5 classes · Forward-facing roads",
      icon: LaptopIcon,
    },
    {
      id: "v2_closeup",
      title: "Close-Up Pothole",
      badgeText: "Promoted",
      badgeVariant: "success",
      ready: v2Ready,
      summary: "YOLO11s v2 · 4 classes · 90.7% AP@50 specialist",
      icon: ZoomInAreaIcon,
    },
    {
      id: "compare",
      title: "Compare v1 vs v2",
      badgeText: "Offline A/B",
      badgeVariant: "secondary",
      ready: v1Ready && v2Ready,
      summary: "Run both local models side-by-side (stateless)",
      icon: GitCompareIcon,
    },
  ];

  return (
    <div className="flex flex-col gap-2">
      <div
        role="radiogroup"
        aria-label="Local offline inspection mode"
        className="grid gap-2.5 md:grid-cols-3"
      >
        {localCards.map((card) => {
          const active = mode === card.id;
          return (
            <button
              key={card.id}
              type="button"
              role="radio"
              aria-checked={active}
              disabled={disabled}
              onClick={() => onChange(card.id)}
              className={cn(
                "relative flex min-w-0 flex-col gap-1.5 rounded-xl px-3.5 py-2.5 text-left transition-colors cursor-pointer disabled:cursor-not-allowed disabled:opacity-60",
                active
                  ? "border-2 border-primary bg-primary/14 ring-1 ring-inset ring-eucalyptus/30"
                  : "border border-border bg-card hover:border-primary/70 hover:bg-secondary/35",
              )}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2">
                  <span
                    className={cn(
                      "flex size-7 shrink-0 items-center justify-center rounded-lg",
                      active
                        ? "bg-primary/28 text-primary-text"
                        : "bg-secondary text-muted-foreground",
                    )}
                  >
                    <HugeiconsIcon icon={card.icon} size={15} />
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold leading-tight text-foreground">
                      {card.title}
                    </p>
                    <div className="mt-0.5 flex flex-wrap items-center gap-1">
                      <Badge variant={card.badgeVariant} className="px-1.5 py-0 text-[10px]">
                        {card.badgeText}
                      </Badge>
                      <Badge
                        variant={card.ready ? "success" : "muted"}
                        className="px-1.5 py-0 text-[10px]"
                      >
                        <HugeiconsIcon icon={WifiOff01Icon} size={10} />
                        {card.ready ? "Offline" : "Local"}
                      </Badge>
                    </div>
                  </div>
                </div>

                <span aria-hidden="true" className="flex size-5 shrink-0 items-center justify-center">
                  <AnimatePresence initial={false}>
                    {active ? (
                      <motion.span
                        key={`${card.id}-check`}
                        initial={prefersReduced ? false : { scale: 0.4, opacity: 0 }}
                        animate={{ scale: 1, opacity: 1 }}
                        exit={prefersReduced ? { opacity: 0 } : { scale: 0.4, opacity: 0 }}
                        transition={prefersReduced ? { duration: 0 } : SPRING_CRISP}
                        className="flex items-center justify-center text-primary-text"
                      >
                        <HugeiconsIcon icon={CheckmarkCircle02Icon} size={18} />
                      </motion.span>
                    ) : null}
                  </AnimatePresence>
                </span>
              </div>

              <p className="truncate text-[11px] leading-snug text-muted-foreground" title={card.summary}>
                {card.summary}
              </p>
            </button>
          );
        })}
      </div>

      {/* Optional Experimental Cloud Scan switch bar */}
      <div
        className={cn(
          "flex flex-wrap items-center justify-between gap-2 rounded-lg border border-l-4 px-3.5 py-2 text-xs transition-colors",
          isCloud
            ? "border-warning/60 border-l-warning bg-warning/10 text-foreground"
            : "border-border border-l-warning bg-card/90 text-foreground",
        )}
      >
        <div className="flex min-w-0 items-center gap-2">
          <HugeiconsIcon icon={CloudIcon} size={15} className="shrink-0 text-warning-text" />
          <p className="min-w-0 truncate">
            <strong className="font-semibold text-foreground">
              Optional Experimental Cloud (Roboflow API)
            </strong>
            <span className="text-muted-foreground">
              {" "}
              · Extra classes: patching, rutting, edge cracking
            </span>
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <Badge variant={cloudStatus?.configured ? "sage" : "muted"} className="text-[10px]">
            {cloudStatus === null ? "Cloud" : cloudStatus.configured ? "Ready" : "Key not set"}
          </Badge>
          {isCloud ? (
            <>
              <button
                type="button"
                aria-pressed="true"
                disabled={disabled}
                onClick={() => onChange("experimental_cloud")}
                className="inline-flex h-7 items-center gap-1.5 rounded-md border border-warning bg-warning/18 px-2.5 text-[11px] font-semibold text-warning-text cursor-default disabled:opacity-50"
              >
                <HugeiconsIcon icon={CheckmarkCircle02Icon} size={13} />
                Cloud Scan Active
              </button>
              <button
                type="button"
                disabled={disabled}
                onClick={() => onChange("v1_dashcam")}
                className="inline-flex h-7 items-center rounded-md border border-border bg-card px-2.5 text-[11px] font-medium text-foreground transition-colors hover:bg-secondary cursor-pointer disabled:opacity-50"
              >
                Return to local
              </button>
            </>
          ) : (
            <button
              type="button"
              aria-pressed="false"
              disabled={disabled}
              onClick={() => onChange("experimental_cloud")}
              className="inline-flex h-7 items-center rounded-md border border-warning/75 bg-transparent px-2.5 text-[11px] font-semibold text-warning-text transition-colors hover:bg-warning/14 cursor-pointer disabled:opacity-50"
            >
              Switch to Cloud Scan
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
