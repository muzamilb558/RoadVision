import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  Alert02Icon,
  ArrowLeft01Icon,
  Clock01Icon,
  CloudIcon,
  Delete02Icon,
  Download04Icon,
  InformationCircleIcon,
  LaptopIcon,
} from "@hugeicons/core-free-icons";
import { ComparisonView } from "@/components/inspection/ComparisonView";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useInspection } from "@/context/InspectionContext";
import {
  fetchInspectionById,
  getInspectionReportDownloadUrl,
  resolveAssetUrl,
} from "@/services/api";
import type { UnifiedInspectionDetail } from "@/types/api";
import {
  formatBbox,
  formatConfidence,
  formatTimestamp,
  getPriorityBadgeVariant,
  getSeverityBadgeVariant,
} from "@/utils/formatting";

export function InspectionDetail() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { removeInspection } = useInspection();

  const [detail, setDetail] = useState<UnifiedInspectionDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (!id) return;
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    fetchInspectionById(id, controller.signal)
      .then((res) => setDetail(res))
      .catch((err) => {
        if (err instanceof DOMException && err.name === "AbortError") return;
        setError(err instanceof Error ? err.message : "Failed to load inspection report.");
      })
      .finally(() => setLoading(false));
    return () => controller.abort();
  }, [id]);

  const handleDelete = async () => {
    if (!detail) return;
    setDeleting(true);
    try {
      await removeInspection(detail.id);
      navigate("/reports");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete inspection.");
      setConfirmDelete(false);
    } finally {
      setDeleting(false);
    }
  };

  if (loading) {
    return (
      <div className="flex flex-col gap-5">
        <Skeleton className="h-8 w-64" />
        <div className="grid gap-4 lg:grid-cols-2">
          <Skeleton className="aspect-[4/3] w-full rounded-xl" />
          <Skeleton className="aspect-[4/3] w-full rounded-xl" />
        </div>
        <Skeleton className="h-48 w-full rounded-xl" />
      </div>
    );
  }

  if (error || !detail) {
    return (
      <div className="flex flex-col gap-6">
        <Button asChild variant="ghost" size="sm" className="w-fit">
          <Link to="/reports">
            <HugeiconsIcon icon={ArrowLeft01Icon} size={16} />
            Back to Reports
          </Link>
        </Button>
        <EmptyState
          icon={Alert02Icon}
          title="Inspection report unavailable"
          description={error ?? "This inspection record could not be found or was deleted."}
          action={
            <Button asChild size="sm">
              <Link to="/reports">Return to Inspection Reports</Link>
            </Button>
          }
        />
      </div>
    );
  }

  const isCloud = detail.severity_status === "not_assessed_experimental";
  const originalUrl = resolveAssetUrl(detail.original_image_url);
  const annotatedUrl = resolveAssetUrl(detail.annotated_image_url);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <Button asChild variant="ghost" size="sm" className="-ml-2 mb-1">
            <Link to="/reports">
              <HugeiconsIcon icon={ArrowLeft01Icon} size={15} />
              Back to Reports
            </Link>
          </Button>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="truncate text-xl font-semibold tracking-tight text-foreground">
              {detail.original_filename}
            </h2>
            <Badge variant={isCloud ? "sage" : "default"}>
              <HugeiconsIcon icon={isCloud ? CloudIcon : LaptopIcon} size={12} />
              {isCloud ? "Cloud · Experimental" : "Local · YOLOv12s"}
            </Badge>
            {isCloud ? (
              <Badge variant="muted">Severity Not Assessed</Badge>
            ) : (
              <Badge variant={getPriorityBadgeVariant((detail.priority_label ?? "None") as "None" | "Informational" | "Low" | "Medium" | "High")}>
                {detail.priority_label ?? "None"} ({detail.priority_score ?? 0}/100)
              </Badge>
            )}
          </div>
          <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
            <span className="font-mono">ID: {detail.id}</span>
            <span className="inline-flex items-center gap-1">
              <HugeiconsIcon icon={Clock01Icon} size={13} />
              {formatTimestamp(detail.created_at)}
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button asChild variant="outline" size="sm">
            <a href={getInspectionReportDownloadUrl(detail.id, "csv")} download>
              <HugeiconsIcon icon={Download04Icon} size={15} />
              Download CSV
            </a>
          </Button>
          <Button asChild variant="outline" size="sm">
            <a href={getInspectionReportDownloadUrl(detail.id, "json")} download>
              <HugeiconsIcon icon={Download04Icon} size={15} />
              Download JSON
            </a>
          </Button>
          <Button
            type="button"
            variant="destructive"
            size="sm"
            onClick={() => setConfirmDelete(true)}
          >
            <HugeiconsIcon icon={Delete02Icon} size={15} />
            Delete
          </Button>
        </div>
      </div>

      {isCloud ? (
        <div
          role="note"
          className="flex items-start gap-2.5 rounded-xl border border-warning/35 bg-warning/10 px-4 py-3 text-xs leading-relaxed text-foreground"
        >
          <HugeiconsIcon icon={Alert02Icon} size={16} className="mt-0.5 shrink-0 text-warning-text" />
          <div>
            <strong className="font-semibold text-warning-text">
              Experimental Cloud Model — Severity Not Assessed:
            </strong>{" "}
            {detail.warning_text ||
              "Original cloud class names are preserved verbatim. Production severity scoring is not applied to unvalidated cloud classes."}
            {detail.cloud_consent_timestamp ? (
              <span className="mt-1 block text-muted-foreground">
                Explicit upload consent recorded: {formatTimestamp(detail.cloud_consent_timestamp)}
              </span>
            ) : null}
          </div>
        </div>
      ) : null}

      <ComparisonView
        imageName={detail.original_filename}
        imageWidth={detail.image_width}
        imageHeight={detail.image_height}
        originalUrl={originalUrl}
        annotatedUrl={annotatedUrl}
        totalDetections={detail.total_detections}
        annotatedDescription={`Stored annotated output from ${detail.model_name} (${detail.model_id})`}
        annotatedAlt={`Annotated output for ${detail.original_filename}`}
      />

      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Source Model</p>
            <p className="mt-1 text-sm font-semibold text-foreground">{detail.model_name}</p>
            <p className="mt-0.5 truncate font-mono text-[11px] text-muted-foreground">
              {detail.model_id}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Detections</p>
            <p className="mt-1 text-2xl font-semibold text-foreground tabular-nums">
              {detail.total_detections}
            </p>
            <p className="mt-0.5 text-[11px] text-muted-foreground">
              conf {detail.confidence_threshold ?? "—"} · IoU {detail.iou_threshold ?? "—"}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Timing</p>
            <p className="mt-1 text-sm font-semibold text-foreground tabular-nums">
              {detail.wall_time_ms !== null
                ? `${detail.wall_time_ms >= 1000 ? `${(detail.wall_time_ms / 1000).toFixed(2)} s` : `${detail.wall_time_ms.toFixed(1)} ms`}`
                : "—"}
            </p>
            <p className="mt-0.5 text-[11px] text-muted-foreground">
              Compute:{" "}
              {detail.inference_time_ms !== null ? `${detail.inference_time_ms.toFixed(1)} ms` : "—"}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Severity Status</p>
            <p className="mt-1 text-sm font-semibold text-foreground">
              {isCloud
                ? "Not Assessed"
                : `${detail.priority_label ?? "None"} (${detail.priority_score ?? 0}/100)`}
            </p>
            <p className="mt-0.5 text-[11px] text-muted-foreground">
              {isCloud ? "Experimental cloud model" : "Prototype local heuristic"}
            </p>
          </CardContent>
        </Card>
      </section>

      <Card>
        <CardHeader>
          <CardTitle>Persisted Detections ({detail.detections.length})</CardTitle>
          <CardDescription>
            Original class labels preserved verbatim from {detail.model_provider}. PDF export is
            unavailable in this environment (use CSV or JSON downloads above).
          </CardDescription>
        </CardHeader>
        <CardContent>
          {detail.detections.length === 0 ? (
            <div className="rounded-lg border border-border bg-background/50 p-4 text-sm text-muted-foreground">
              Zero detections recorded for this inspection.
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>#</TableHead>
                  <TableHead>Original Class</TableHead>
                  <TableHead>Display Name</TableHead>
                  <TableHead>Class ID</TableHead>
                  <TableHead>Confidence</TableHead>
                  <TableHead>Bounding Box</TableHead>
                  <TableHead>Severity</TableHead>
                  <TableHead>Weight</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {detail.detections.map((det, idx) => (
                  <TableRow key={det.id}>
                    <TableCell className="font-mono text-xs text-muted-foreground">
                      {idx + 1}
                    </TableCell>
                    <TableCell className="font-mono text-xs font-medium text-primary-text">
                      {det.original_class_name}
                    </TableCell>
                    <TableCell className="text-foreground">{det.display_class_name}</TableCell>
                    <TableCell className="font-mono text-xs text-muted-foreground">
                      {det.original_class_id ?? "—"}
                    </TableCell>
                    <TableCell className="font-mono text-xs tabular-nums">
                      {formatConfidence(det.confidence)}
                    </TableCell>
                    <TableCell className="font-mono text-xs text-muted-foreground">
                      {formatBbox(det.bbox_xyxy)}
                    </TableCell>
                    <TableCell>
                      {det.severity_level ? (
                        <Badge variant={getSeverityBadgeVariant(det.severity_level)}>
                          {det.severity_level}
                        </Badge>
                      ) : (
                        <Badge variant="muted">Not Assessed</Badge>
                      )}
                    </TableCell>
                    <TableCell className="font-mono text-xs tabular-nums">
                      {det.priority_weight !== null ? det.priority_weight : "—"}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
          <p className="mt-4 flex items-center gap-1.5 text-[11px] text-muted-foreground">
            <HugeiconsIcon icon={InformationCircleIcon} size={13} className="shrink-0" />
            Confidence scores from local YOLOv12s and cloud YOLOv8n are not directly comparable as
            equivalent probabilities.
          </p>
        </CardContent>
      </Card>

      {confirmDelete ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          onClick={() => !deleting && setConfirmDelete(false)}
        >
          <div
            className="w-full max-w-md rounded-xl border border-destructive/40 bg-card p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-base font-semibold text-foreground">Delete Inspection Record?</h3>
            <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
              This permanently deletes{" "}
              <strong className="text-foreground">{detail.original_filename}</strong>, its{" "}
              {detail.total_detections} detection record(s), and both stored image files from local
              SQLite storage. Other inspections remain untouched.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={deleting}
                onClick={() => setConfirmDelete(false)}
              >
                Cancel
              </Button>
              <Button
                type="button"
                variant="destructive"
                size="sm"
                disabled={deleting}
                onClick={() => void handleDelete()}
              >
                {deleting ? "Deleting…" : "Confirm Delete"}
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
