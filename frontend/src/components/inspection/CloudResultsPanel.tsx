import { useState } from "react";
import { Link } from "react-router-dom";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  Alert02Icon,
  Clock01Icon,
  CloudIcon,
  File02Icon,
  InformationCircleIcon,
  TestTube01Icon,
} from "@hugeicons/core-free-icons";
import { ComparisonView } from "@/components/inspection/ComparisonView";
import { fromCloudDetections } from "@/components/inspection/InteractiveBboxImage";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { CloudPredictionResponse } from "@/types/api";
import { cn } from "@/lib/utils";
import { formatBbox, formatConfidence, formatTimestamp } from "@/utils/formatting";

interface CloudResultsPanelProps {
  id: string;
  timestamp: string;
  originalPreviewUrl: string;
  annotatedImageUrl: string;
  response: CloudPredictionResponse;
}

export function CloudResultsPanel({
  id,
  timestamp,
  originalPreviewUrl,
  annotatedImageUrl,
  response,
}: CloudResultsPanelProps) {
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [activeId, setActiveId] = useState<string | null>(null);
  const overlayDets = fromCloudDetections(response.detections);

  return (
    <div className="flex flex-col gap-4">
      <div
        role="note"
        className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-warning/35 bg-warning/10 px-4 py-3 text-xs text-foreground"
      >
        <div className="flex items-start gap-2.5">
          <HugeiconsIcon icon={TestTube01Icon} size={16} className="mt-0.5 shrink-0 text-warning-text" />
          <span>
            <strong className="font-semibold text-warning-text">Persisted Experimental Cloud Output:</strong>{" "}
            {response.model_name} (<code className="font-mono">{response.model_id}</code> ·{" "}
            {response.model_architecture}). Saved to inspection history with{" "}
            <strong>Severity Not Assessed</strong> — never mixed into local YOLOv12s severity scores.
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1 text-muted-foreground">
            <HugeiconsIcon icon={Clock01Icon} size={13} />
            {formatTimestamp(timestamp)}
          </span>
          {response.inspection_id ? (
            <Button asChild size="sm" variant="outline">
              <Link to={`/inspections/${response.inspection_id}`}>
                <HugeiconsIcon icon={File02Icon} size={14} />
                Open Full Report
              </Link>
            </Button>
          ) : null}
        </div>
      </div>

      <ComparisonView
        key={id}
        imageName={response.image_name}
        imageWidth={response.image_width}
        imageHeight={response.image_height}
        originalUrl={originalPreviewUrl}
        annotatedUrl={annotatedImageUrl}
        totalDetections={response.total_detections}
        detections={overlayDets}
        activeDetectionId={activeId}
        hoveredDetectionId={hoveredId}
        onHoverDetection={setHoveredId}
        onSelectDetection={setActiveId}
        annotatedDescription={`Experimental cloud predictions from ${response.model_id} (original labels)`}
        annotatedAlt={`Experimental cloud detection output for ${response.image_name}`}
      />

      <Card className="border-sage/35">
        <CardHeader className="flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="flex flex-wrap items-center gap-2">
              <HugeiconsIcon icon={CloudIcon} size={18} className="text-sage-text" />
              Cloud Detection Results
              <Badge variant="warning">Experimental</Badge>
            </CardTitle>
            <CardDescription>
              Raw predictions returned by {response.provider_name} for{" "}
              <span className="font-mono text-xs text-foreground">{response.image_name}</span>
              {response.inspection_id ? (
                <>
                  {" "}
                  · ID{" "}
                  <span className="font-mono text-[11px] text-foreground">
                    {response.inspection_id.slice(0, 8)}…
                  </span>
                </>
              ) : null}
            </CardDescription>
          </div>
          <Badge variant="muted">Not assessed</Badge>
        </CardHeader>

        <CardContent className="flex flex-col gap-5">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-lg border border-border bg-background/60 p-4">
              <p className="text-xs text-muted-foreground">Cloud Detections</p>
              <p className="mt-1 text-2xl font-semibold text-foreground tabular-nums">
                {response.total_detections}
              </p>
            </div>
            <div className="rounded-lg border border-border bg-background/60 p-4">
              <p className="text-xs text-muted-foreground">Cloud API Wall Time</p>
              <p className="mt-1 text-2xl font-semibold text-foreground tabular-nums">
                {(response.wall_time_ms / 1000).toFixed(2)}
                <span className="ml-1 text-sm font-normal text-muted-foreground">s</span>
              </p>
            </div>
            <div className="rounded-lg border border-border bg-background/60 p-4">
              <p className="text-xs text-muted-foreground">Server Compute Time</p>
              <p className="mt-1 text-2xl font-semibold text-foreground tabular-nums">
                {response.inference_time_ms !== null
                  ? response.inference_time_ms.toFixed(1)
                  : "—"}
                {response.inference_time_ms !== null ? (
                  <span className="ml-1 text-sm font-normal text-muted-foreground">ms</span>
                ) : null}
              </p>
            </div>
            <div className="rounded-lg border border-border bg-background/60 p-4">
              <p className="text-xs text-muted-foreground">Production Severity</p>
              <p className="mt-2 text-xs font-medium text-muted-foreground">
                Not assessed (unvalidated classes)
              </p>
            </div>
          </div>

          {response.total_detections === 0 ? (
            <div className="rounded-lg border border-border bg-background/50 p-4 text-sm text-muted-foreground">
              <strong className="font-medium text-foreground">Zero cloud detections returned.</strong>{" "}
              In Phase 5A validation, <code className="font-mono text-xs">{response.model_id}</code>{" "}
              returned zero boxes on all four forward-facing RDD2022 dashcam photos (including at
              confidence 0.05). It targets close-up road-surface pothole viewpoints.
            </div>
          ) : (
            <Table wrapperAriaLabel="Cloud detection results table">
              <TableHeader>
                <TableRow>
                  <TableHead>#</TableHead>
                  <TableHead>Original Class</TableHead>
                  <TableHead>Class ID</TableHead>
                  <TableHead>Confidence</TableHead>
                  <TableHead>Bounding Box [x1, y1, x2, y2]</TableHead>
                  <TableHead>Severity</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {response.detections.map((det, index) => {
                  const rowId = `cloud-${index}`;
                  const isFocused = (hoveredId ?? activeId) === rowId;
                  return (
                  <TableRow
                    key={rowId}
                    tabIndex={0}
                    aria-selected={activeId === rowId}
                    onMouseEnter={() => setHoveredId(rowId)}
                    onMouseLeave={() => setHoveredId(null)}
                    onClick={() => setActiveId(activeId === rowId ? null : rowId)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        setActiveId(activeId === rowId ? null : rowId);
                      }
                    }}
                    className={cn(
                      "cursor-pointer transition-colors",
                      isFocused && "bg-sage/16",
                    )}
                  >
                    <TableCell className="font-mono text-xs text-muted-foreground tabular-nums">
                      {index + 1}
                    </TableCell>
                    <TableCell className="font-medium text-foreground">
                      {det.class_name}
                    </TableCell>
                    <TableCell className="font-mono text-xs text-muted-foreground">
                      {det.class_id ?? "—"}
                    </TableCell>
                    <TableCell className="font-mono text-xs text-foreground tabular-nums">
                      {formatConfidence(det.confidence)}
                    </TableCell>
                    <TableCell className="font-mono text-xs text-muted-foreground">
                      {formatBbox(det.bbox_xyxy)}
                    </TableCell>
                    <TableCell>
                      <Badge variant="muted">Not assessed</Badge>
                    </TableCell>
                  </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}

          <div className="flex items-start gap-2.5 rounded-lg border border-warning/25 bg-warning/8 p-3.5 text-xs leading-relaxed text-muted-foreground">
            <HugeiconsIcon icon={Alert02Icon} size={16} className="mt-0.5 shrink-0 text-warning-text" />
            <div className="flex flex-col gap-1">
              <p className="font-medium text-foreground">Model Limitation &amp; Confidence Notice</p>
              <p>{response.warning}</p>
              <p className="flex items-center gap-1.5 pt-0.5 text-[11px]">
                <HugeiconsIcon icon={InformationCircleIcon} size={13} className="shrink-0" />
                Confidence scores from YOLOv8n (cloud) and YOLOv12s (local) are not directly
                comparable as equivalent probabilities.
              </p>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
