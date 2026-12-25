import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  Alert02Icon,
  ArrowLeft01Icon,
  Clock01Icon,
  CloudIcon,
  Copy01Icon,
  Delete02Icon,
  Download04Icon,
  InformationCircleIcon,
  LaptopIcon,
  Location01Icon,
  PrinterIcon,
} from "@hugeicons/core-free-icons";
import { ComparisonView } from "@/components/inspection/ComparisonView";
import { InspectionPrintSheet } from "@/components/inspection/InspectionPrintSheet";
import { fromUnifiedDetections } from "@/components/inspection/InteractiveBboxImage";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { ModalDialog } from "@/components/ui/modal-dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useInspection } from "@/context/InspectionContext";
import { useToast } from "@/components/ui/ToastProvider";
import {
  fetchInspectionById,
  getInspectionReportDownloadUrl,
  resolveAssetUrl,
} from "@/services/api";
import type { UnifiedInspectionDetail } from "@/types/api";
import { cn } from "@/lib/utils";
import {
  computeAreaRatioPercent,
  formatBbox,
  formatConfidence,
  formatCoords,
  formatTimestamp,
  getModeBadgeLabel,
  getModeBadgeVariant,
  getPriorityBadgeVariant,
  getSeverityBadgeVariant,
} from "@/utils/formatting";

