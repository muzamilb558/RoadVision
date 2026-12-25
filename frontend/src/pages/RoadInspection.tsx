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
  Location01Icon,
  LockIcon,
  RefreshIcon,
  SlidersHorizontalIcon,
} from "@hugeicons/core-free-icons";
import {
  BatchUploadPanel,
  type BatchQueueItem,
} from "@/components/inspection/BatchUploadPanel";
import { CloudConsentDialog } from "@/components/inspection/CloudConsentDialog";
import { CloudResultsPanel } from "@/components/inspection/CloudResultsPanel";
import { CompareResultsPanel } from "@/components/inspection/CompareResultsPanel";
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
  compareRoadDamage,
  predictRoadDamage,
  resolveAssetUrl,
  runCloudCloseUpScan,
} from "@/services/api";
import type {
  CloudPredictionResponse,
  CompareResponse,
  InspectionUiMode,
  LocalModelVariant,
  OverallPriority,
  PredictionResponse,
} from "@/types/api";
import {
  formatShortDate,
  formatShortFilename,
  getModeBadgeLabel,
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

interface CompareViewState {
  id: string;
  originalUrl: string;
  comparison: CompareResponse;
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

  const [mode, setMode] = useState<InspectionUiMode>("v1_dashcam");
  const [selected, setSelected] = useState<SelectedImageMeta | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [consentOpen, setConsentOpen] = useState(false);
  const [cloudDetailsOpen, setCloudDetailsOpen] = useState(false);

  // Collapsible inspection settings bar (collapsed by default for above-the-fold dropzone).
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [confThreshold, setConfThreshold] = useState(0.25);
  const [locationName, setLocationName] = useState("");
  const [latitudeInput, setLatitudeInput] = useState("");
  const [longitudeInput, setLongitudeInput] = useState("");

  // Results state.
  const [localResult, setLocalResult] = useState<LocalView | null>(null);
  const [cloudResult, setCloudResult] = useState<CloudView | null>(null);
  const [compareResult, setCompareResult] = useState<CompareViewState | null>(null);
  const [savingVariant, setSavingVariant] = useState<LocalModelVariant | null>(null);

  // Batch street survey queue.
  const [batchItems, setBatchItems] = useState<BatchQueueItem[]>([]);
  const [batchRunning, setBatchRunning] = useState(false);
  const [batchComplete, setBatchComplete] = useState(false);

  const [localHoveredId, setLocalHoveredId] = useState<string | null>(null);
  const [localActiveId, setLocalActiveId] = useState<string | null>(null);

  const committedUrlsRef = useRef<Set<string>>(new Set());
  const batchSeqRef = useRef(0);

  const v1Ready = Boolean(health?.models?.v1_dashcam?.ready ?? health?.model_available);
  const v2Ready = Boolean(health?.models?.v2_closeup?.ready);
  const isCloudMode = mode === "experimental_cloud";
  const isCompareMode = mode === "compare";
  const isLocalSingleMode = mode === "v1_dashcam" || mode === "v2_closeup";
  const busy = isAnalyzing || batchRunning || savingVariant !== null;

  const releaseTempUrl = (url: string | undefined) => {
    if (url && !committedUrlsRef.current.has(url)) {
      URL.revokeObjectURL(url);
    }
  };

  const clearBatchQueue = () => {
    setBatchItems((prev) => {
      for (const item of prev) releaseTempUrl(item.previewUrl);
      return [];
    });
    setBatchComplete(false);
  };

  const parseLocationPayload = (): {
    ok: boolean;
    error?: string;
    location_name?: string;
    latitude?: number;
    longitude?: number;
  } => {
    const trimmedName = locationName.trim();
    const latStr = latitudeInput.trim();
    const lonStr = longitudeInput.trim();
    if ((latStr && !lonStr) || (!latStr && lonStr)) {
      return { ok: false, error: "Enter both latitude and longitude, or leave both blank for EXIF GPS." };
    }
    let lat: number | undefined;
    let lon: number | undefined;
    if (latStr && lonStr) {
      lat = Number(latStr);
      lon = Number(lonStr);
      if (!Number.isFinite(lat) || lat < -90 || lat > 90) {
        return { ok: false, error: "Latitude must be a number between -90 and 90." };
      }
      if (!Number.isFinite(lon) || lon < -180 || lon > 180) {
        return { ok: false, error: "Longitude must be a number between -180 and 180." };
      }
    }
    return {
      ok: true,
      location_name: trimmedName ? trimmedName.slice(0, 120) : undefined,
      latitude: lat,
      longitude: lon,
    };
  };

  const handleModeChange = (nextMode: InspectionUiMode) => {
    if (nextMode === mode || busy) return;
    setMode(nextMode);
    setConsentOpen(false);
    setErrorMessage(null);
    setSuccessMessage(null);
    if (nextMode === "compare" || nextMode === "experimental_cloud") {
      clearBatchQueue();
    }
  };

  const handleSelectFile = (file: File) => {
    setErrorMessage(null);
    setSuccessMessage(null);
    setConsentOpen(false);
    clearBatchQueue();
    releaseTempUrl(selected?.previewUrl);

    const previewUrl = URL.createObjectURL(file);
    setSelected({ file, previewUrl, naturalWidth: null, naturalHeight: null });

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

  const handleSelectMultiple = (files: File[]) => {
    setErrorMessage(null);
    setSuccessMessage(null);
    setConsentOpen(false);
    releaseTempUrl(selected?.previewUrl);
    setSelected(null);
    setLocalResult(null);
    setCompareResult(null);
    clearBatchQueue();

    const queued: BatchQueueItem[] = files.map((file) => {
      batchSeqRef.current += 1;
      return {
        key: `batch-${batchSeqRef.current}`,
        file,
        previewUrl: URL.createObjectURL(file),
        status: "queued",
      };
    });
    setBatchItems(queued);
    setBatchComplete(false);
  };

  const handleClear = () => {
    releaseTempUrl(selected?.previewUrl);
    setSelected(null);
    setConsentOpen(false);
    setErrorMessage(null);
    setSuccessMessage(null);
  };

  const handleLocalAnalyze = async (variant: LocalModelVariant) => {
    if (!selected) return;
    const loc = parseLocationPayload();
    if (!loc.ok) {
      setSettingsOpen(true);
      setErrorMessage(loc.error ?? "Invalid location coordinates.");
      return;
    }

    setIsAnalyzing(true);
    setErrorMessage(null);
    setSuccessMessage(null);

    try {
      const prediction = await predictRoadDamage(selected.file, {
        model_variant: variant,
        conf: confThreshold,
        location_name: loc.location_name,
        latitude: loc.latitude,
        longitude: loc.longitude,
      });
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
      const shortTag = variant === "v2_closeup" ? "Local · v2" : "Local · v1";
      const msg =
        prediction.total_detections > 0
          ? `Saved ${shortTag} inspection: ${prediction.total_detections} detection${prediction.total_detections === 1 ? "" : "s"} (Priority: ${prediction.overall_priority}, Score: ${prediction.priority_score}/100).`
          : `Saved ${shortTag} inspection: no road damage detected at conf ${confThreshold.toFixed(2)}.`;
      setSuccessMessage(msg);
      toast({
        title: `${shortTag} inspection saved`,
        description:
          prediction.total_detections > 0
            ? `${prediction.total_detections} box${prediction.total_detections === 1 ? "" : "es"} · ${prediction.overall_priority} (${prediction.priority_score}/100)`
            : `No road damage detected at conf ${confThreshold.toFixed(2)}.`,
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

  const handleCompareAnalyze = async () => {
    if (!selected) return;
    setIsAnalyzing(true);
    setErrorMessage(null);
    setSuccessMessage(null);

    try {
      const comparison = await compareRoadDamage(selected.file, { conf: confThreshold });
      committedUrlsRef.current.add(selected.previewUrl);
      setCompareResult({
        id: `cmp-${Date.now()}`,
        originalUrl: selected.previewUrl,
        comparison,
      });
      const v1Count = comparison.results.v1_dashcam?.total_detections ?? 0;
      const v2Count = comparison.results.v2_closeup?.total_detections ?? 0;
      setSuccessMessage(
        `Offline A/B comparison complete in ${comparison.total_wall_time_ms.toFixed(1)} ms (v1: ${v1Count}, v2: ${v2Count} detections). Nothing saved yet.`,
      );
      toast({
        title: "Comparison ready",
        description: `v1: ${v1Count} · v2: ${v2Count} detections (${comparison.total_wall_time_ms.toFixed(0)} ms)`,
        variant: "info",
      });
    } catch (err) {
      const errMsg =
        err instanceof Error ? err.message : "Failed to compare local v1 and v2 models.";
      setErrorMessage(errMsg);
      toast({ title: "Comparison failed", description: errMsg, variant: "error" });
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleSaveComparedVariant = async (variant: LocalModelVariant) => {
    if (!selected) return;
    const loc = parseLocationPayload();
    if (!loc.ok) {
      setSettingsOpen(true);
      setErrorMessage(loc.error ?? "Invalid location coordinates.");
      return;
    }

    setSavingVariant(variant);
    setErrorMessage(null);
    try {
      const prediction = await predictRoadDamage(selected.file, {
        model_variant: variant,
        conf: confThreshold,
        location_name: loc.location_name,
        latitude: loc.latitude,
        longitude: loc.longitude,
      });
      await refreshAll();
      const shortTag = variant === "v2_closeup" ? "Local · v2" : "Local · v1";
      setSuccessMessage(
        `Saved ${shortTag} inspection (${prediction.total_detections} box${prediction.total_detections === 1 ? "" : "es"}, ${prediction.overall_priority} · ${prediction.priority_score}/100).`,
      );
      toast({
        title: `Saved ${shortTag} inspection`,
        description: `${prediction.original_image_url ? "Stored in SQLite history" : prediction.image_name} · Score ${prediction.priority_score}/100`,
        variant: "success",
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to save inspection.";
      setErrorMessage(msg);
      toast({ title: "Save failed", description: msg, variant: "error" });
    } finally {
      setSavingVariant(null);
    }
  };

  const handleRunBatchSurvey = async () => {
    if (!isLocalSingleMode || batchItems.length === 0 || batchRunning) return;
    const loc = parseLocationPayload();
    if (!loc.ok) {
      setSettingsOpen(true);
      setErrorMessage(loc.error ?? "Invalid location coordinates.");
      return;
    }

    setBatchRunning(true);
    setBatchComplete(false);
    setErrorMessage(null);
    setSuccessMessage(null);
    let okCount = 0;
    let failCount = 0;

    for (const item of batchItems) {
      setBatchItems((prev) =>
        prev.map((row) => (row.key === item.key ? { ...row, status: "scanning", error: undefined } : row)),
      );
      try {
        const prediction = await predictRoadDamage(item.file, {
          model_variant: mode,
          conf: confThreshold,
          location_name: loc.location_name,
          latitude: loc.latitude,
          longitude: loc.longitude,
        });
        committedUrlsRef.current.add(item.previewUrl);
        okCount += 1;
        setBatchItems((prev) =>
          prev.map((row) =>
            row.key === item.key ? { ...row, status: "done", prediction } : row,
          ),
        );
      } catch (err) {
        failCount += 1;
        const msg = err instanceof Error ? err.message : "Scan failed";
        setBatchItems((prev) =>
          prev.map((row) =>
            row.key === item.key ? { ...row, status: "failed", error: msg } : row,
          ),
        );
      }
    }

    await refreshAll();
    setBatchRunning(false);
    setBatchComplete(true);
    const shortTag = mode === "v2_closeup" ? "Local · v2" : "Local · v1";
    const summaryMsg = `Batch survey complete (${shortTag}): ${okCount} saved${failCount > 0 ? `, ${failCount} failed` : ""}.`;
    setSuccessMessage(summaryMsg);
    toast({
      title: "Batch survey finished",
      description: `${okCount} saved${failCount > 0 ? ` · ${failCount} failed` : ""} via ${shortTag}`,
      variant: failCount > 0 ? "warning" : "success",
    });
  };

  const handleAnalyzeClick = () => {
    if (!selected) return;
    if (mode === "v1_dashcam" || mode === "v2_closeup") {
      void handleLocalAnalyze(mode);
      return;
    }
    if (mode === "compare") {
      void handleCompareAnalyze();
      return;
    }
    setErrorMessage(null);
    setSuccessMessage(null);
    setConsentOpen(true);
  };

  const handleConfirmCloudUpload = async () => {
    if (!selected) return;
    const loc = parseLocationPayload();
    if (!loc.ok) {
      setConsentOpen(false);
      setSettingsOpen(true);
      setErrorMessage(loc.error ?? "Invalid location coordinates.");
      return;
    }

    const consentTimestamp = new Date().toISOString();
    setConsentOpen(false);
    setIsAnalyzing(true);
    setErrorMessage(null);
    setSuccessMessage(null);

    try {
      const response = await runCloudCloseUpScan(selected.file, {
        consentTimestamp,
        conf: confThreshold,
        location_name: loc.location_name,
        latitude: loc.latitude,
        longitude: loc.longitude,
      });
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
      setSuccessMessage(
        `Saved experimental cloud inspection: ${response.total_detections} raw detection${response.total_detections === 1 ? "" : "s"} in ${(response.wall_time_ms / 1000).toFixed(2)}s (Severity Not Assessed).`,
      );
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

  const selectedDimsLabel =
    selected?.naturalWidth && selected?.naturalHeight
      ? `${selected.naturalWidth} × ${selected.naturalHeight} px`
      : "Unknown dimensions";
  const recentHistory = inspections.slice(0, 6);

  const locationSummaryText = locationName.trim()
    ? locationName.trim().slice(0, 26)
    : latitudeInput.trim() && longitudeInput.trim()
      ? `${latitudeInput.trim()}, ${longitudeInput.trim()}`
      : "Auto EXIF";

  const activeModelTitle =
    mode === "v2_closeup"
      ? "YOLO11s RoadVision v2 (Local · v2)"
      : "YOLOv12s RDD2022 (Local · v1)";

  const analyzeLabel = isCloudMode
    ? "Run close-up cloud scan"
    : isCompareMode
      ? "Compare v1 vs v2 offline"
      : mode === "v2_closeup"
        ? "Analyze with YOLO11s v2"
        : "Analyze road";

  const analyzingLabel = isCloudMode
    ? "Running cloud scan…"
    : isCompareMode
      ? "Comparing both models…"
      : "Analyzing road…";

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            Road Inspection
          </h1>
          <p className="mt-0.5 text-sm text-muted-foreground">
            {isCloudMode
              ? "Optional external scan for close-up potholes — results stay not assessed."
              : isCompareMode
                ? "Stateless side-by-side comparison of YOLOv12s (v1) and YOLO11s (v2)."
                : mode === "v2_closeup"
                  ? "Offline close-up pothole specialist — scored with severity v2."
                  : "Upload one or more road photos to detect damage locally on this computer."}
          </p>
        </div>
        {!isCloudMode ? (
          v1Ready && v2Ready ? (
            <Badge variant="success" className="shrink-0">v1 + v2 ready</Badge>
          ) : v1Ready || v2Ready ? (
            <Badge variant="warning" className="shrink-0">Partial local ready</Badge>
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
          className="flex items-start gap-3 rounded-xl border border-destructive/35 bg-destructive/10 px-4 py-2.5 text-sm text-foreground"
        >
          <HugeiconsIcon
            icon={Alert02Icon}
            size={18}
            className="mt-0.5 shrink-0 text-destructive-text"
          />
          <div>
            <p className="font-medium">Cannot reach local backend</p>
            <p className="text-xs text-muted-foreground">
              Start the FastAPI backend server to run inspections or load saved history.
            </p>
          </div>
        </div>
      ) : null}

      <section aria-label="Choose inspection mode">
        <ModeSelector
          mode={mode}
          onChange={handleModeChange}
          disabled={busy}
          v1Ready={v1Ready}
          v2Ready={v2Ready}
          cloudStatus={cloudStatus}
        />
      </section>

      {isCloudMode ? (
        <div className="rounded-xl border border-sage/45 bg-sage/8 px-4 py-2.5 text-xs">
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
            <button
              type="button"
              aria-expanded={cloudDetailsOpen}
              aria-controls="cloud-notice-details"
              onClick={() => setCloudDetailsOpen((prev) => !prev)}
              className="inline-flex min-h-[26px] items-center gap-1 rounded-md border border-border bg-card px-2.5 text-xs font-medium text-foreground transition-colors hover:bg-secondary cursor-pointer"
            >
              Details
              <HugeiconsIcon
                icon={cloudDetailsOpen ? ArrowUp01Icon : ArrowDown01Icon}
                size={13}
              />
            </button>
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
                <div className="mt-2.5 flex flex-col gap-2.5 border-t border-border/70 pt-2.5">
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
                      <Link to="/model" className="text-xs font-medium text-primary-text hover:underline">
                        Model specs &amp; limits
                      </Link>
                    </div>
                  </div>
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
              </motion.div>
            ) : null}
          </AnimatePresence>
        </div>
      ) : null}

      <Card>
        <CardHeader className="pb-2 pt-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="text-base">
                {isCloudMode
                  ? "Upload close-up photo"
                  : isCompareMode
                    ? "Upload photo to compare v1 vs v2"
                    : mode === "v2_closeup"
                      ? "Upload close-up photo(s)"
                      : "Upload road photo(s)"}
              </CardTitle>
              <CardDescription className="text-xs">
                {isCloudMode
                  ? "Single JPG/PNG up to 15 MB. Confirm before any external upload."
                  : isCompareMode
                    ? "Single JPG/PNG up to 15 MB. Runs both local models offline without DB writes."
                    : "JPG/PNG up to 15 MB. Drop 2–20 photos for a sequential batch street survey."}
              </CardDescription>
            </div>
            <Link
              to="/model"
              className="shrink-0 text-xs text-muted-foreground hover:text-primary-text hover:underline"
            >
              View benchmarks
            </Link>
          </div>
        </CardHeader>

        <CardContent className="flex flex-col gap-2.5 pb-3.5">
          {/* Collapsible single-line Inspection Settings bar (collapsed by default) */}
          <div className="rounded-lg border border-border/80 bg-background/50">
            <button
              type="button"
              aria-expanded={settingsOpen}
              aria-controls="inspection-settings-panel"
              onClick={() => setSettingsOpen((prev) => !prev)}
              className="flex h-8 w-full items-center justify-between gap-2 px-3 text-xs transition-colors hover:bg-secondary/40 cursor-pointer rounded-lg"
            >
              <span className="flex min-w-0 items-center gap-2 font-medium text-foreground">
                <HugeiconsIcon icon={SlidersHorizontalIcon} size={13} className="shrink-0 text-primary-text" />
                <span>Settings</span>
                <span className="truncate font-mono text-[11px] font-normal text-muted-foreground">
                  conf {confThreshold.toFixed(2)}
                  {!isCompareMode ? ` · Location: ${locationSummaryText}` : ""}
                </span>
              </span>
              <HugeiconsIcon
                icon={settingsOpen ? ArrowUp01Icon : ArrowDown01Icon}
                size={14}
                className="shrink-0 text-muted-foreground"
              />
            </button>

            <AnimatePresence initial={false}>
              {settingsOpen ? (
                <motion.div
                  key="settings-panel"
                  id="inspection-settings-panel"
                  initial={prefersReduced ? false : { opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: "auto" }}
                  exit={prefersReduced ? { opacity: 0 } : { opacity: 0, height: 0 }}
                  transition={{ duration: prefersReduced ? 0 : 0.2, ease: EASE_OUT }}
                  className="overflow-hidden"
                >
                  <div className="grid gap-3 border-t border-border/70 p-3 md:grid-cols-12">
                    <div className={isCompareMode ? "md:col-span-12" : "md:col-span-4"}>
                      <div className="mb-1 flex items-center justify-between text-[11px]">
                        <label htmlFor="conf-slider" className="font-medium text-foreground">
                          Confidence threshold
                        </label>
                        <span className="rounded bg-primary/18 px-1.5 py-0.5 font-mono font-semibold text-primary-text tabular-nums">
                          {confThreshold.toFixed(2)}
                        </span>
                      </div>
                      <input
                        id="conf-slider"
                        type="range"
                        min={0.1}
                        max={0.8}
                        step={0.05}
                        value={confThreshold}
                        onChange={(e) => setConfThreshold(Number(e.target.value))}
                        className="h-2 w-full cursor-pointer accent-[#477659]"
                      />
                      <div className="mt-0.5 flex justify-between font-mono text-[10px] text-muted-foreground">
                        <span>0.10</span>
                        <span>0.25</span>
                        <span>0.80</span>
                      </div>
                    </div>

                    {!isCompareMode ? (
                      <>
                        <div className="md:col-span-4">
                          <label
                            htmlFor="location-name-input"
                            className="mb-1 flex items-center gap-1 text-[11px] font-medium text-foreground"
                          >
                            <HugeiconsIcon icon={Location01Icon} size={12} className="text-primary-text" />
                            Road / Location name
                          </label>
                          <input
                            id="location-name-input"
                            type="text"
                            maxLength={120}
                            value={locationName}
                            onChange={(e) => setLocationName(e.target.value)}
                            placeholder="e.g., NH-50 Service Rd"
                            className="h-8 w-full rounded-md border border-input bg-card px-2.5 text-xs text-foreground placeholder:text-muted-foreground/70 focus:border-ring"
                          />
                        </div>
                        <div className="grid grid-cols-2 gap-2 md:col-span-4">
                          <div>
                            <label htmlFor="latitude-input" className="mb-1 block text-[11px] font-medium text-foreground">
                              Latitude
                            </label>
                            <input
                              id="latitude-input"
                              type="number"
                              step="any"
                              min={-90}
                              max={90}
                              value={latitudeInput}
                              onChange={(e) => setLatitudeInput(e.target.value)}
                              placeholder="19.0760"
                              className="h-8 w-full rounded-md border border-input bg-card px-2 text-xs text-foreground placeholder:text-muted-foreground/70 focus:border-ring"
                            />
                          </div>
                          <div>
                            <label htmlFor="longitude-input" className="mb-1 block text-[11px] font-medium text-foreground">
                              Longitude
                            </label>
                            <input
                              id="longitude-input"
                              type="number"
                              step="any"
                              min={-180}
                              max={180}
                              value={longitudeInput}
                              onChange={(e) => setLongitudeInput(e.target.value)}
                              placeholder="72.8777"
                              className="h-8 w-full rounded-md border border-input bg-card px-2 text-xs text-foreground placeholder:text-muted-foreground/70 focus:border-ring"
                            />
                          </div>
                        </div>
                        <p className="text-[11px] text-muted-foreground md:col-span-12">
                          EXIF GPS is read automatically when present in photo metadata. Explicit coordinates override EXIF.
                        </p>
                      </>
                    ) : null}
                  </div>
                </motion.div>
              ) : null}
            </AnimatePresence>
          </div>

          <ImageDropzone
            selected={selected}
            isAnalyzing={isAnalyzing}
            allowMultiple={isLocalSingleMode}
            hasBatchQueue={batchItems.length > 0}
            onSelectFile={handleSelectFile}
            onSelectMultiple={handleSelectMultiple}
            onClear={handleClear}
            onAnalyze={handleAnalyzeClick}
            onValidationError={(msg) => {
              setSuccessMessage(null);
              setErrorMessage(msg);
            }}
            isCloudMode={isCloudMode}
            scanVariant={mode}
            analyzeDisabled={
              (isCloudMode && cloudStatus !== null && !cloudStatus.configured) ||
              (isCompareMode && (!v1Ready || !v2Ready))
            }
            analyzeLabel={analyzeLabel}
            analyzingLabel={analyzingLabel}
            dropzoneHint={
              isCloudMode
                ? "Close-up pothole photos work best. Nothing leaves this computer until you confirm."
                : isCompareMode
                  ? "Single image only — runs YOLOv12s (v1) and YOLO11s (v2) sequentially offline."
                  : mode === "v2_closeup"
                    ? "Close-up potholes & road cavities (1 photo or 2–20 batch). Stays offline."
                    : "Street/dashcam views (1 photo or 2–20 batch). Stays strictly on this computer."
            }
          />

          {batchItems.length > 0 && isLocalSingleMode ? (
            <BatchUploadPanel
              items={batchItems}
              isRunning={batchRunning}
              isComplete={batchComplete}
              activeModelLabel={activeModelTitle}
              onRemoveItem={(key) => {
                setBatchItems((prev) => {
                  const found = prev.find((r) => r.key === key);
                  releaseTempUrl(found?.previewUrl);
                  return prev.filter((r) => r.key !== key);
                });
              }}
              onClearAll={clearBatchQueue}
              onRunBatch={() => void handleRunBatchSurvey()}
            />
          ) : null}

          {errorMessage ? (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-lg border border-destructive/35 bg-destructive/10 px-4 py-2.5 text-sm text-destructive-text"
            >
              <HugeiconsIcon icon={Alert02Icon} size={18} className="mt-0.5 shrink-0" />
              <span>{errorMessage}</span>
            </div>
          ) : null}

          {successMessage ? (
            <div
              role="status"
              className="flex items-start gap-2.5 rounded-lg border border-success/30 bg-success/10 px-4 py-2.5 text-sm text-success-text"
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
      ) : isCompareMode ? (
        compareResult ? (
          <CompareResultsPanel
            key={compareResult.id}
            originalUrl={compareResult.originalUrl}
            comparison={compareResult.comparison}
            savingVariant={savingVariant}
            onSaveVariant={(v) => void handleSaveComparedVariant(v)}
          />
        ) : null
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
        <div className="flex flex-col gap-5">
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
            annotatedDescription={`Rendered directly from ${localResult.prediction.model_name ?? "local YOLO"} predictions`}
          />
          <DetectionSummaryCard prediction={localResult.prediction} />
        </div>
      ) : null}

      {recentHistory.length > 0 ? (
        <Card>
          <CardHeader className="flex-row items-center justify-between gap-2 pb-2.5 pt-3.5">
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
          <CardContent className="flex flex-wrap gap-2 pb-3.5">
            {recentHistory.map((rec) => {
              const isCloud = rec.inspection_mode === "experimental_cloud";
              return (
                <Link
                  key={rec.id}
                  to={`/inspections/${rec.id}`}
                  title={rec.original_filename}
                  className="inline-flex min-h-[32px] items-center gap-2 rounded-lg border border-border bg-background/50 px-2.5 py-1 text-xs transition-colors hover:bg-secondary hover:text-foreground"
                >
                  <span className="max-w-[130px] truncate font-medium text-foreground">
                    {formatShortFilename(rec.original_filename, 16)}
                  </span>
                  <Badge
                    variant={
                      isCloud
                        ? "sage"
                        : getPriorityBadgeVariant((rec.priority_label ?? "None") as OverallPriority)
                    }
                  >
                    {getModeBadgeLabel(rec.inspection_mode)} · {rec.total_detections}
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
