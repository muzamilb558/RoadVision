import { useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Link } from "react-router-dom";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  Alert02Icon,
  ArrowDown01Icon,
  ArrowRight01Icon,
  ArrowUp01Icon,
  CheckmarkCircle02Icon,
  Clock01Icon,
  Globe02Icon,
  LockIcon,
  RefreshIcon,
} from "@hugeicons/core-free-icons";
import { CloudConsentDialog } from "@/components/inspection/CloudConsentDialog";
import { CloudResultsPanel } from "@/components/inspection/CloudResultsPanel";
import { ComparisonView } from "@/components/inspection/ComparisonView";
import { DetectionSummaryCard } from "@/components/inspection/DetectionSummaryCard";
import { fromLocalDetections } from "@/components/inspection/InteractiveBboxImage";
import {
  ImageDropzone,
  type SelectedImageMeta,
} from "@/components/inspection/ImageDropzone";
import { ModeSelector } from "@/components/inspection/ModeSelector";
import { EASE_OUT } from "@/components/motion/MotionPrimitives";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/components/ui/ToastProvider";
import { useInspection } from "@/context/InspectionContext";
import {
  predictRoadDamage,
  resolveAssetUrl,
  runCloudCloseUpScan,
} from "@/services/api";
import type {
  CloudPredictionResponse,
  InspectionMode,
  PredictionResponse,
} from "@/types/api";
import {
  formatShortDate,
  formatShortFilename,
  getPriorityBadgeVariant,
} from "@/utils/formatting";

interface LocalView {
  id: string;
  originalUrl: string;
  annotatedUrl: string;
  prediction: PredictionResponse;
}

interface CloudView {
  id: string;
  timestamp: string;
  originalUrl: string;
  annotatedUrl: string;
  response: CloudPredictionResponse;
}

