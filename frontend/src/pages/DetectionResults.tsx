import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  CheckmarkCircle02Icon,
  FilterHorizontalIcon,
  Target02Icon,
} from "@hugeicons/core-free-icons";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useInspection } from "@/context/InspectionContext";
import { cn } from "@/lib/utils";
import {
  DAMAGE_CLASSES,
  formatBbox,
  formatConfidence,
  getPriorityBadgeVariant,
  getSeverityBadgeVariant,
} from "@/utils/formatting";

export function DetectionResults() {
  const { records, activeRecord, selectRecord } = useInspection();
  const [categoryFilter, setCategoryFilter] = useState<string>("ALL");

  const filteredDetections = useMemo(() => {
    if (!activeRecord) return [];
    if (categoryFilter === "ALL") return activeRecord.prediction.detections;
    return activeRecord.prediction.detections.filter((det) => det.class_code === categoryFilter);
  }, [activeRecord, categoryFilter]);

  if (!activeRecord) {
    return (
      <div className="flex flex-col gap-6">
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-foreground">
            Detection Results
          </h2>
          <p className="mt-0.5 text-sm text-muted-foreground">
            Detailed bounding boxes, class codes, detector confidence, and prototype severity for
            the selected inspection.
          </p>
        </div>

        <EmptyState
          icon={Target02Icon}
          title="No detection records available"
          description="Run an inspection on the Road Inspection page to inspect real bounding boxes and confidence scores."
          action={
            <Button asChild size="sm">
              <Link to="/inspect">Analyze a Road Image</Link>
            </Button>
          }
        />
      </div>
    );
  }

  const { prediction } = activeRecord;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-foreground">
            Detection Results
          </h2>
          <p className="mt-0.5 text-sm text-muted-foreground">
            Showing actual YOLOv12s predictions for{" "}
            <span className="font-mono text-xs text-foreground">{prediction.image_name}</span> (
            {prediction.image_width}×{prediction.image_height} px).
          </p>
        </div>
        <Badge variant={getPriorityBadgeVariant(prediction.overall_priority)}>
          Overall Priority: {prediction.overall_priority} ({prediction.priority_score}/100)
        </Badge>
      </div>

      {records.length > 1 ? (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-muted-foreground">Inspection:</span>
          {records.map((rec) => (
            <button
              key={rec.id}
              type="button"
              onClick={() => {
                selectRecord(rec.id);
                setCategoryFilter("ALL");
              }}
              className={cn(
                "rounded-lg border px-3 py-1.5 text-xs transition-colors cursor-pointer",
                rec.id === activeRecord.id
                  ? "border-primary bg-primary/14 font-medium text-foreground"
                  : "border-border bg-card text-muted-foreground hover:bg-secondary hover:text-foreground",
              )}
            >
              {rec.prediction.image_name} ({rec.prediction.total_detections})
            </button>
          ))}
        </div>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-1">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm">Annotated Image</CardTitle>
            <CardDescription className="text-xs">
              Direct output served from backend static files.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex aspect-[4/3] items-center justify-center overflow-hidden rounded-lg border border-border bg-background/70">
              <img
                src={activeRecord.annotatedImageUrl}
                alt={`Annotated output for ${prediction.image_name}`}
                className="h-full w-full object-contain"
              />
            </div>
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader className="gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <CardTitle>Detected Defects ({filteredDetections.length})</CardTitle>
                <CardDescription>
                  Bounding box coordinates are clamped integer pixels in [x1, y1, x2, y2].
                </CardDescription>
              </div>
              {categoryFilter !== "ALL" ? (
                <Button variant="ghost" size="sm" onClick={() => setCategoryFilter("ALL")}>
                  Reset filter
                </Button>
              ) : null}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <HugeiconsIcon
                icon={FilterHorizontalIcon}
                size={15}
                className="mr-1 text-muted-foreground"
              />
              <button
                type="button"
                onClick={() => setCategoryFilter("ALL")}
                className={cn(
                  "rounded-md border px-2.5 py-1 text-xs transition-colors cursor-pointer",
                  categoryFilter === "ALL"
                    ? "border-primary bg-primary/14 font-medium text-primary"
                    : "border-border bg-background/60 text-muted-foreground hover:text-foreground",
                )}
              >
                All ({prediction.total_detections})
              </button>
              {DAMAGE_CLASSES.map((cls) => {
                const count = prediction.detections.filter((d) => d.class_code === cls.code).length;
                return (
                  <button
                    key={cls.code}
                    type="button"
                    onClick={() => setCategoryFilter(cls.code)}
                    className={cn(
                      "rounded-md border px-2.5 py-1 text-xs transition-colors cursor-pointer",
                      categoryFilter === cls.code
                        ? "border-primary bg-primary/14 font-medium text-primary"
                        : "border-border bg-background/60 text-muted-foreground hover:text-foreground",
                      count === 0 && "opacity-50",
                    )}
                  >
                    {cls.code} ({count})
                  </button>
                );
              })}
            </div>
          </CardHeader>

          <CardContent>
            {prediction.total_detections === 0 ? (
              <EmptyState
                icon={CheckmarkCircle02Icon}
                title="Clean road — zero detections"
                description="YOLOv12s returned no road damage boxes at confidence threshold 0.25 for this image."
                className="py-10"
              />
            ) : filteredDetections.length === 0 ? (
              <EmptyState
                icon={FilterHorizontalIcon}
                title={`No ${categoryFilter} detections in this image`}
                description="Choose another category filter or reset to All to view detected damage."
                className="py-10"
                action={
                  <Button variant="outline" size="sm" onClick={() => setCategoryFilter("ALL")}>
                    Show All Detections
                  </Button>
                }
              />
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>#</TableHead>
                    <TableHead>Damage Type</TableHead>
                    <TableHead>Class Code</TableHead>
                    <TableHead>Confidence Score</TableHead>
                    <TableHead>Bounding Box Coordinates</TableHead>
                    <TableHead>Severity</TableHead>
                    <TableHead>Priority Weight</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredDetections.map((det, idx) => (
                    <TableRow key={`${det.class_code}-${idx}-${det.bbox_xyxy.join("-")}`}>
                      <TableCell className="font-mono text-xs text-muted-foreground tabular-nums">
                        {idx + 1}
                      </TableCell>
                      <TableCell className="font-medium text-foreground">{det.class_name}</TableCell>
                      <TableCell className="font-mono text-xs text-primary">
                        {det.class_code}
                      </TableCell>
                      <TableCell className="font-mono text-xs tabular-nums">
                        {formatConfidence(det.confidence)}{" "}
                        <span className="text-muted-foreground">
                          ({det.confidence.toFixed(4)})
                        </span>
                      </TableCell>
                      <TableCell className="font-mono text-xs text-muted-foreground">
                        {formatBbox(det.bbox_xyxy)}
                      </TableCell>
                      <TableCell>
                        <Badge variant={getSeverityBadgeVariant(det.severity)}>
                          {det.severity}
                        </Badge>
                      </TableCell>
                      <TableCell className="font-mono text-xs font-semibold tabular-nums">
                        {det.priority_weight}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
