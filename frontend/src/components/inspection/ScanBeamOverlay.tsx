import { useEffect, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { HugeiconsIcon } from "@hugeicons/react";
import { AiScanIcon, CloudIcon, Loading03Icon } from "@hugeicons/core-free-icons";
import { EASE_OUT } from "@/components/motion/MotionPrimitives";
import { cn } from "@/lib/utils";

interface ScanBeamOverlayProps {
  active: boolean;
  isCloudMode?: boolean;
}

const LOCAL_STEPS = [
  "Validating image...",
  "YOLOv12s GPU inference...",
  "Scoring & saving record...",
];

const CLOUD_STEPS = [
  "Validating image...",
  "Opt-in cloud scanning...",
  "Saving cloud record...",
];

/**
 * Live AI road-scanning overlay placed over the selected image preview while
 * inference runs. Switches cleanly to a static ring + badge under
 * `prefers-reduced-motion: reduce`.
 */
export function ScanBeamOverlay({ active, isCloudMode = false }: ScanBeamOverlayProps) {
  const prefersReduced = useReducedMotion();
  const [stepIdx, setStepIdx] = useState(0);
  const steps = isCloudMode ? CLOUD_STEPS : LOCAL_STEPS;

  useEffect(() => {
    if (!active) {
      setStepIdx(0);
      return;
    }
    setStepIdx(0);
    const t1 = window.setTimeout(() => setStepIdx(1), 650);
    const t2 = window.setTimeout(() => setStepIdx(2), 1850);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, [active, isCloudMode]);

  if (!active) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      data-testid="scan-beam-overlay"
      className={cn(
        "pointer-events-none absolute inset-0 overflow-hidden rounded-lg",
        prefersReduced ? "ring-2 ring-inset ring-primary/80" : "bg-background/25",
      )}
    >
      {/* Subtle grid wash */}
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-[radial-gradient(circle_at_center,transparent_40%,rgba(13,23,18,0.38)_100%)]"
      />

      {/* Animated corner HUD targeting brackets */}
      <motion.svg
        aria-hidden="true"
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        className="absolute inset-1.5 h-[calc(100%-12px)] w-[calc(100%-12px)] text-primary-text"
        initial={false}
        animate={
          prefersReduced
            ? { opacity: 0.9, scale: 1 }
            : { opacity: [0.65, 1, 0.65], scale: [1, 0.96, 1] }
        }
        transition={
          prefersReduced
            ? { duration: 0 }
            : { duration: 1.6, repeat: Infinity, ease: "easeInOut" }
        }
      >
        <path d="M 1 16 L 1 1 L 16 1" fill="none" stroke="currentColor" strokeWidth="2.4" vectorEffect="non-scaling-stroke" />
        <path d="M 84 1 L 99 1 L 99 16" fill="none" stroke="currentColor" strokeWidth="2.4" vectorEffect="non-scaling-stroke" />
        <path d="M 1 84 L 1 99 L 16 99" fill="none" stroke="currentColor" strokeWidth="2.4" vectorEffect="non-scaling-stroke" />
        <path d="M 84 99 L 99 99 L 99 84" fill="none" stroke="currentColor" strokeWidth="2.4" vectorEffect="non-scaling-stroke" />
      </motion.svg>

      {/* Sweeping Caledon Green laser scan beam */}
      {!prefersReduced ? (
        <motion.div
          aria-hidden="true"
          className="absolute inset-x-0 top-0 h-16"
          initial={{ y: "-100%" }}
          animate={{ y: "260%" }}
          transition={{ duration: 1.75, repeat: Infinity, ease: "linear" }}
        >
          <div className="h-full w-full bg-gradient-to-b from-transparent via-primary/25 to-primary-text/50" />
          <div
            className="h-[2.5px] w-full bg-primary-text"
            style={{ boxShadow: "0 0 12px 2px var(--primary-text), 0 0 24px 4px var(--primary)" }}
          />
        </motion.div>
      ) : null}

      {/* Frosted bottom progress pill */}
      <div className="absolute inset-x-2 bottom-2 flex justify-center">
        <motion.div
          key={steps[stepIdx]}
          initial={prefersReduced ? false : { opacity: 0, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2, ease: EASE_OUT }}
          className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-border/90 bg-card/90 px-2.5 py-1 text-[10px] font-medium text-foreground shadow-md backdrop-blur-md"
        >
          <HugeiconsIcon
            icon={prefersReduced ? (isCloudMode ? CloudIcon : AiScanIcon) : Loading03Icon}
            size={12}
            className={cn("shrink-0 text-primary-text", !prefersReduced && "animate-spin")}
          />
          <span className="truncate">{steps[stepIdx]}</span>
        </motion.div>
      </div>
    </div>
  );
}
