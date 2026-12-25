import { motion, useReducedMotion } from "framer-motion";
import { Link } from "react-router-dom";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  AiScanIcon,
  Alert02Icon,
  ArrowRight01Icon,
  Cancel01Icon,
  CheckmarkCircle02Icon,
  Loading03Icon,
} from "@hugeicons/core-free-icons";
import {
  AnimatedNumber,
  EASE_OUT,
  StaggerGrid,
  StaggerItem,
} from "@/components/motion/MotionPrimitives";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type { OverallPriority, PredictionResponse } from "@/types/api";
import { cn } from "@/lib/utils";
import {
  formatBytes,
  formatShortFilename,
  getPriorityBadgeVariant,
} from "@/utils/formatting";

export type BatchItemStatus = "queued" | "scanning" | "done" | "failed";

export interface BatchQueueItem {
  key: string;
  file: File;
  previewUrl: string;
  status: BatchItemStatus;
  prediction?: PredictionResponse;
  error?: string;
}

interface BatchUploadPanelProps {
  items: BatchQueueItem[];
  isRunning: boolean;
  isComplete: boolean;
  activeModelLabel: string;
  onRemoveItem: (key: string) => void;
  onClearAll: () => void;
  onRunBatch: () => void;
}

export function BatchUploadPanel({
  items,
  isRunning,
  isComplete,
  activeModelLabel,
  onRemoveItem,
  onClearAll,
  onRunBatch,
}: BatchUploadPanelProps) {
  const prefersReduced = useReducedMotion();

  const totalBytes = items.reduce((sum, item) => sum + item.file.size, 0);
  const finishedCount = items.filter((i) => i.status === "done" || i.status === "failed").length;
  const scanningIdx = items.findIndex((i) => i.status === "scanning");
  const progressPct = items.length > 0 ? Math.round((finishedCount / items.length) * 100) : 0;

  const doneItems = items.filter((i) => i.status === "done" && i.prediction);
  const highCount = doneItems.filter((i) => i.prediction?.overall_priority === "High").length;
  const medCount = doneItems.filter((i) => i.prediction?.overall_priority === "Medium").length;
  const lowCount = doneItems.filter((i) => i.prediction?.overall_priority === "Low").length;
  const failedCount = items.filter((i) => i.status === "failed").length;

  return (
    <div className="flex flex-col gap-3 rounded-xl border border-border bg-background/50 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-foreground">
            Batch Street Survey Queue ({items.length} photos · {formatBytes(totalBytes)})
          </p>
          <p className="text-xs text-muted-foreground">
            Sequential offline GPU execution via{" "}
            <strong className="text-foreground">{activeModelLabel}</strong> (preserves VRAM).
          </p>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {!isRunning ? (
            <Button type="button" variant="outline" size="sm" onClick={onClearAll}>
              Clear queue
            </Button>
          ) : null}
          <Button
            type="button"
            variant="default"
            size="sm"
            disabled={isRunning || items.length === 0 || isComplete}
            onClick={onRunBatch}
          >
            {isRunning ? (
              <>
                <HugeiconsIcon icon={Loading03Icon} size={15} className="animate-spin" />
                Analyzing {Math.min(items.length, (scanningIdx >= 0 ? scanningIdx : finishedCount) + 1)}{" "}
                of {items.length}…
              </>
            ) : (
              <>
                <HugeiconsIcon icon={AiScanIcon} size={15} />
                Run Batch Survey ({items.length} photos)
              </>
            )}
          </Button>
        </div>
      </div>

      {/* Progress bar */}
      {isRunning || finishedCount > 0 ? (
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between text-[11px] text-muted-foreground">
            <span>
              {isRunning
                ? `Analyzing ${Math.min(items.length, (scanningIdx >= 0 ? scanningIdx : finishedCount) + 1)} of ${items.length}…`
                : `Completed ${finishedCount} of ${items.length} photo${items.length === 1 ? "" : "s"}`}
            </span>
            <span className="font-mono font-medium text-foreground tabular-nums">{progressPct}%</span>
          </div>
          <div
            role="progressbar"
            aria-label="Batch street survey progress"
            aria-valuenow={progressPct}
            aria-valuemin={0}
            aria-valuemax={100}
            className="h-2.5 w-full overflow-hidden rounded-full bg-secondary"
          >
            <motion.div
              className="h-full rounded-full bg-primary"
              initial={prefersReduced ? false : { width: "0%" }}
              animate={{ width: `${progressPct}%` }}
              transition={{ duration: prefersReduced ? 0 : 0.32, ease: EASE_OUT }}
            />
          </div>
        </div>
      ) : null}

      {/* Compact removable queue list (pre-run or active) */}
      {!isComplete ? (
        <ul className="flex max-h-48 flex-col divide-y divide-border/70 overflow-y-auto rounded-lg border border-border bg-card">
          {items.map((item) => (
            <li key={item.key} className="flex items-center justify-between gap-2.5 px-3 py-2 text-xs">
              <div className="flex min-w-0 items-center gap-2.5">
                <img
                  src={item.previewUrl}
                  alt={item.file.name}
                  className="h-8 w-11 shrink-0 rounded border border-border object-cover"
                />
                <div className="min-w-0">
                  <p className="truncate font-medium text-foreground" title={item.file.name}>
                    {item.file.name}
                  </p>
                  <p className="font-mono text-[10px] text-muted-foreground">
                    {formatBytes(item.file.size)}
                    {item.error ? ` · ${item.error}` : ""}
                  </p>
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                {item.status === "queued" ? (
                  <Badge variant="muted">Queued</Badge>
                ) : item.status === "scanning" ? (
                  <Badge variant="default">
                    <HugeiconsIcon icon={Loading03Icon} size={11} className="animate-spin" />
                    Scanning
                  </Badge>
                ) : item.status === "done" ? (
                  <Badge
                    variant={getPriorityBadgeVariant(
                      (item.prediction?.overall_priority ?? "None") as OverallPriority,
                    )}
                  >
                    <HugeiconsIcon icon={CheckmarkCircle02Icon} size={11} />
                    Done · {item.prediction?.priority_score ?? 0}
                  </Badge>
                ) : (
                  <Badge variant="danger">
                    <HugeiconsIcon icon={Alert02Icon} size={11} />
                    Failed
                  </Badge>
                )}
                {!isRunning && item.status === "queued" ? (
                  <button
                    type="button"
                    aria-label={`Remove ${item.file.name}`}
                    onClick={() => onRemoveItem(item.key)}
                    className="flex size-6 items-center justify-center rounded-md text-muted-foreground hover:bg-secondary hover:text-foreground cursor-pointer"
                  >
                    <HugeiconsIcon icon={Cancel01Icon} size={13} />
                  </button>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      ) : null}

      {/* Final Batch Triage Summary Bar */}
      {isComplete ? (
        <Card className="border-primary/40 bg-primary/8">
          <CardHeader className="flex-col gap-2 pb-2 pt-3.5 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle className="text-sm">Batch Triage Summary</CardTitle>
              <CardDescription className="text-xs">
                All completed inspections were persisted to history and scored with severity v2.
              </CardDescription>
            </div>
            <Button asChild size="sm" className="shrink-0">
              <Link to="/severity">
                Open Ranked Priority Queue
                <HugeiconsIcon icon={ArrowRight01Icon} size={14} />
              </Link>
            </Button>
          </CardHeader>
          <CardContent className="pb-3.5">
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              <div className="rounded-lg border border-border bg-card px-3 py-2">
                <p className="text-[11px] text-muted-foreground">Total Scanned</p>
                <p className="text-xl font-semibold text-foreground tabular-nums">
                  <AnimatedNumber value={doneItems.length} />
                  {failedCount > 0 ? (
                    <span className="ml-1.5 text-xs font-normal text-destructive-text">
                      ({failedCount} failed)
                    </span>
                  ) : null}
                </p>
              </div>
              <div className="rounded-lg border border-destructive/30 bg-card px-3 py-2">
                <p className="text-[11px] text-destructive-text">High</p>
                <p className="text-xl font-semibold text-foreground tabular-nums">
                  <AnimatedNumber value={highCount} />
                </p>
              </div>
              <div className="rounded-lg border border-warning/30 bg-card px-3 py-2">
                <p className="text-[11px] text-warning-text">Medium</p>
                <p className="text-xl font-semibold text-foreground tabular-nums">
                  <AnimatedNumber value={medCount} />
                </p>
              </div>
              <div className="rounded-lg border border-info/30 bg-card px-3 py-2">
                <p className="text-[11px] text-info-text">Low</p>
                <p className="text-xl font-semibold text-foreground tabular-nums">
                  <AnimatedNumber value={lowCount} />
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
      ) : null}

      {/* Live thumbnail triage cards popping in as each scan completes */}
      {doneItems.length > 0 || failedCount > 0 ? (
        <StaggerGrid className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3" staggerMs={35}>
          {items
            .filter((i) => i.status === "done" || i.status === "failed")
            .map((item) => {
              const pred = item.prediction;
              return (
                <StaggerItem key={`card-${item.key}`}>
                  <div
                    className={cn(
                      "flex items-center gap-3 rounded-lg border bg-card p-2.5",
                      item.status === "failed" ? "border-destructive/40" : "border-border",
                    )}
                  >
                    <img
                      src={item.previewUrl}
                      alt={`Thumbnail for ${item.file.name}`}
                      className="h-14 w-20 shrink-0 rounded-md border border-border object-cover"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-semibold text-foreground" title={item.file.name}>
                        {formatShortFilename(item.file.name, 20)}
                      </p>
                      {item.status === "failed" || !pred ? (
                        <p className="mt-1 text-[11px] text-destructive-text">
                          {item.error ?? "Scan failed"}
                        </p>
                      ) : (
                        <>
                          <div className="mt-1 flex flex-wrap items-center gap-1.5">
                            <Badge variant={getPriorityBadgeVariant(pred.overall_priority)}>
                              {pred.overall_priority} ({pred.priority_score})
                            </Badge>
                          </div>
                          <div className="mt-1 flex items-center justify-between gap-2 text-[11px] text-muted-foreground">
                            <span className="font-mono tabular-nums">
                              {pred.total_detections} box{pred.total_detections === 1 ? "" : "es"} ·{" "}
                              {pred.inference_time_ms !== null && pred.inference_time_ms !== undefined
                                ? `${pred.inference_time_ms.toFixed(0)} ms`
                                : "—"}
                            </span>
                            {pred.inspection_id ? (
                              <Link
                                to={`/inspections/${pred.inspection_id}`}
                                className="font-medium text-primary-text hover:underline"
                              >
                                Open
                              </Link>
                            ) : null}
                          </div>
                        </>
                      )}
                    </div>
                  </div>
                </StaggerItem>
              );
            })}
        </StaggerGrid>
      ) : null}
    </div>
  );
}
