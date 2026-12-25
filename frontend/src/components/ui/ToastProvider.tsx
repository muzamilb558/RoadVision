import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  Alert02Icon,
  Cancel01Icon,
  CheckmarkCircle02Icon,
  InformationCircleIcon,
} from "@hugeicons/core-free-icons";
import { SPRING_CRISP } from "@/components/motion/MotionPrimitives";
import { cn } from "@/lib/utils";

export type ToastVariant = "success" | "error" | "warning" | "info";

export interface ToastOptions {
  title: string;
  description?: string;
  variant?: ToastVariant;
  durationMs?: number;
}

interface ToastItem extends Required<Pick<ToastOptions, "title" | "variant" | "durationMs">> {
  id: string;
  description?: string;
}

interface ToastContextValue {
  toast: (options: ToastOptions) => void;
  dismiss: (id: string) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

const VARIANT_STYLES: Record<
  ToastVariant,
  { border: string; iconColor: string; bar: string; icon: typeof CheckmarkCircle02Icon }
> = {
  success: {
    border: "border-success/40",
    iconColor: "text-success-text",
    bar: "bg-success",
    icon: CheckmarkCircle02Icon,
  },
  error: {
    border: "border-destructive/45",
    iconColor: "text-destructive-text",
    bar: "bg-destructive",
    icon: Alert02Icon,
  },
  warning: {
    border: "border-warning/45",
    iconColor: "text-warning-text",
    bar: "bg-warning",
    icon: Alert02Icon,
  },
  info: {
    border: "border-primary/45",
    iconColor: "text-primary-text",
    bar: "bg-primary",
    icon: InformationCircleIcon,
  },
};

function ToastCard({ item, onDismiss }: { item: ToastItem; onDismiss: (id: string) => void }) {
  const prefersReduced = useReducedMotion();
  const style = VARIANT_STYLES[item.variant];

  useEffect(() => {
    const timer = window.setTimeout(() => onDismiss(item.id), item.durationMs);
    return () => window.clearTimeout(timer);
  }, [item.id, item.durationMs, onDismiss]);

  return (
    <motion.div
      layout
      role={item.variant === "error" ? "alert" : "status"}
      aria-live={item.variant === "error" ? "assertive" : "polite"}
      initial={prefersReduced ? { opacity: 0 } : { opacity: 0, y: 16, scale: 0.96 }}
      animate={prefersReduced ? { opacity: 1 } : { opacity: 1, y: 0, scale: 1 }}
      exit={prefersReduced ? { opacity: 0 } : { opacity: 0, y: 8, scale: 0.96 }}
      transition={prefersReduced ? { duration: 0.12 } : SPRING_CRISP}
      className={cn(
        "pointer-events-auto relative w-full overflow-hidden rounded-xl border bg-popover/95 px-3.5 py-3 shadow-xl backdrop-blur-md",
        style.border,
      )}
    >
      <div className="flex items-start gap-2.5">
        <HugeiconsIcon icon={style.icon} size={18} className={cn("mt-0.5 shrink-0", style.iconColor)} />
        <div className="min-w-0 flex-1 pr-1">
          <p className="text-xs font-semibold leading-snug text-popover-foreground">{item.title}</p>
          {item.description ? (
            <p className="mt-0.5 text-[11px] leading-relaxed text-muted-foreground">
              {item.description}
            </p>
          ) : null}
        </div>
        <button
          type="button"
          onClick={() => onDismiss(item.id)}
          aria-label="Dismiss notification"
          className="flex size-6 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground cursor-pointer"
        >
          <HugeiconsIcon icon={Cancel01Icon} size={13} />
        </button>
      </div>
      {!prefersReduced ? (
        <motion.div
          aria-hidden="true"
          initial={{ scaleX: 1 }}
          animate={{ scaleX: 0 }}
          transition={{ duration: item.durationMs / 1000, ease: "linear" }}
          className={cn("absolute bottom-0 left-0 h-0.5 w-full origin-left opacity-80", style.bar)}
        />
      ) : null}
    </motion.div>
  );
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const seqRef = useRef(0);

  const dismiss = useCallback((id: string) => {
    setItems((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const toast = useCallback((options: ToastOptions) => {
    seqRef.current += 1;
    const id = `rv-toast-${seqRef.current}`;
    const entry: ToastItem = {
      id,
      title: options.title,
      description: options.description,
      variant: options.variant ?? "info",
      durationMs: options.durationMs ?? (options.variant === "error" ? 6000 : 4200),
    };
    setItems((prev) => [...prev.slice(-3), entry]);
  }, []);

  return (
    <ToastContext.Provider value={{ toast, dismiss }}>
      {children}
      <div
        aria-label="Notifications"
        className="pointer-events-none fixed top-14 left-1/2 z-[70] flex w-[calc(100vw-2rem)] max-w-sm -translate-x-1/2 flex-col gap-2 sm:top-auto sm:right-5 sm:bottom-5 sm:left-auto sm:translate-x-0"
      >
        <AnimatePresence mode="popLayout">
          {items.map((item) => (
            <ToastCard key={item.id} item={item} onDismiss={dismiss} />
          ))}
        </AnimatePresence>
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error("useToast must be used within a ToastProvider.");
  }
  return ctx;
}
