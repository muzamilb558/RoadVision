import { useEffect, useRef, type ReactNode } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { EASE_OUT } from "@/components/motion/MotionPrimitives";
import { cn } from "@/lib/utils";

const FOCUSABLE_SELECTOR = [
  "a[href]",
  "button:not([disabled])",
  "input:not([disabled])",
  "select:not([disabled])",
  "textarea:not([disabled])",
  '[tabindex]:not([tabindex="-1"])',
].join(",");

interface ModalDialogProps {
  open: boolean;
  onClose: () => void;
  ariaLabel?: string;
  ariaLabelledBy?: string;
  backdropClassName?: string;
  className?: string;
  closeDisabled?: boolean;
  variant?: "center" | "drawer-left";
  children: ReactNode;
}

/**
 * Accessible modal / drawer wrapper:
 * - Requires ariaLabel or ariaLabelledBy
 * - Traps Tab / Shift+Tab focus inside dialog
 * - Closes on Escape (unless closeDisabled)
 * - Moves focus into the dialog on open and restores prior focus on close
 * - Prevents background body scrolling while open
 */
export function ModalDialog({
  open,
  onClose,
  ariaLabel,
  ariaLabelledBy,
  backdropClassName,
  className,
  closeDisabled = false,
  variant = "center",
  children,
}: ModalDialogProps) {
  const prefersReduced = useReducedMotion();
  const containerRef = useRef<HTMLDivElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const onCloseRef = useRef(onClose);
  const closeDisabledRef = useRef(closeDisabled);

  useEffect(() => {
    onCloseRef.current = onClose;
    closeDisabledRef.current = closeDisabled;
  });

  useEffect(() => {
    if (!open) return;

    previousFocusRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    // Move focus to the first focusable control inside the dialog (or container itself).
    const focusTimer = window.setTimeout(() => {
      const root = containerRef.current;
      if (!root) return;
      const first = root.querySelector<HTMLElement>(FOCUSABLE_SELECTOR);
      if (first) {
        first.focus();
      } else {
        root.focus();
      }
    }, 0);

    const handleKeyDown = (event: KeyboardEvent) => {
      const root = containerRef.current;
      if (!root) return;

      if (event.key === "Escape") {
        if (!closeDisabledRef.current) {
          event.preventDefault();
          event.stopPropagation();
          onCloseRef.current();
        }
        return;
      }

      if (event.key === "Tab") {
        const focusables = Array.from(
          root.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR),
        ).filter((el) => el.offsetParent !== null || el === document.activeElement);

        if (focusables.length === 0) {
          event.preventDefault();
          root.focus();
          return;
        }

        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        const active = document.activeElement as HTMLElement | null;

        if (event.shiftKey) {
          if (!active || active === first || !root.contains(active)) {
            event.preventDefault();
            last.focus();
          }
        } else if (!active || active === last || !root.contains(active)) {
          event.preventDefault();
          first.focus();
        }
      }
    };

    document.addEventListener("keydown", handleKeyDown, true);

    return () => {
      window.clearTimeout(focusTimer);
      document.removeEventListener("keydown", handleKeyDown, true);
      document.body.style.overflow = prevOverflow;
      const prev = previousFocusRef.current;
      if (prev && prev.isConnected) {
        prev.focus();
      }
    };
  }, [open]);

  const panelInitial = prefersReduced
    ? { opacity: 0 }
    : variant === "drawer-left"
      ? { x: "-100%", opacity: 0.9 }
      : { opacity: 0, scale: 0.96, y: 8 };

  const panelAnimate = prefersReduced
    ? { opacity: 1 }
    : variant === "drawer-left"
      ? { x: 0, opacity: 1 }
      : { opacity: 1, scale: 1, y: 0 };

  const panelExit = prefersReduced
    ? { opacity: 0 }
    : variant === "drawer-left"
      ? { x: "-100%", opacity: 0.9 }
      : { opacity: 0, scale: 0.96, y: 4 };

  return (
    <AnimatePresence>
      {open ? (
        <motion.div
          key="rv-modal-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0, pointerEvents: "none" as const }}
          transition={{ duration: prefersReduced ? 0 : 0.16, ease: EASE_OUT }}
          className={cn(
            "fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs",
            backdropClassName,
          )}
          role="dialog"
          aria-modal="true"
          aria-label={ariaLabel}
          aria-labelledby={ariaLabelledBy}
          onClick={() => {
            if (!closeDisabled) onClose();
          }}
        >
          <motion.div
            ref={containerRef}
            tabIndex={-1}
            initial={panelInitial}
            animate={panelAnimate}
            exit={panelExit}
            transition={{
              duration: prefersReduced ? 0 : variant === "drawer-left" ? 0.22 : 0.18,
              ease: EASE_OUT,
            }}
            className={cn("outline-none focus-visible:outline-none", className)}
            onClick={(e) => e.stopPropagation()}
          >
            {children}
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
