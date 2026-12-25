import { useEffect, useRef, useState, type ReactNode } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { cn } from "@/lib/utils";

export const EASE_OUT = [0.22, 1, 0.36, 1] as const;

export const SPRING_CRISP = {
  type: "spring" as const,
  stiffness: 420,
  damping: 32,
  mass: 0.7,
};

export const SPRING_SOFT = {
  type: "spring" as const,
  stiffness: 300,
  damping: 28,
  mass: 0.8,
};

interface PageTransitionProps {
  routeKey: string;
  children: ReactNode;
  className?: string;
}

/**
 * Route-level fade + subtle 8px vertical slide.
 * Uses mount-only animation (no exit hold) so routes never get stuck invisible
 * or duplicate H1 landmarks during rapid navigation.
 */
export function PageTransition({ routeKey, children, className }: PageTransitionProps) {
  const prefersReduced = useReducedMotion();

  return (
    <motion.div
      key={routeKey}
      initial={prefersReduced ? false : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: prefersReduced ? 0 : 0.22, ease: EASE_OUT }}
      className={cn("min-w-0", className)}
    >
      {children}
    </motion.div>
  );
}

interface StaggerGridProps {
  children: ReactNode;
  className?: string;
  staggerMs?: number;
}

export function StaggerGrid({ children, className, staggerMs = 45 }: StaggerGridProps) {
  const prefersReduced = useReducedMotion();

  return (
    <motion.div
      initial={prefersReduced ? false : "hidden"}
      animate="show"
      variants={{
        hidden: {},
        show: {
          transition: {
            staggerChildren: prefersReduced ? 0 : staggerMs / 1000,
          },
        },
      }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

export function StaggerItem({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  const prefersReduced = useReducedMotion();

  return (
    <motion.div
      variants={{
        hidden: { opacity: 0, y: 10 },
        show: {
          opacity: 1,
          y: 0,
          transition: {
            duration: prefersReduced ? 0 : 0.26,
            ease: EASE_OUT,
          },
        },
      }}
      className={cn("min-w-0", className)}
    >
      {children}
    </motion.div>
  );
}

interface AnimatedNumberProps {
  value: number;
  durationMs?: number;
  decimals?: number;
  className?: string;
}

/**
 * Smooth cubic ease-out count interpolation.
 * Snaps immediately to target when `prefers-reduced-motion: reduce` is active.
 */
export function AnimatedNumber({
  value,
  durationMs = 550,
  decimals = 0,
  className,
}: AnimatedNumberProps) {
  const prefersReduced = useReducedMotion();
  const [displayValue, setDisplayValue] = useState<number>(() => (prefersReduced ? value : 0));
  const prevValueRef = useRef<number>(prefersReduced ? value : 0);

  useEffect(() => {
    if (prefersReduced || durationMs <= 0) {
      prevValueRef.current = value;
      return;
    }

    const from = prevValueRef.current;
    const to = value;
    if (from === to) {
      return;
    }

    let rafId = 0;
    const startTime = performance.now();

    const step = (now: number) => {
      const elapsed = now - startTime;
      const t = Math.min(1, elapsed / durationMs);
      const eased = 1 - Math.pow(1 - t, 3);
      const next = from + (to - from) * eased;
      setDisplayValue(next);
      if (t < 1) {
        rafId = window.requestAnimationFrame(step);
      } else {
        prevValueRef.current = to;
        setDisplayValue(to);
      }
    };

    rafId = window.requestAnimationFrame(step);
    return () => {
      window.cancelAnimationFrame(rafId);
      prevValueRef.current = to;
    };
  }, [value, durationMs, prefersReduced]);

  const effectiveValue = prefersReduced || durationMs <= 0 ? value : displayValue;
  const formatted =
    decimals > 0 ? effectiveValue.toFixed(decimals) : Math.round(effectiveValue).toLocaleString();

  return <span className={cn("tabular-nums", className)}>{formatted}</span>;
}

export function ShimmerSkeleton({ className }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={cn("rv-shimmer rounded-md bg-secondary/80", className)}
    />
  );
}
