import { useEffect, useRef, useState } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  Alert02Icon,
  CheckmarkCircle02Icon,
  Clock01Icon,
  Image01Icon,
} from "@hugeicons/core-free-icons";
import { ComparisonView } from "@/components/inspection/ComparisonView";
import { DetectionSummaryCard } from "@/components/inspection/DetectionSummaryCard";
import {
  ImageDropzone,
  type SelectedImageMeta,
} from "@/components/inspection/ImageDropzone";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { useInspection } from "@/context/InspectionContext";
import { predictRoadDamage, resolveAssetUrl } from "@/services/api";
import type { InspectionRecord } from "@/types/api";
import { cn } from "@/lib/utils";
import { formatTimestamp, getPriorityBadgeVariant } from "@/utils/formatting";

export function RoadInspection() {
  const {
    records,
    activeRecord,
    addInspection,
    selectRecord,
    healthState: { connectionState, health },
  } = useInspection();

  const [selected, setSelected] = useState<SelectedImageMeta | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  // Track blob URLs that were committed to session history so we do not revoke them early.
  const committedUrlsRef = useRef<Set<string>>(new Set());

  const releaseTempUrl = (meta: SelectedImageMeta | null) => {
    if (meta && !committedUrlsRef.current.has(meta.previewUrl)) {
      URL.revokeObjectURL(meta.previewUrl);
    }
  };

  useEffect(() => {
    return () => {
      // Unsaved temporary URL cleanup handled via ref snapshot on unmount.
    };
  }, []);

  const handleSelectFile = (file: File) => {
    setErrorMessage(null);
    setSuccessMessage(null);
    releaseTempUrl(selected);

    const previewUrl = URL.createObjectURL(file);
    const meta: SelectedImageMeta = {
      file,
      previewUrl,
      naturalWidth: null,
      naturalHeight: null,
    };
    setSelected(meta);

    const probe = new Image();
    probe.onload = () => {
      setSelected((current) =>
        current && current.previewUrl === previewUrl
          ? {
              ...current,
              naturalWidth: probe.naturalWidth,
              naturalHeight: probe.naturalHeight,
            }
          : current,
      );
    };
    probe.onerror = () => {
      // Keep file selectable so user sees clear error if they attempt analysis on a corrupt image.
      setErrorMessage(
        "Browser preview could not decode this file. It may be corrupted — try another JPG or PNG.",
      );
    };
    probe.src = previewUrl;
  };

  const handleClear = () => {
    releaseTempUrl(selected);
    setSelected(null);
    setErrorMessage(null);
    setSuccessMessage(null);
  };

  const handleAnalyze = async () => {
    if (!selected) return;
    setIsAnalyzing(true);
    setErrorMessage(null);
    setSuccessMessage(null);

    try {
      const prediction = await predictRoadDamage(selected.file);
      const annotatedImageUrl = resolveAssetUrl(prediction.annotated_image_url);
      committedUrlsRef.current.add(selected.previewUrl);

      const newRecord: InspectionRecord = {
        id:
          typeof crypto !== "undefined" && "randomUUID" in crypto
            ? crypto.randomUUID()
            : `${Date.now()}-${Math.random().toString(16).slice(2)}`,
        timestamp: new Date().toISOString(),
        fileSizeBytes: selected.file.size,
        originalPreviewUrl: selected.previewUrl,
        annotatedImageUrl,
        prediction,
      };

      addInspection(newRecord);
      setSuccessMessage(
        prediction.total_detections > 0
          ? `Analysis complete: ${prediction.total_detections} detection${prediction.total_detections === 1 ? "" : "s"} found (Priority: ${prediction.overall_priority}, Score: ${prediction.priority_score}/100).`
          : "Analysis complete: no road damage detected at the current threshold (0.25).",
      );
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : "Unexpected error occurred while running road damage detection.",
      );
    } finally {
      setIsAnalyzing(false);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-foreground">
            Road Inspection Workspace
          </h2>
          <p className="mt-0.5 text-sm text-muted-foreground">
            Upload a road photograph to run real YOLOv12s inference via the local FastAPI backend.
          </p>
        </div>
        {health?.model_available ? (
          <Badge variant="success">Ready on {health.device}</Badge>
        ) : connectionState === "offline" ? (
          <Badge variant="danger">Backend offline</Badge>
        ) : null}
      </div>

      {connectionState === "offline" ? (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-xl border border-destructive/35 bg-destructive/10 px-4 py-3 text-sm text-foreground"
        >
          <HugeiconsIcon
            icon={Alert02Icon}
            size={18}
            className="mt-0.5 shrink-0 text-destructive"
          />
          <div>
            <p className="font-medium">Cannot reach local FastAPI server</p>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Start the backend with{" "}
              <code className="font-mono text-foreground">
                .\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --app-dir backend
              </code>
              .
            </p>
          </div>
        </div>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle>Upload Road Photograph</CardTitle>
          <CardDescription>
            Supported formats: JPG, JPEG, PNG (max 15 MB). Uses default backend parameters:
            confidence 0.25, IoU 0.45, image size 640px.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <ImageDropzone
            selected={selected}
            isAnalyzing={isAnalyzing}
            onSelectFile={handleSelectFile}
            onClear={handleClear}
            onAnalyze={() => void handleAnalyze()}
            onValidationError={(msg) => {
              setSuccessMessage(null);
              setErrorMessage(msg);
            }}
          />

          {errorMessage ? (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-lg border border-destructive/35 bg-destructive/10 px-4 py-3 text-sm text-destructive"
            >
              <HugeiconsIcon icon={Alert02Icon} size={18} className="mt-0.5 shrink-0" />
              <span>{errorMessage}</span>
            </div>
          ) : null}

          {successMessage ? (
            <div
              role="status"
              className="flex items-start gap-2.5 rounded-lg border border-success/30 bg-success/10 px-4 py-3 text-sm text-success"
            >
              <HugeiconsIcon icon={CheckmarkCircle02Icon} size={18} className="mt-0.5 shrink-0" />
              <span>{successMessage}</span>
            </div>
          ) : null}
        </CardContent>
      </Card>

      {isAnalyzing ? (
        <div className="grid gap-4 lg:grid-cols-2" aria-busy="true">
          <Card>
            <CardHeader>
              <Skeleton className="h-4 w-40" />
              <Skeleton className="h-3 w-56" />
            </CardHeader>
            <CardContent>
              <Skeleton className="aspect-[4/3] w-full rounded-lg" />
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <Skeleton className="h-4 w-48" />
              <Skeleton className="h-3 w-64" />
            </CardHeader>
            <CardContent>
              <Skeleton className="aspect-[4/3] w-full rounded-lg" />
            </CardContent>
          </Card>
        </div>
      ) : activeRecord ? (
        <div className="flex flex-col gap-6">
          <ComparisonView
            key={activeRecord.id}
            imageName={activeRecord.prediction.image_name}
            imageWidth={activeRecord.prediction.image_width}
            imageHeight={activeRecord.prediction.image_height}
            originalUrl={activeRecord.originalPreviewUrl}
            annotatedUrl={activeRecord.annotatedImageUrl}
            totalDetections={activeRecord.prediction.total_detections}
          />

          <DetectionSummaryCard record={activeRecord} />

          {records.length > 1 ? (
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="flex items-center gap-2 text-sm">
                  <HugeiconsIcon icon={Clock01Icon} size={16} className="text-muted-foreground" />
                  Switch Session Inspection ({records.length})
                </CardTitle>
              </CardHeader>
              <CardContent className="flex flex-wrap gap-2">
                {records.map((rec) => {
                  const isActive = rec.id === activeRecord.id;
                  return (
                    <button
                      key={rec.id}
                      type="button"
                      onClick={() => selectRecord(rec.id)}
                      className={cn(
                        "flex items-center gap-2 rounded-lg border px-3 py-1.5 text-left text-xs transition-colors cursor-pointer",
                        isActive
                          ? "border-primary bg-primary/12 text-foreground"
                          : "border-border bg-background/50 text-muted-foreground hover:bg-secondary hover:text-foreground",
                      )}
                    >
                      <span className="max-w-[180px] truncate font-medium">
                        {rec.prediction.image_name}
                      </span>
                      <Badge variant={getPriorityBadgeVariant(rec.prediction.overall_priority)}>
                        {rec.prediction.total_detections}
                      </Badge>
                      <span className="hidden text-[11px] opacity-75 sm:inline">
                        {formatTimestamp(rec.timestamp)}
                      </span>
                    </button>
                  );
                })}
              </CardContent>
            </Card>
          ) : null}
        </div>
      ) : (
        <EmptyState
          icon={Image01Icon}
          title="Ready to analyze your first road image"
          description="Select or drop a JPG, JPEG, or PNG image above and click Analyze Road to view real bounding boxes, class predictions, and priority scoring."
        />
      )}
    </div>
  );
}