export function InspectionDetail() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { removeInspection } = useInspection();
  const { toast } = useToast();

  const [detail, setDetail] = useState<UnifiedInspectionDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [hoveredDetId, setHoveredDetId] = useState<string | null>(null);
  const [activeDetId, setActiveDetId] = useState<string | null>(null);

  useEffect(() => {
    if (!id) return;
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      setLoading(true);
      setError(null);
      fetchInspectionById(id, controller.signal)
        .then((res) => setDetail(res))
        .catch((err) => {
          if (err instanceof DOMException && err.name === "AbortError") return;
          setError(err instanceof Error ? err.message : "Failed to load inspection report.");
        })
        .finally(() => setLoading(false));
    }, 0);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [id]);

  const handleDelete = async () => {
    if (!detail) return;
    setDeleting(true);
    try {
      const removedName = detail.original_filename;
      await removeInspection(detail.id);
      toast({
        title: "Inspection deleted",
        description: `Removed ${removedName} and its stored images.`,
        variant: "success",
      });
      navigate("/reports");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to delete inspection.";
      setError(msg);
      toast({ title: "Delete failed", description: msg, variant: "error" });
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
  const overlayDetections = fromUnifiedDetections(detail.detections, isCloud);

  return (
    <>
    <div className="flex flex-col gap-6 print:hidden">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0">
          <Button asChild variant="ghost" size="sm" className="-ml-2 mb-1">
            <Link to="/reports">
              <HugeiconsIcon icon={ArrowLeft01Icon} size={15} />
              Back to Reports
            </Link>
          </Button>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="truncate text-2xl font-semibold tracking-tight text-foreground">
              {detail.original_filename}
            </h1>
            <Badge variant={getModeBadgeVariant(detail.inspection_mode)}>
              <HugeiconsIcon icon={isCloud ? CloudIcon : LaptopIcon} size={12} />
              {getModeBadgeLabel(detail.inspection_mode)}
            </Badge>
            {isCloud ? (
              <Badge variant="muted">Not assessed</Badge>
            ) : (
              <Badge variant={getPriorityBadgeVariant((detail.priority_label ?? "None") as "None" | "Informational" | "Low" | "Medium" | "High")}>
                {detail.priority_label ?? "None"} ({detail.priority_score ?? 0}/100)
              </Badge>
            )}
            {detail.location_name || formatCoords(detail.latitude, detail.longitude) ? (
              formatCoords(detail.latitude, detail.longitude) ? (
                <Link
                  to={`/map?focus=${encodeURIComponent(detail.id)}`}
                  title={`View on Damage Map (${formatCoords(detail.latitude, detail.longitude)})`}
                  className="inline-flex items-center gap-1 rounded-md border border-primary/40 bg-primary/14 px-2 py-0.5 text-xs font-medium text-primary-text transition-colors hover:bg-primary/24"
                >
                  <HugeiconsIcon icon={Location01Icon} size={12} />
                  <span className="max-w-[180px] truncate">
                    {detail.location_name ?? formatCoords(detail.latitude, detail.longitude)}
                  </span>
                </Link>
              ) : (
                <Badge variant="secondary">
                  <HugeiconsIcon icon={Location01Icon} size={12} />
                  {detail.location_name}
                </Badge>
              )
            ) : null}
          </div>
          <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1.5 font-mono">
              ID: {detail.id}
              <button
                type="button"
                aria-label="Copy inspection ID"
                title="Copy inspection ID"
                onClick={() => {
                  void navigator.clipboard
                    ?.writeText(detail.id)
                    .then(() =>
                      toast({
                        title: "Inspection ID copied",
                        description: detail.id,
                        variant: "info",
                        durationMs: 2400,
                      }),
                    )
                    .catch(() =>
                      toast({
                        title: "Copy failed",
                        description: "Select and copy the ID manually.",
                        variant: "error",
                      }),
                    );
                }}
                className="inline-flex size-6 items-center justify-center rounded border border-border/70 bg-card text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground cursor-pointer"
              >
                <HugeiconsIcon icon={Copy01Icon} size={12} />
              </button>
            </span>
            <span className="inline-flex items-center gap-1">
              <HugeiconsIcon icon={Clock01Icon} size={13} />
              {formatTimestamp(detail.created_at)}
            </span>
          </p>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2 lg:mt-8">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => window.print()}
          >
            <HugeiconsIcon icon={PrinterIcon} size={15} />
            Print / PDF
          </Button>
          <Button asChild variant="outline" size="sm">
            <a
              href={getInspectionReportDownloadUrl(detail.id, "csv")}
              download
              onClick={() =>
                toast({
                  title: "CSV export started",
                  description: detail.original_filename,
                  variant: "info",
                  durationMs: 2600,
                })
              }
            >
              <HugeiconsIcon icon={Download04Icon} size={15} />
              Download CSV
            </a>
          </Button>
          <Button asChild variant="outline" size="sm">
            <a
              href={getInspectionReportDownloadUrl(detail.id, "json")}
              download
              onClick={() =>
                toast({
                  title: "JSON export started",
                  description: detail.original_filename,
                  variant: "info",
                  durationMs: 2600,
                })
              }
            >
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
        detections={overlayDetections}
        activeDetectionId={activeDetId}
        hoveredDetectionId={hoveredDetId}
        onHoverDetection={setHoveredDetId}
        onSelectDetection={setActiveDetId}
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
              Compute:{" "}
              {detail.inference_time_ms !== null ? `${detail.inference_time_ms.toFixed(1)} ms` : "—"}
            </p>
            <p className="mt-0.5 text-[11px] text-muted-foreground tabular-nums">
              Total wall:{" "}
              {detail.wall_time_ms !== null
                ? `${detail.wall_time_ms >= 1000 ? `${(detail.wall_time_ms / 1000).toFixed(2)} s` : `${detail.wall_time_ms.toFixed(1)} ms`}`
                : "—"}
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
            Original class labels preserved verbatim from {detail.model_provider}. Export records as
            CSV or JSON, or open any inspection to print a formatted PDF work order.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {detail.detections.length === 0 ? (
            <div className="rounded-lg border border-border bg-background/50 p-4 text-sm text-muted-foreground">
              Zero detections recorded for this inspection.
            </div>
          ) : (
            <Table wrapperAriaLabel="Inspection detections table">
              <TableHeader>
                <TableRow>
                  <TableHead>#</TableHead>
                  <TableHead>Original Class</TableHead>
                  <TableHead>Display Name</TableHead>
                  <TableHead>Class ID</TableHead>
                  <TableHead>Confidence</TableHead>
                  <TableHead>Bounding Box</TableHead>
                  <TableHead>Area %</TableHead>
                  <TableHead>Severity</TableHead>
                  <TableHead>Weight</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {detail.detections.map((det, idx) => {
                  const isFocused = (hoveredDetId ?? activeDetId) === det.id;
                  return (
                  <TableRow
                    key={det.id}
                    tabIndex={0}
                    aria-selected={activeDetId === det.id}
                    onMouseEnter={() => setHoveredDetId(det.id)}
                    onMouseLeave={() => setHoveredDetId(null)}
                    onClick={() => setActiveDetId(activeDetId === det.id ? null : det.id)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        setActiveDetId(activeDetId === det.id ? null : det.id);
                      }
                    }}
                    className={cn(
                      "cursor-pointer transition-colors",
                      isFocused && "bg-primary/14",
                    )}
                  >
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
                    <TableCell className="font-mono text-xs text-muted-foreground tabular-nums">
                      {`${computeAreaRatioPercent(det.bbox_xyxy, detail.image_width, detail.image_height).toFixed(1)}%`}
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
                  );
                })}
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

      <ModalDialog
        open={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        closeDisabled={deleting}
        ariaLabelledBy="delete-detail-title"
        className="w-full max-w-md rounded-xl border border-destructive/40 bg-card p-5 shadow-2xl"
      >
        <h2 id="delete-detail-title" className="text-base font-semibold text-foreground">
          Delete Inspection Record?
        </h2>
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
      </ModalDialog>
    </div>
    <InspectionPrintSheet detail={detail} originalUrl={originalUrl} />
    </>
  );
}
