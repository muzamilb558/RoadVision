import { useState } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  FloppyDiskIcon,
  GitCompareIcon,
  Loading03Icon,
  SquareIcon,
  ViewIcon,
  ViewOffIcon,
} from "@hugeicons/core-free-icons";
import {
  InteractiveBboxImage,
  fromLocalDetections,
} from "@/components/inspection/InteractiveBboxImage";
import { StaggerGrid, StaggerItem } from "@/components/motion/MotionPrimitives";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { CompareResponse, LocalModelVariant } from "@/types/api";
import { cn } from "@/lib/utils";
import {
  formatConfidence,
  getPriorityBadgeVariant,
  getSeverityBadgeVariant,
} from "@/utils/formatting";

interface CompareResultsPanelProps {
  originalUrl: string;
  comparison: CompareResponse;
  savingVariant: LocalModelVariant | null;
  onSaveVariant: (variant: LocalModelVariant) => void;
}

export function CompareResultsPanel({
  originalUrl,
  comparison,
  savingVariant,
  onSaveVariant,
}: CompareResultsPanelProps) {
  const [showBoxes, setShowBoxes] = useState(true);
  const [showLabels, setShowLabels] = useState(true);
  const [v1Hover, setV1Hover] = useState<string | null>(null);
  const [v2Hover, setV2Hover] = useState<string | null>(null);

  const v1 = comparison.results.v1_dashcam;
  const v2 = comparison.results.v2_closeup;
  if (!v1 || !v2) return null;

  const delta = v2.total_detections - v1.total_detections;
  const deltaLabel =
    delta > 0
      ? `+${delta} detection${delta === 1 ? "" : "s"} by v2`
      : delta < 0
        ? `${Math.abs(delta)} more by v1`
        : "Same detection count";

  const v1Overlays = fromLocalDetections(v1.detections).map((d) => ({ ...d, id: `v1-${d.id}` }));
  const v2Overlays = fromLocalDetections(v2.detections).map((d) => ({ ...d, id: `v2-${d.id}` }));

  return (
    <StaggerGrid className="flex flex-col gap-4">
      {/* Delta Summary Banner */}
      <StaggerItem>
        <Card className="border-primary/40 bg-primary/6">
          <CardContent className="flex flex-col gap-3 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <HugeiconsIcon icon={GitCompareIcon} size={18} className="text-primary-text" />
                <p className="text-sm font-semibold text-foreground">
                  Offline Dual-Model A/B Comparison
                </p>
                <Badge variant={delta > 0 ? "success" : "secondary"}>{deltaLabel}</Badge>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-xs text-muted-foreground">
                  Total wall: <strong className="text-foreground">{comparison.total_wall_time_ms.toFixed(1)} ms</strong>
                </span>
                <div
                  role="toolbar"
                  aria-label="Synced overlay controls"
                  className="inline-flex items-center gap-1"
                >
                  <button
                    type="button"
                    aria-pressed={showBoxes}
                    onClick={() => setShowBoxes((v) => !v)}
                    className={cn(
                      "inline-flex h-7 items-center gap-1 rounded-md border px-2 text-[11px] font-medium transition-colors cursor-pointer",
                      showBoxes
                        ? "border-primary bg-primary/20 text-primary-text"
                        : "border-border bg-card text-muted-foreground hover:text-foreground",
                    )}
                  >
                    <HugeiconsIcon icon={SquareIcon} size={12} />
                    Boxes
                  </button>
                  <button
                    type="button"
                    aria-pressed={showLabels}
                    onClick={() => setShowLabels((v) => !v)}
                    className={cn(
                      "inline-flex h-7 items-center gap-1 rounded-md border px-2 text-[11px] font-medium transition-colors cursor-pointer",
                      showLabels
                        ? "border-primary bg-primary/20 text-primary-text"
                        : "border-border bg-card text-muted-foreground hover:text-foreground",
                    )}
                  >
                    <HugeiconsIcon icon={showLabels ? ViewIcon : ViewOffIcon} size={12} />
                    Labels
                  </button>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs">
              <div className="inline-flex items-center gap-2 rounded-lg border border-border bg-card px-3 py-1.5">
                <Badge variant="default">Local · v1</Badge>
                <span className="font-medium text-foreground">YOLOv12s:</span>
                <span className="font-mono tabular-nums text-foreground">
                  {v1.total_detections} {v1.total_detections === 1 ? "box" : "boxes"} · Score{" "}
                  {v1.severity.priority_score} · {v1.inference_time_ms.toFixed(1)} ms
                </span>
              </div>
              <div className="inline-flex items-center gap-2 rounded-lg border border-success/40 bg-card px-3 py-1.5">
                <Badge variant="success">Local · v2</Badge>
                <span className="font-medium text-foreground">YOLO11s:</span>
                <span className="font-mono tabular-nums text-foreground">
                  {v2.total_detections} {v2.total_detections === 1 ? "box" : "boxes"} · Score{" "}
                  {v2.severity.priority_score} · {v2.inference_time_ms.toFixed(1)} ms
                </span>
              </div>
              <span className="text-[11px] text-muted-foreground">
                Stateless preview — nothing saved to SQLite until you click Save below.
              </span>
            </div>
          </CardContent>
        </Card>
      </StaggerItem>

      {/* Synced Dual Panels */}
      <div className="grid gap-4 lg:grid-cols-2">
        {(
          [
            {
              variant: "v1_dashcam" as const,
              title: "YOLOv12s RDD2022 (v1)",
              subtitle: "5 classes · Forward-facing dashcam default",
              badge: "Local · v1",
              badgeVariant: "default" as const,
              data: v1,
              overlays: v1Overlays,
              hovered: v1Hover,
              setHovered: setV1Hover,
              buttonLabel: "Save v1 Inspection",
              buttonVariant: "outline" as const,
            },
            {
              variant: "v2_closeup" as const,
              title: "YOLO11s RoadVision v2",
              subtitle: "4 classes · Close-up pothole specialist",
              badge: "Local · v2",
              badgeVariant: "success" as const,
              data: v2,
              overlays: v2Overlays,
              hovered: v2Hover,
              setHovered: setV2Hover,
              buttonLabel: "Save v2 Inspection",
              buttonVariant: "default" as const,
            },
          ] as const
        ).map((panel) => (
          <StaggerItem key={panel.variant}>
            <Card className={cn(panel.variant === "v2_closeup" && "border-success/40")}>
              <CardHeader className="flex-row items-start justify-between gap-2 pb-2.5 pt-4">
                <div className="min-w-0">
                  <CardTitle className="flex flex-wrap items-center gap-2 text-sm">
                    {panel.title}
                    <Badge variant={panel.badgeVariant}>{panel.badge}</Badge>
                  </CardTitle>
                  <CardDescription className="text-xs">{panel.subtitle}</CardDescription>
                </div>
                <Badge
                  variant={getPriorityBadgeVariant(panel.data.severity.overall_priority)}
                  className="shrink-0"
                >
                  {panel.data.severity.overall_priority} ({panel.data.severity.priority_score})
                </Badge>
              </CardHeader>
              <CardContent className="flex flex-col gap-3 pb-4">
                <InteractiveBboxImage
                  originalUrl={originalUrl}
                  imageName={`${comparison.image_name} (${panel.badge})`}
                  imageWidth={comparison.image_width}
                  imageHeight={comparison.image_height}
                  detections={panel.overlays}
                  showBoxes={showBoxes}
                  showLabels={showLabels}
                  showToolbar={false}
                  hoveredDetectionId={panel.hovered}
                  onHoverDetection={panel.setHovered}
                />

                {panel.data.detections.length === 0 ? (
                  <p className="rounded-lg border border-border bg-background/50 px-3 py-2 text-xs text-muted-foreground">
                    Zero detections at conf {comparison.confidence_threshold.toFixed(2)}.
                  </p>
                ) : (
                  <Table wrapperAriaLabel={`${panel.title} detections`}>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="px-2">Class</TableHead>
                        <TableHead className="px-2">Conf.</TableHead>
                        <TableHead className="px-2">Area %</TableHead>
                        <TableHead className="px-2">Severity</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {panel.data.detections.map((det, idx) => {
                        const rowOverlayId = panel.overlays[idx]?.id ?? null;
                        return (
                          <TableRow
                            key={`${panel.variant}-${idx}`}
                            onMouseEnter={() => panel.setHovered(rowOverlayId)}
                            onMouseLeave={() => panel.setHovered(null)}
                            className={cn(panel.hovered === rowOverlayId && "bg-primary/14")}
                          >
                            <TableCell className="px-2 font-mono text-xs text-primary-text">
                              {det.class_code}
                              <span className="ml-1.5 font-sans text-[11px] text-muted-foreground">
                                {det.class_name}
                              </span>
                            </TableCell>
                            <TableCell className="px-2 font-mono text-xs tabular-nums">
                              {formatConfidence(det.confidence)}
                            </TableCell>
                            <TableCell className="px-2 font-mono text-xs tabular-nums text-muted-foreground">
                              {det.area_ratio !== null && det.area_ratio !== undefined
                                ? `${(det.area_ratio * 100).toFixed(1)}%`
                                : "—"}
                            </TableCell>
                            <TableCell className="px-2">
                              <Badge variant={getSeverityBadgeVariant(det.severity)}>
                                {det.severity}
                              </Badge>
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                )}

                <Button
                  type="button"
                  variant={panel.buttonVariant}
                  size="sm"
                  disabled={savingVariant !== null}
                  onClick={() => onSaveVariant(panel.variant)}
                  className="w-full"
                >
                  {savingVariant === panel.variant ? (
                    <>
                      <HugeiconsIcon icon={Loading03Icon} size={14} className="animate-spin" />
                      Saving…
                    </>
                  ) : (
                    <>
                      <HugeiconsIcon icon={FloppyDiskIcon} size={14} />
                      {panel.buttonLabel}
                    </>
                  )}
                </Button>
              </CardContent>
            </Card>
          </StaggerItem>
        ))}
      </div>
    </StaggerGrid>
  );
}
