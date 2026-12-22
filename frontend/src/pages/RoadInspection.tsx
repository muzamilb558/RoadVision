import { useCallback, useEffect, useRef, useState } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  Alert02Icon,
  CheckmarkCircle02Icon,
  Clock01Icon,
  CloudIcon,
  Globe02Icon,
  Image01Icon,
  LockIcon,
  RefreshIcon,
  TestTube01Icon,
} from "@hugeicons/core-free-icons";
import { CloudConsentDialog } from "@/components/inspection/CloudConsentDialog";
import { CloudResultsPanel } from "@/components/inspection/CloudResultsPanel";
import { ComparisonView } from "@/components/inspection/ComparisonView";
import { DetectionSummaryCard } from "@/components/inspection/DetectionSummaryCard";
import {
  ImageDropzone,
  type SelectedImageMeta,
} from "@/components/inspection/ImageDropzone";
import { ModeSelector } from "@/components/inspection/ModeSelector";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { useInspection } from "@/context/InspectionContext";
import {
  checkCloudStatus,
  predictRoadDamage,
  resolveAssetUrl,
  runCloudCloseUpScan,
} from "@/services/api";
import type {
  CloudInspectionView,
  CloudStatusResponse,
  InspectionMode,
  InspectionRecord,
} from "@/types/api";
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

  const [mode, setMode] = useState<InspectionMode>("standard");
  const [selected, setSelected] = useState<SelectedImageMeta | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Isolated experimental cloud state — NEVER merged into InspectionContext or local analytics.
  const [cloudStatus, setCloudStatus] = useState<CloudStatusResponse | null>(null);
  const [cloudStatusLoading, setCloudStatusLoading] = useState(false);
  const [cloudStatusError, setCloudStatusError] = useState<string | null>(null);
  const [consentOpen, setConsentOpen] = useState(false);
  const [cloudResult, setCloudResult] = useState<CloudInspectionView | null>(null);

  // Track blob URLs that were committed to either local session history or the active cloud result.
  const committedUrlsRef = useRef<Set<string>>(new Set());

  const releaseTempUrl = (meta: SelectedImageMeta | null) => {
    if (meta && !committedUrlsRef.current.has(meta.previewUrl)) {
      URL.revokeObjectURL(meta.previewUrl);
    }
  };

  const refreshCloudStatus = useCallback(async (signal?: AbortSignal) => {
    setCloudStatusLoading(true);
    setCloudStatusError(null);
    try {
      const status = await checkCloudStatus(signal);
      setCloudStatus(status);
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        return;
      }
      setCloudStatus(null);
      setCloudStatusError(
        err instanceof Error ? err.message : "Unable to check cloud configuration status.",
      );
    } finally {
      setCloudStatusLoading(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void refreshCloudStatus(controller.signal);
    return () => controller.abort();
  }, [refreshCloudStatus]);

  const handleModeChange = (nextMode: InspectionMode) => {
    if (nextMode === mode || isAnalyzing) return;
    setMode(nextMode);
    setConsentOpen(false);
    setErrorMessage(null);
    setSuccessMessage(null);
  };

  const handleSelectFile = (file: File) => {
    setErrorMessage(null);
    setSuccessMessage(null);
    setConsentOpen(false);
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
    setConsentOpen(false);
    setErrorMessage(null);
    setSuccessMessage(null);
  };

  const handleLocalAnalyze = async () => {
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

  const handleAnalyzeClick = () => {
    if (!selected) return;
    if (mode === "standard") {
      void handleLocalAnalyze();
      return;
    }
    // Experimental cloud mode ALWAYS requires explicit confirmation before any upload.
    setErrorMessage(null);
    setSuccessMessage(null);
    setConsentOpen(true);
  };

  const handleConfirmCloudUpload = async () => {
    if (!selected) return;
    setConsentOpen(false);
    setIsAnalyzing(true);
    setErrorMessage(null);
    setSuccessMessage(null);

    try {
      const response = await runCloudCloseUpScan(selected.file);
      const annotatedImageUrl = resolveAssetUrl(response.annotated_image_url);
      committedUrlsRef.current.add(selected.previewUrl);

      setCloudResult({
        id:
          typeof crypto !== "undefined" && "randomUUID" in crypto
            ? crypto.randomUUID()
            : `cloud-${Date.now()}-${Math.random().toString(16).slice(2)}`,
        timestamp: new Date().toISOString(),
        originalPreviewUrl: selected.previewUrl,
        annotatedImageUrl,
        response,
      });

      setSuccessMessage(
        response.total_detections > 0
          ? `Experimental cloud scan complete: ${response.total_detections} raw detection${response.total_detections === 1 ? "" : "s"} returned in ${(response.wall_time_ms / 1000).toFixed(2)}s (kept separate from local metrics).`
          : `Experimental cloud scan complete: 0 detections returned in ${(response.wall_time_ms / 1000).toFixed(2)}s.`,
      );
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : "Unexpected error occurred while contacting the experimental cloud endpoint.",
      );
    } finally {
      setIsAnalyzing(false);
    }
  };

  const isCloudMode = mode === "experimental_cloud";
  const selectedDimsLabel =
    selected?.naturalWidth && selected?.naturalHeight
      ? `${selected.naturalWidth} × ${selected.naturalHeight} px`
      : "Unknown dimensions";

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-foreground">
            Road Inspection Workspace
          </h2>
          <p className="mt-0.5 text-sm text-muted-foreground">
            {isCloudMode
              ? "Opt-in experimental close-up pothole scan via Roboflow Serverless Cloud API."
              : "Upload a road photograph to run real YOLOv12s inference via the local FastAPI backend."}
          </p>
        </div>
        {!isCloudMode ? (
          health?.model_available ? (
            <Badge variant="success">Ready on {health.device}</Badge>
          ) : connectionState === "offline" ? (
            <Badge variant="danger">Backend offline</Badge>
          ) : null
        ) : cloudStatus?.configured ? (
          <Badge variant="warning">Cloud Key Configured</Badge>
        ) : cloudStatus ? (
          <Badge variant="danger">ROBOFLOW_API_KEY Missing</Badge>
        ) : (
          <Badge variant="muted">Checking cloud config…</Badge>
        )}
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
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Select Inspection Mode</CardTitle>
          <CardDescription>
            Standard local inference is always the default. Models are never switched silently,
            images are never uploaded automatically, and local/cloud results are never merged.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ModeSelector
            mode={mode}
            onChange={handleModeChange}
            disabled={isAnalyzing}
            localModelAvailable={Boolean(health?.model_available)}
            localDevice={health?.device}
            cloudStatus={cloudStatus}
          />
        </CardContent>
      </Card>

      {isCloudMode ? (
        <Card className="border-warning/35 bg-warning/5">
          <CardHeader className="flex-col gap-3 pb-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0">
              <CardTitle className="flex flex-wrap items-center gap-2 text-sm">
                <HugeiconsIcon icon={TestTube01Icon} size={17} className="text-warning" />
                Experimental Cloud Model Notice
                <Badge variant="warning">Close-Up Domain Only</Badge>
              </CardTitle>
              <CardDescription className="mt-1 text-xs leading-relaxed">
                Uses <strong className="text-foreground">Road Damage DET</strong> (
                <code className="font-mono">
                  {cloudStatus?.model_id ?? "road-damage-det-us3xf/1"}
                </code>
                , {cloudStatus?.model_architecture ?? "YOLOv8n"}) via Roboflow Serverless Cloud.
              </CardDescription>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={cloudStatusLoading}
              onClick={() => void refreshCloudStatus()}
            >
              <HugeiconsIcon
                icon={RefreshIcon}
                size={14}
                className={cloudStatusLoading ? "animate-spin" : undefined}
              />
              Refresh Status
            </Button>
          </CardHeader>
          <CardContent className="flex flex-col gap-3 text-xs">
            <div className="grid gap-2.5 sm:grid-cols-2">
              <div className="flex items-start gap-2 rounded-lg border border-border bg-background/60 p-3">
                <HugeiconsIcon
                  icon={Globe02Icon}
                  size={15}
                  className="mt-0.5 shrink-0 text-warning"
                />
                <span className="text-muted-foreground">
                  <strong className="text-foreground">External processing:</strong> Selected images
                  leave this device and are sent to Roboflow only after you confirm upload.
                </span>
              </div>
              <div className="flex items-start gap-2 rounded-lg border border-border bg-background/60 p-3">
                <HugeiconsIcon icon={LockIcon} size={15} className="mt-0.5 shrink-0 text-info" />
                <span className="text-muted-foreground">
                  <strong className="text-foreground">API status:</strong>{" "}
                  {cloudStatusError
                    ? cloudStatusError
                    : cloudStatus?.configured
                      ? "Server-side ROBOFLOW_API_KEY detected (value never exposed)."
                      : cloudStatus
                        ? "ROBOFLOW_API_KEY is missing in backend .env. Rotate any exposed key before enabling live scans."
                        : "Checking backend configuration…"}
                </span>
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <p className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
                Supported Original Cloud Classes (7)
              </p>
              <div className="flex flex-wrap gap-1.5">
                {(
                  cloudStatus?.supported_classes ?? [
                    "pothole",
                    "alligator cracking",
                    "edge cracking",
                    "longitudinal cracking",
                    "patching",
                    "rutting",
                    "transverse cracking",
                  ]
                ).map((cls) => (
                  <Badge key={cls} variant="secondary" className="font-mono text-[11px]">
                    {cls}
                  </Badge>
                ))}
              </div>
            </div>

            <p className="text-[11px] leading-relaxed text-muted-foreground">
              Validation caveat: close-up pothole detection succeeded on{" "}
              <strong className="text-foreground">one independent example</strong> (
              <code className="font-mono">pothole_kyiv_cc0.jpg</code>) alongside a likely
              false-positive <code className="font-mono">patching</code> region, and returned zero
              detections on four RDD2022 dashcam photos. Typical API latency is 1.45–3.02 seconds.
            </p>
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle>
            {isCloudMode ? "Upload Close-Up Road Photograph" : "Upload Road Photograph"}
          </CardTitle>
          <CardDescription>
            {isCloudMode
              ? "Supported formats: JPG, JPEG, PNG (max 15 MB). Defaults: confidence 0.25, IoU 0.45. Confirmation dialog appears before any external upload."
              : "Supported formats: JPG, JPEG, PNG (max 15 MB). Uses default backend parameters: confidence 0.25, IoU 0.45, image size 640px."}
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <ImageDropzone
            selected={selected}
            isAnalyzing={isAnalyzing}
            onSelectFile={handleSelectFile}
            onClear={handleClear}
            onAnalyze={handleAnalyzeClick}
            onValidationError={(msg) => {
              setSuccessMessage(null);
              setErrorMessage(msg);
            }}
            isCloudMode={isCloudMode}
            analyzeDisabled={isCloudMode && cloudStatus !== null && !cloudStatus.configured}
            analyzeLabel={isCloudMode ? "Run Experimental Cloud Scan" : "Analyze Road"}
            analyzingLabel={
              isCloudMode ? "Calling Roboflow Cloud API…" : "Analyzing with YOLOv12s…"
            }
            dropzoneHint={
              isCloudMode
                ? "Accepts JPG, JPEG, or PNG images up to 15 MB. Best suited for close-up ground-level pothole photographs; nothing is uploaded until you confirm."
                : "Accepts JPG, JPEG, or PNG images up to 15 MB. Forward-facing street or dashcam views yield the strongest detection accuracy."
            }
          />

          {isCloudMode && cloudStatus !== null && !cloudStatus.configured ? (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-lg border border-warning/35 bg-warning/10 px-4 py-3 text-xs text-foreground"
            >
              <HugeiconsIcon icon={Alert02Icon} size={16} className="mt-0.5 shrink-0 text-warning" />
              <span>
                Experimental cloud mode is disabled because{" "}
                <code className="font-mono">ROBOFLOW_API_KEY</code> is not set in the backend
                environment. Switch back to <strong>Standard Road Inspection</strong> for offline
                local inference.
              </span>
            </div>
          ) : null}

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
      ) : isCloudMode ? (
        cloudResult ? (
          <CloudResultsPanel result={cloudResult} />
        ) : (
          <EmptyState
            icon={CloudIcon}
            title="No experimental cloud scan run yet"
            description="Select a close-up pothole photograph above and click Run Experimental Cloud Scan. You will be asked to confirm external upload before any request is sent."
          />
        )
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

      <CloudConsentDialog
        open={consentOpen}
        fileName={selected?.file.name ?? ""}
        fileSizeBytes={selected?.file.size ?? 0}
        dimensionsLabel={selectedDimsLabel}
        modelId={cloudStatus?.model_id ?? "road-damage-det-us3xf/1"}
        providerName={cloudStatus?.provider_name ?? "Roboflow Serverless Cloud API"}
        onCancel={() => setConsentOpen(false)}
        onConfirm={() => void handleConfirmCloudUpload()}
      />
    </div>
  );
}
