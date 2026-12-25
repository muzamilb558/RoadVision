import { motion, useReducedMotion } from "framer-motion";
import { Link } from "react-router-dom";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  ArrowRight01Icon,
  CheckmarkCircle02Icon,
  File02Icon,
  Target02Icon,
} from "@hugeicons/core-free-icons";
import { AnimatedNumber, EASE_OUT } from "@/components/motion/MotionPrimitives";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type { PredictionResponse } from "@/types/api";
import {
  formatConfidence,
  getPriorityBadgeVariant,
  getSeverityBadgeVariant,
} from "@/utils/formatting";

interface DetectionSummaryCardProps {
  prediction: PredictionResponse;
}

export function DetectionSummaryCard({ prediction }: DetectionSummaryCardProps) {
  const prefersReduced = useReducedMotion();
  const counts = new Map<string, { name: string; count: number; maxConf: number; severity: string }>();

  for (const det of prediction.detections) {
    const existing = counts.get(det.class_code);
    if (existing) {
      existing.count += 1;
      existing.maxConf = Math.max(existing.maxConf, det.confidence);
    } else {
      counts.set(det.class_code, {
        name: det.class_name,
        count: 1,
        maxConf: det.confidence,
        severity: det.severity,
      });
    }
  }

  return (
    <motion.div
      initial={prefersReduced ? false : { opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: prefersReduced ? 0 : 0.28, ease: EASE_OUT }}
    >
    <Card>
      <CardHeader className="flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <CardTitle className="flex items-center gap-2">
            {prediction.total_detections > 0 ? (
              <HugeiconsIcon icon={Target02Icon} size={18} className="text-primary-text" />
            ) : (
              <HugeiconsIcon icon={CheckmarkCircle02Icon} size={18} className="text-success-text" />
            )}
            Detection Summary
          </CardTitle>
          <CardDescription>
            Persisted {prediction.model_name ?? "Local YOLO"} result for{" "}
            <span className="font-mono text-xs text-foreground">{prediction.image_name}</span>
            {prediction.inspection_id ? (
              <>
                {" "}
                · ID{" "}
                <span className="font-mono text-[11px] text-foreground">
                  {prediction.inspection_id.slice(0, 8)}…
                </span>
              </>
            ) : null}
          </CardDescription>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {prediction.inspection_id ? (
            <Button asChild size="sm">
              <Link to={`/inspections/${prediction.inspection_id}`}>
                <HugeiconsIcon icon={File02Icon} size={14} />
                Open Full Report
              </Link>
            </Button>
          ) : null}
          <Button asChild variant="outline" size="sm">
            <Link to="/detections">
              All Detections
              <HugeiconsIcon icon={ArrowRight01Icon} size={14} />
            </Link>
          </Button>
          <Button asChild variant="secondary" size="sm">
            <Link to="/severity">
              Severity Page
              <HugeiconsIcon icon={ArrowRight01Icon} size={14} />
            </Link>
          </Button>
        </div>
      </CardHeader>

      <CardContent className="flex flex-col gap-5">
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="rounded-lg border border-border bg-background/60 p-4">
            <p className="text-xs text-muted-foreground">Total Detections</p>
            <p className="mt-1 text-2xl font-semibold text-foreground tabular-nums">
              <AnimatedNumber value={prediction.total_detections} />
            </p>
          </div>
          <div className="rounded-lg border border-border bg-background/60 p-4">
            <p className="text-xs text-muted-foreground">Prototype Priority Score</p>
            <p className="mt-1 text-2xl font-semibold text-foreground tabular-nums">
              <AnimatedNumber value={prediction.priority_score} />
              <span className="ml-1 text-sm font-normal text-muted-foreground">/ 100</span>
            </p>
          </div>
          <div className="rounded-lg border border-border bg-background/60 p-4">
            <p className="text-xs text-muted-foreground">Overall Priority</p>
            <div className="mt-2">
              <Badge
                variant={getPriorityBadgeVariant(prediction.overall_priority)}
                className="px-2.5 py-1 text-xs font-semibold"
              >
                {prediction.overall_priority}
              </Badge>
            </div>
          </div>
        </div>

        {prediction.total_detections === 0 ? (
          <div className="rounded-lg border border-success/25 bg-success/8 p-4 text-sm text-foreground">
            <strong className="font-medium text-success-text">No road damage detected.</strong> At the
            selected confidence threshold, the model found zero cracks or potholes
            in this image. Overall priority is <code className="font-mono text-xs">None</code>.
          </div>
        ) : (
          <div className="flex flex-col gap-2">
            <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
              Detected Categories
            </p>
            <div className="grid gap-2.5 sm:grid-cols-2">
              {Array.from(counts.entries()).map(([code, info]) => (
                <div
                  key={code}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-background/50 px-3.5 py-2.5"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-semibold text-primary-text">{code}</span>
                      <span className="text-sm font-medium text-foreground">{info.name}</span>
                    </div>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {info.count} {info.count === 1 ? "detection" : "detections"} · top conf{" "}
                      <span className="font-mono text-foreground">
                        {formatConfidence(info.maxConf)}
                      </span>
                    </p>
                  </div>
                  <Badge variant={getSeverityBadgeVariant(info.severity)}>{info.severity}</Badge>
                </div>
              ))}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
    </motion.div>
  );
}
