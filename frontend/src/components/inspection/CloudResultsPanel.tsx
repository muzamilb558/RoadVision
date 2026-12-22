import { HugeiconsIcon } from "@hugeicons/react";
import {
  Alert02Icon,
  Clock01Icon,
  CloudIcon,
  InformationCircleIcon,
  TestTube01Icon,
} from "@hugeicons/core-free-icons";
import { ComparisonView } from "@/components/inspection/ComparisonView";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type { CloudInspectionView } from "@/types/api";
import { formatConfidence, formatTimestamp } from "@/utils/formatting";

interface CloudResultsPanelProps {
  result: CloudInspectionView;
}

export function CloudResultsPanel({ result }: CloudResultsPanelProps) {
  const { response } = result;

  return (
    <div className="flex flex-col gap-4">
      <div
        role="note"
        className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-warning/35 bg-warning/10 px-4 py-3 text-xs text-foreground"
      >
        <div className="flex items-start gap-2.5">
          <HugeiconsIcon icon={TestTube01Icon} size={16} className="mt-0.5 shrink-0 text-warning" />
          <span>
            <strong className="font-semibold text-warning">Isolated Experimental Cloud Output:</strong>{" "}
            {response.model_name} (<code className="font-mono">{response.model_id}</code> ·{" "}
            {response.model_architecture}). Results are kept strictly separate from local YOLOv12s
            session metrics, severity scores, and CSV exports.
          </span>
        </div>
        <span className="inline-flex items-center gap-1 text-muted-foreground">
          <HugeiconsIcon icon={Clock01Icon} size={13} />
          {formatTimestamp(result.timestamp)}
        </span>
      </div>

      <ComparisonView
        key={result.id}
        imageName={response.image_name}
        imageWidth={response.image_width}
        imageHeight={response.image_height}
        originalUrl={result.originalPreviewUrl}
        annotatedUrl={result.annotatedImageUrl}
        totalDetections={response.total_detections}
        annotatedDescription={`Experimental cloud predictions from ${response.model_id} (original labels)`}
        annotatedAlt={`Experimental cloud detection output for ${response.image_name}`}
      />

      <Card className="border-warning/30">
        <CardHeader className="flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="flex flex-wrap items-center gap-2">
              <HugeiconsIcon icon={CloudIcon} size={18} className="text-warning" />
              Cloud Detection Results
              <Badge variant="warning">Experimental</Badge>
            </CardTitle>
            <CardDescription>
              Raw predictions returned by {response.provider_name} for{" "}
              <span className="font-mono text-xs text-foreground">{response.image_name}</span>{" "}
              (conf {response.confidence_threshold.toFixed(2)}, IoU{" "}
              {response.iou_threshold.toFixed(2)})
            </CardDescription>
          </div>
          <Badge variant="muted">Severity Engine: Not Applied</Badge>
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
                Not applied (unvalidated classes)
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
            <div className="overflow-x-auto rounded-lg border border-border">
              <table className="w-full min-w-[540px] border-collapse text-left text-xs">
                <thead className="border-b border-border bg-secondary/40 text-muted-foreground">
                  <tr>
                    <th className="px-3.5 py-2.5 font-medium">#</th>
                    <th className="px-3.5 py-2.5 font-medium">Original Cloud Class</th>
                    <th className="px-3.5 py-2.5 font-medium">Class ID</th>
                    <th className="px-3.5 py-2.5 font-medium">Confidence</th>
                    <th className="px-3.5 py-2.5 font-medium">Bounding Box [x1, y1, x2, y2]</th>
                    <th className="px-3.5 py-2.5 font-medium">Severity</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/70">
                  {response.detections.map((det, index) => (
                    <tr key={`${det.class_name}-${index}`} className="bg-background/40">
                      <td className="px-3.5 py-2.5 font-mono text-muted-foreground">
                        {index + 1}
                      </td>
                      <td className="px-3.5 py-2.5 font-medium text-foreground">
                        {det.class_name}
                      </td>
                      <td className="px-3.5 py-2.5 font-mono text-muted-foreground">
                        {det.class_id ?? "—"}
                      </td>
                      <td className="px-3.5 py-2.5 font-mono text-foreground">
                        {formatConfidence(det.confidence)}
                      </td>
                      <td className="px-3.5 py-2.5 font-mono text-muted-foreground">
                        [{det.bbox_xyxy.join(", ")}]
                      </td>
                      <td className="px-3.5 py-2.5 text-muted-foreground">Not applied</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div className="flex items-start gap-2.5 rounded-lg border border-warning/25 bg-warning/8 p-3.5 text-xs leading-relaxed text-muted-foreground">
            <HugeiconsIcon icon={Alert02Icon} size={16} className="mt-0.5 shrink-0 text-warning" />
            <div className="flex flex-col gap-1">
              <p className="text-foreground font-medium">Model Limitation &amp; Confidence Notice</p>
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