export function RoadInspection() {
  const {
    inspections,
    refreshAll,
    cloudStatus,
    cloudStatusLoading,
    cloudStatusError,
    refreshCloudStatus,
    healthState: { connectionState, health },
  } = useInspection();
  const { toast } = useToast();
  const prefersReduced = useReducedMotion();

  const [mode, setMode] = useState<InspectionMode>("standard");
  const [selected, setSelected] = useState<SelectedImageMeta | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [consentOpen, setConsentOpen] = useState(false);
  const [cloudDetailsOpen, setCloudDetailsOpen] = useState(false);

  const [localResult, setLocalResult] = useState<LocalView | null>(null);
  const [cloudResult, setCloudResult] = useState<CloudView | null>(null);
  const [localHoveredId, setLocalHoveredId] = useState<string | null>(null);
  const [localActiveId, setLocalActiveId] = useState<string | null>(null);

  const committedUrlsRef = useRef<Set<string>>(new Set());

  const releaseTempUrl = (meta: SelectedImageMeta | null) => {
    if (meta && !committedUrlsRef.current.has(meta.previewUrl)) {
      URL.revokeObjectURL(meta.previewUrl);
    }
  };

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
          ? { ...current, naturalWidth: probe.naturalWidth, naturalHeight: probe.naturalHeight }
          : current,
      );
    };
    probe.onerror = () => {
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
      const originalUrl = prediction.original_image_url
        ? resolveAssetUrl(prediction.original_image_url)
        : selected.previewUrl;
      const annotatedUrl = resolveAssetUrl(
        prediction.persistent_annotated_image_url ?? prediction.annotated_image_url,
      );
      committedUrlsRef.current.add(selected.previewUrl);

      setLocalResult({
        id: prediction.inspection_id ?? `${Date.now()}`,
        originalUrl,
        annotatedUrl,
        prediction,
      });

      await refreshAll();
      const msg =
        prediction.total_detections > 0
          ? `Saved local inspection: ${prediction.total_detections} detection${prediction.total_detections === 1 ? "" : "s"} (Priority: ${prediction.overall_priority}, Score: ${prediction.priority_score}/100).`
          : "Saved local inspection: no road damage detected at threshold 0.25.";
      setSuccessMessage(msg);
      toast({
        title: "Local inspection saved",
        description:
          prediction.total_detections > 0
            ? `${prediction.total_detections} detection${prediction.total_detections === 1 ? "" : "s"} · ${prediction.overall_priority} (${prediction.priority_score}/100)`
            : "No road damage detected at threshold 0.25.",
        variant: "success",
      });
    } catch (err) {
      const errMsg =
        err instanceof Error
          ? err.message
          : "Unexpected error occurred while running road damage detection.";
      setErrorMessage(errMsg);
      toast({ title: "Inspection failed", description: errMsg, variant: "error" });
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
    setErrorMessage(null);
    setSuccessMessage(null);
    setConsentOpen(true);
  };

  const handleConfirmCloudUpload = async () => {
    if (!selected) return;
    const consentTimestamp = new Date().toISOString();
    setConsentOpen(false);
    setIsAnalyzing(true);
    setErrorMessage(null);
    setSuccessMessage(null);

    try {
      const response = await runCloudCloseUpScan(selected.file, { consentTimestamp });
      const originalUrl = response.original_image_url
        ? resolveAssetUrl(response.original_image_url)
        : selected.previewUrl;
      const annotatedUrl = resolveAssetUrl(
        response.persistent_annotated_image_url ?? response.annotated_image_url,
      );
      committedUrlsRef.current.add(selected.previewUrl);

      setCloudResult({
        id: response.inspection_id ?? `cloud-${Date.now()}`,
        timestamp: response.cloud_consent_timestamp ?? consentTimestamp,
        originalUrl,
        annotatedUrl,
        response,
      });

      await refreshAll();
      const cloudMsg = `Saved experimental cloud inspection: ${response.total_detections} raw detection${response.total_detections === 1 ? "" : "s"} in ${(response.wall_time_ms / 1000).toFixed(2)}s (Severity Not Assessed).`;
      setSuccessMessage(cloudMsg);
      toast({
        title: "Cloud inspection saved",
        description: `${response.total_detections} raw detection${response.total_detections === 1 ? "" : "s"} · Not assessed`,
        variant: "success",
      });
    } catch (err) {
      const errMsg =
        err instanceof Error
          ? err.message
          : "Unexpected error occurred while contacting the experimental cloud endpoint.";
      setErrorMessage(errMsg);
      toast({ title: "Cloud scan failed", description: errMsg, variant: "error" });
    } finally {
      setIsAnalyzing(false);
    }
  };

  const isCloudMode = mode === "experimental_cloud";
  const selectedDimsLabel =
    selected?.naturalWidth && selected?.naturalHeight
      ? `${selected.naturalWidth} × ${selected.naturalHeight} px`
      : "Unknown dimensions";
  const recentHistory = inspections.slice(0, 6);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            Road Inspection
          </h1>
          <p className="mt-0.5 text-sm text-muted-foreground">
            {isCloudMode
              ? "Optional external scan for close-up potholes — results stay not assessed."
              : "Upload a road photo to detect damage locally on this computer."}
          </p>
        </div>
        {!isCloudMode ? (
          health?.model_available ? (
            <Badge variant="success" className="shrink-0">Local ready</Badge>
          ) : connectionState === "offline" ? (
            <Badge variant="danger" className="shrink-0">Backend offline</Badge>
          ) : null
        ) : cloudStatus?.configured ? (
          <Badge variant="sage" className="shrink-0">Cloud ready</Badge>
        ) : cloudStatus ? (
          <Badge variant="danger" className="shrink-0">Cloud unavailable</Badge>
        ) : (
          <Badge variant="muted" className="shrink-0">Checking cloud…</Badge>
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
            className="mt-0.5 shrink-0 text-destructive-text"
          />
          <div>
            <p className="font-medium">Cannot reach local backend</p>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Start the FastAPI backend server to run inspections or load saved history.
            </p>
          </div>
        </div>
      ) : null}

      <section aria-label="Choose inspection mode">
        <ModeSelector
          mode={mode}
          onChange={handleModeChange}
          disabled={isAnalyzing}
          localModelAvailable={Boolean(health?.model_available)}
          localDevice={health?.device}
          cloudStatus={cloudStatus}
        />
      </section>

      {isCloudMode ? (
        <div className="rounded-xl border border-sage/45 bg-sage/8 px-4 py-3 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="flex min-w-0 items-start gap-2 text-foreground">
              <HugeiconsIcon
                icon={Globe02Icon}
                size={15}
                className="mt-0.5 shrink-0 text-warning-text"
              />
              <span>
                Your photo is sent to an <strong>external service</strong> only after you confirm.
                Results are saved as <strong>Not assessed</strong>.
              </span>
            </p>
            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                aria-expanded={cloudDetailsOpen}
                aria-controls="cloud-notice-details"
                onClick={() => setCloudDetailsOpen((prev) => !prev)}
                className="inline-flex min-h-[28px] items-center gap-1 rounded-md border border-border bg-card px-2.5 text-xs font-medium text-foreground transition-colors hover:bg-secondary cursor-pointer"
              >
                Details
                <HugeiconsIcon
                  icon={cloudDetailsOpen ? ArrowUp01Icon : ArrowDown01Icon}
                  size={13}
                />
              </button>
            </div>
          </div>

          <AnimatePresence initial={false}>
            {cloudDetailsOpen ? (
              <motion.div
                key="cloud-details-panel"
                id="cloud-notice-details"
                initial={prefersReduced ? false : { opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                exit={prefersReduced ? { opacity: 0 } : { opacity: 0, height: 0 }}
                transition={{ duration: prefersReduced ? 0 : 0.22, ease: EASE_OUT }}
                className="overflow-hidden"
              >
                <div className="mt-3 flex flex-col gap-3 border-t border-border/70 pt-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="flex items-start gap-2 text-muted-foreground">
                      <HugeiconsIcon icon={LockIcon} size={14} className="mt-0.5 shrink-0 text-sage-text" />
                      <span>
                        <strong className="text-foreground">Connection status:</strong>{" "}
                        {cloudStatusError
                          ? cloudStatusError
                          : cloudStatus?.configured
                            ? "Configured on server (credentials stay hidden)."
                            : cloudStatus
                              ? "External scan service is not configured on the backend."
                              : "Checking connection…"}
                      </span>
                    </p>
                    <div className="flex items-center gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={cloudStatusLoading}
                        onClick={() => void refreshCloudStatus()}
                      >
                        <HugeiconsIcon
                          icon={RefreshIcon}
                          size={13}
                          className={cloudStatusLoading ? "animate-spin" : undefined}
                        />
                        Refresh
                      </Button>
                      <Link
                        to="/model"
                        className="text-xs font-medium text-primary-text hover:underline"
                      >
                        Model specs &amp; limits
                      </Link>
                    </div>
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <p className="text-[11px] font-medium text-muted-foreground">
                      Labels this scan can return (read-only reference):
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
                        <span
                          key={cls}
                          className="inline-block cursor-default rounded-sm bg-secondary/70 px-2 py-0.5 font-mono text-[11px] text-muted-foreground select-text"
                        >
                          {cls}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              </motion.div>
            ) : null}
          </AnimatePresence>
        </div>
      ) : null}

      <Card>
        <CardHeader className="pb-3 pt-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <CardTitle>
              {isCloudMode ? "Upload close-up photo" : "Upload road photo"}
            </CardTitle>
            <Link
              to="/model"
              className="text-xs text-muted-foreground hover:text-primary-text hover:underline"
            >
              View model settings
            </Link>
          </div>
          <CardDescription>
            {isCloudMode
              ? "JPG, JPEG, or PNG up to 15 MB. You will confirm before any external upload."
              : "JPG, JPEG, or PNG up to 15 MB. Saved automatically to inspection history."}
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-3 pb-4">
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
            analyzeLabel={isCloudMode ? "Run close-up cloud scan" : "Analyze road"}
            analyzingLabel={
              isCloudMode ? "Running cloud scan…" : "Analyzing road…"
            }
            dropzoneHint={
              isCloudMode
                ? "Close-up pothole photos work best. Nothing leaves this computer until you confirm."
                : "Street or dashcam views work best. Photos stay strictly on this computer."
            }
          />

          {errorMessage ? (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-lg border border-destructive/35 bg-destructive/10 px-4 py-3 text-sm text-destructive-text"
            >
              <HugeiconsIcon icon={Alert02Icon} size={18} className="mt-0.5 shrink-0" />
              <span>{errorMessage}</span>
            </div>
          ) : null}

          {successMessage ? (
            <div
              role="status"
              className="flex items-start gap-2.5 rounded-lg border border-success/30 bg-success/10 px-4 py-3 text-sm text-success-text"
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
          <CloudResultsPanel
            id={cloudResult.id}
            timestamp={cloudResult.timestamp}
            originalPreviewUrl={cloudResult.originalUrl}
            annotatedImageUrl={cloudResult.annotatedUrl}
            response={cloudResult.response}
          />
        ) : null
      ) : localResult ? (
        <div className="flex flex-col gap-6">
          <ComparisonView
            key={localResult.id}
            imageName={localResult.prediction.image_name}
            imageWidth={localResult.prediction.image_width}
            imageHeight={localResult.prediction.image_height}
            originalUrl={localResult.originalUrl}
            annotatedUrl={localResult.annotatedUrl}
            totalDetections={localResult.prediction.total_detections}
            detections={fromLocalDetections(localResult.prediction.detections)}
            activeDetectionId={localActiveId}
            hoveredDetectionId={localHoveredId}
            onHoverDetection={setLocalHoveredId}
            onSelectDetection={setLocalActiveId}
          />
          <DetectionSummaryCard prediction={localResult.prediction} />
        </div>
      ) : null}

      {recentHistory.length > 0 ? (
        <Card>
          <CardHeader className="flex-row items-center justify-between gap-2 pb-3 pt-4">
            <div className="min-w-0">
              <CardTitle className="flex items-center gap-2 text-sm">
                <HugeiconsIcon icon={Clock01Icon} size={16} className="text-muted-foreground" />
                Recent inspections ({inspections.length})
              </CardTitle>
              <CardDescription className="text-xs">
                Click any item to open its saved report.
              </CardDescription>
            </div>
            <Button asChild variant="ghost" size="sm" className="shrink-0">
              <Link to="/reports">
                View all reports
                <HugeiconsIcon icon={ArrowRight01Icon} size={14} />
              </Link>
            </Button>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-2 pb-4">
            {recentHistory.map((rec) => {
              const isCloud = rec.inspection_mode === "experimental_cloud";
              return (
                <Link
                  key={rec.id}
                  to={`/inspections/${rec.id}`}
                  title={rec.original_filename}
                  className="inline-flex min-h-[34px] items-center gap-2 rounded-lg border border-border bg-background/50 px-3 py-1.5 text-xs transition-colors hover:bg-secondary hover:text-foreground"
                >
                  <span className="max-w-[140px] truncate font-medium text-foreground">
                    {formatShortFilename(rec.original_filename, 18)}
                  </span>
                  <Badge
                    variant={
                      isCloud
                        ? "sage"
                        : getPriorityBadgeVariant(
                            (rec.priority_label ?? "None") as
                              | "None"
                              | "Informational"
                              | "Low"
                              | "Medium"
                              | "High",
                          )
                    }
                  >
                    {isCloud ? `Cloud · ${rec.total_detections}` : `Local · ${rec.total_detections}`}
                  </Badge>
                  <span className="hidden text-[11px] text-muted-foreground sm:inline">
                    {formatShortDate(rec.created_at)}
                  </span>
                </Link>
              );
            })}
          </CardContent>
        </Card>
      ) : null}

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
