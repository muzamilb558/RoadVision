import { useCallback, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  AlertCircleIcon,
  ArrowExpand01Icon,
  ArrowLeftRightIcon,
  Cancel01Icon,
  Layers01Icon,
  SquareIcon,
  ViewIcon,
  ViewOffIcon,
} from "@hugeicons/core-free-icons";
import {
  InteractiveBboxSvg,
  getDetectionColor,
  type OverlayDetection,
} from "@/components/inspection/InteractiveBboxImage";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ModalDialog } from "@/components/ui/modal-dialog";
import { cn } from "@/lib/utils";
import { formatBbox, formatConfidence } from "@/utils/formatting";

interface ComparisonViewProps {
  imageName: string;
  imageWidth: number;
  imageHeight: number;
  originalUrl: string;
  annotatedUrl: string;
  totalDetections: number;
  detections?: OverlayDetection[];
  activeDetectionId?: string | null;
  hoveredDetectionId?: string | null;
  onHoverDetection?: (id: string | null) => void;
  onSelectDetection?: (id: string | null) => void;
  annotatedDescription?: string;
  annotatedAlt?: string;
}

type ViewLayout = "curtain" | "side";

export function ComparisonView({
  imageName,
  imageWidth,
  imageHeight,
  originalUrl,
  annotatedUrl,
  totalDetections,
  detections = [],
  activeDetectionId = null,
  hoveredDetectionId = null,
  onHoverDetection,
  onSelectDetection,
  annotatedDescription = "Rendered directly from YOLOv12s predictions",
  annotatedAlt,
}: ComparisonViewProps) {
  const hasVector = imageWidth > 0 && imageHeight > 0;
  const [layout, setLayout] = useState<ViewLayout>(
    totalDetections > 0 || hasVector ? "curtain" : "side",
  );
  const [splitPct, setSplitPct] = useState(48);
  const [dragging, setDragging] = useState(false);

  const [showBoxes, setShowBoxes] = useState(true);
  const [showLabels, setShowLabels] = useState(true);
  const [useRawJpeg, setUseRawJpeg] = useState(false);

  const [annotatedError, setAnnotatedError] = useState(false);
  const [lightboxKind, setLightboxKind] = useState<"annotated" | "original" | null>(null);

  const stageRef = useRef<HTMLDivElement>(null);

  const canShowVector = hasVector && !useRawJpeg;
  const rightSrc = canShowVector ? originalUrl : annotatedUrl;

  const focusedDet = useMemo(() => {
    const id = hoveredDetectionId ?? activeDetectionId;
    if (!id) return null;
    return detections.find((d) => d.id === id) ?? null;
  }, [detections, hoveredDetectionId, activeDetectionId]);

  const updateSplitFromClientX = useCallback((clientX: number) => {
    const el = stageRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0) return;
    const pct = ((clientX - rect.left) / rect.width) * 100;
    setSplitPct(Math.min(100, Math.max(0, pct)));
  }, []);

  const handlePointerDown = (e: PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragging(true);
    updateSplitFromClientX(e.clientX);
  };

  const handlePointerMove = (e: PointerEvent<HTMLButtonElement>) => {
    if (!dragging) return;
    updateSplitFromClientX(e.clientX);
  };

  const handlePointerUp = (e: PointerEvent<HTMLButtonElement>) => {
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    setDragging(false);
  };

  const handleSliderKeyDown = (e: KeyboardEvent<HTMLButtonElement>) => {
    const step = e.shiftKey ? 15 : 5;
    if (e.key === "ArrowLeft") {
      e.preventDefault();
      setSplitPct((v) => Math.max(0, v - step));
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      setSplitPct((v) => Math.min(100, v + step));
    } else if (e.key === "Home") {
      e.preventDefault();
      setSplitPct(0);
    } else if (e.key === "End") {
      e.preventDefault();
      setSplitPct(100);
    }
  };

  const toolbarButtons = (
    <div className="flex flex-wrap items-center gap-1.5" role="toolbar" aria-label="Detection overlay controls">
      {hasVector ? (
        <>
          <button
            type="button"
            aria-pressed={showBoxes}
            disabled={useRawJpeg}
            onClick={() => setShowBoxes((v) => !v)}
            className={cn(
              "inline-flex h-7 items-center gap-1 rounded-md border px-2 text-[11px] font-medium transition-colors cursor-pointer disabled:opacity-50",
              showBoxes && !useRawJpeg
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
            disabled={useRawJpeg}
            onClick={() => setShowLabels((v) => !v)}
            className={cn(
              "inline-flex h-7 items-center gap-1 rounded-md border px-2 text-[11px] font-medium transition-colors cursor-pointer disabled:opacity-50",
              showLabels && !useRawJpeg
                ? "border-primary bg-primary/20 text-primary-text"
                : "border-border bg-card text-muted-foreground hover:text-foreground",
            )}
          >
            <HugeiconsIcon icon={showLabels && !useRawJpeg ? ViewIcon : ViewOffIcon} size={12} />
            Labels
          </button>
          <button
            type="button"
            aria-pressed={useRawJpeg}
            onClick={() => setUseRawJpeg((v) => !v)}
            className={cn(
              "inline-flex h-7 items-center gap-1 rounded-md border px-2 text-[11px] font-medium transition-colors cursor-pointer",
              useRawJpeg
                ? "border-sage bg-sage/20 text-sage-text"
                : "border-border bg-card text-muted-foreground hover:text-foreground",
            )}
          >
            <HugeiconsIcon icon={Layers01Icon} size={12} />
            {useRawJpeg ? "Raw JPEG" : "Vector SVG"}
          </button>
        </>
      ) : null}
    </div>
  );

  const focusedStatusBar = focusedDet ? (
    <div
      role="status"
      aria-live="polite"
      className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-background/80 px-3 py-1.5 text-[11px]"
    >
      <div className="flex items-center gap-2">
        <span
          className="size-2.5 shrink-0 rounded-full"
          style={{ backgroundColor: getDetectionColor(focusedDet) }}
          aria-hidden="true"
        />
        <span className="font-mono font-semibold text-foreground">{focusedDet.label}</span>
        {focusedDet.displayName && focusedDet.displayName !== focusedDet.label ? (
          <span className="text-muted-foreground">{focusedDet.displayName}</span>
        ) : null}
      </div>
      <div className="flex flex-wrap items-center gap-3 font-mono text-muted-foreground">
        <span>
          Conf: <strong className="text-foreground">{formatConfidence(focusedDet.confidence)}</strong>
        </span>
        <span>
          BBox: <strong className="text-foreground">{formatBbox(focusedDet.bbox)}</strong>
        </span>
        <span>
          Severity:{" "}
          <strong className="text-foreground">{focusedDet.severity ?? "Not assessed"}</strong>
        </span>
      </div>
    </div>
  ) : null;

  return (
    <>
      <div className="flex flex-col gap-3">
        {/* Shared layout + overlay toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div
            role="group"
            aria-label="Comparison layout mode"
            className="inline-flex items-center gap-1 rounded-lg border border-border bg-card p-0.5"
          >
            <button
              type="button"
              aria-pressed={layout === "curtain"}
              onClick={() => setLayout("curtain")}
              className={cn(
                "h-7 rounded-md px-2.5 text-xs font-medium transition-colors cursor-pointer",
                layout === "curtain"
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              Split Curtain
            </button>
            <button
              type="button"
              aria-pressed={layout === "side"}
              onClick={() => setLayout("side")}
              className={cn(
                "h-7 rounded-md px-2.5 text-xs font-medium transition-colors cursor-pointer",
                layout === "side"
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              Side-by-Side
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {toolbarButtons}
            {!annotatedError ? (
              <Button
                type="button"
                variant="outline"
                size="icon"
                className="shrink-0"
                onClick={() => setLightboxKind("annotated")}
                aria-label="Expand annotated image"
                title="Expand annotated image"
              >
                <HugeiconsIcon icon={ArrowExpand01Icon} size={16} />
              </Button>
            ) : null}
          </div>
        </div>

        {layout === "curtain" ? (
          <Card className="overflow-hidden">
            <CardHeader className="flex-row items-center justify-between gap-2 pb-2 pt-3.5">
              <div className="min-w-0">
                <CardTitle className="flex flex-wrap items-center gap-2 text-sm">
                  Before / After Road Comparison
                  <Badge variant={totalDetections > 0 ? "default" : "muted"}>
                    {totalDetections} {totalDetections === 1 ? "box" : "boxes"}
                  </Badge>
                </CardTitle>
                <CardDescription className="truncate text-xs">
                  {imageName} · {imageWidth > 0 ? `${imageWidth}×${imageHeight} px · ` : ""}
                  Drag divider or use Arrow keys to compare
                </CardDescription>
              </div>
              <span className="hidden shrink-0 font-mono text-[11px] text-muted-foreground sm:inline">
                {Math.round(splitPct)}%
              </span>
            </CardHeader>
            <CardContent className="flex flex-col gap-2.5 pb-4">
              <div className="flex w-full items-center justify-center rounded-lg border border-border bg-background/80 p-3">
                <div
                  ref={stageRef}
                  style={
                    hasVector
                      ? { aspectRatio: `${imageWidth} / ${imageHeight}`, maxHeight: "520px" }
                      : { aspectRatio: "4 / 3", maxHeight: "520px" }
                  }
                  className="relative w-full max-w-full rounded-md select-none"
                >
                  <div className="relative h-full w-full overflow-hidden rounded-md">
                  {/* Base layer (right side): Detected image + interactive vector SVG */}
                  {annotatedError && !canShowVector ? (
                    <div className="flex h-full w-full flex-col items-center justify-center gap-2 p-6 text-center text-xs text-muted-foreground">
                      <HugeiconsIcon icon={AlertCircleIcon} size={22} className="text-warning-text" />
                      <p>Unable to load annotated output from the backend static endpoint.</p>
                    </div>
                  ) : (
                    <>
                      <img
                        src={rightSrc}
                        alt={annotatedAlt ?? `Detected road damage output for ${imageName}`}
                        onError={() => {
                          if (!canShowVector) setAnnotatedError(true);
                        }}
                        className="absolute inset-0 h-full w-full object-contain"
                        draggable={false}
                      />
                      {canShowVector && detections.length > 0 ? (
                        <InteractiveBboxSvg
                          detections={detections}
                          imageWidth={imageWidth}
                          imageHeight={imageHeight}
                          showBoxes={showBoxes}
                          showLabels={showLabels}
                          activeId={activeDetectionId}
                          hoveredId={hoveredDetectionId}
                          onHover={onHoverDetection}
                          onSelect={onSelectDetection}
                        />
                      ) : null}
                    </>
                  )}

                  {/* Top clipped layer (left side): Clean Original road photo */}
                  <div
                    style={{ clipPath: `inset(0 ${100 - splitPct}% 0 0)` }}
                    className="pointer-events-none absolute inset-0 overflow-hidden"
                  >
                    <img
                      src={originalUrl}
                      alt={`Original road photograph ${imageName}`}
                      className="h-full w-full object-contain"
                      draggable={false}
                    />
                  </div>

                  {/* Corner labels fading smoothly near edge */}
                  <span
                    aria-hidden="true"
                    style={{ opacity: splitPct < 15 ? 0 : 1 }}
                    className="pointer-events-none absolute top-2.5 left-2.5 rounded-md border border-border/80 bg-card/85 px-2 py-0.5 text-[11px] font-medium text-foreground shadow-sm backdrop-blur-xs transition-opacity duration-150"
                  >
                    Original
                  </span>
                  <span
                    aria-hidden="true"
                    style={{ opacity: splitPct > 85 ? 0 : 1 }}
                    className="pointer-events-none absolute top-2.5 right-2.5 rounded-md border border-primary/60 bg-card/85 px-2 py-0.5 text-[11px] font-medium text-primary-text shadow-sm backdrop-blur-xs transition-opacity duration-150"
                  >
                    Detected · {totalDetections}
                  </span>
                  </div>

                  {/* Vertical divider line + unclipped draggable slider handle */}
                  <div
                    style={{ left: `${splitPct}%` }}
                    className="pointer-events-none absolute inset-y-0 z-20 -translate-x-1/2 border-l-2 border-primary-text shadow-[0_0_8px_rgba(13,23,18,0.65)]"
                    aria-hidden="true"
                  />
                  <button
                    type="button"
                    role="slider"
                    aria-label="Compare original and detected road damage"
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={Math.round(splitPct)}
                    style={{ left: `${splitPct}%` }}
                    onPointerDown={handlePointerDown}
                    onPointerMove={handlePointerMove}
                    onPointerUp={handlePointerUp}
                    onPointerCancel={handlePointerUp}
                    onKeyDown={handleSliderKeyDown}
                    className={cn(
                      "absolute top-1/2 z-30 flex size-9 -translate-x-1/2 -translate-y-1/2 touch-none items-center justify-center rounded-full border-2 border-primary-text bg-card/95 text-primary-text shadow-lg backdrop-blur-xs transition-transform cursor-ew-resize",
                      dragging && "scale-105 bg-primary text-primary-foreground",
                    )}
                  >
                    <HugeiconsIcon icon={ArrowLeftRightIcon} size={16} />
                  </button>
                </div>
              </div>
              {focusedStatusBar}
            </CardContent>
          </Card>
        ) : (
          <div className="grid gap-4 lg:grid-cols-2">
            <Card className="overflow-hidden">
              <CardHeader className="flex-row items-center justify-between gap-2 pb-3">
                <div className="min-w-0">
                  <CardTitle className="text-sm">Original Road Image</CardTitle>
                  <CardDescription className="truncate text-xs">
                    {imageName} · {imageWidth}×{imageHeight} px
                  </CardDescription>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="shrink-0"
                  onClick={() => setLightboxKind("original")}
                  aria-label="Expand original image"
                >
                  <HugeiconsIcon icon={ArrowExpand01Icon} size={16} />
                </Button>
              </CardHeader>
              <CardContent>
                <div className="flex aspect-[4/3] items-center justify-center overflow-hidden rounded-lg border border-border bg-background/70">
                  <img
                    src={originalUrl}
                    alt={`Original road photograph ${imageName}`}
                    className="h-full w-full object-contain"
                  />
                </div>
              </CardContent>
            </Card>

            <Card className="overflow-hidden">
              <CardHeader className="flex-row items-center justify-between gap-2 pb-3">
                <div className="min-w-0">
                  <CardTitle className="flex items-center gap-2 text-sm">
                    Annotated Detection Output
                    <Badge variant={totalDetections > 0 ? "default" : "muted"}>
                      {totalDetections} {totalDetections === 1 ? "box" : "boxes"}
                    </Badge>
                  </CardTitle>
                  <CardDescription className="truncate text-xs">
                    {annotatedDescription}
                  </CardDescription>
                </div>
              </CardHeader>
              <CardContent className="flex flex-col gap-2">
                <div className="relative flex aspect-[4/3] items-center justify-center overflow-hidden rounded-lg border border-border bg-background/70">
                  {annotatedError && !canShowVector ? (
                    <div className="flex flex-col items-center gap-2 p-6 text-center text-xs text-muted-foreground">
                      <HugeiconsIcon icon={AlertCircleIcon} size={22} className="text-warning-text" />
                      <p>Unable to load annotated output from the backend static endpoint.</p>
                    </div>
                  ) : (
                    <>
                      <img
                        src={rightSrc}
                        alt={annotatedAlt ?? `Annotated YOLOv12s detection output for ${imageName}`}
                        onError={() => {
                          if (!canShowVector) setAnnotatedError(true);
                        }}
                        className="h-full w-full object-contain"
                      />
                      {canShowVector && detections.length > 0 ? (
                        <InteractiveBboxSvg
                          detections={detections}
                          imageWidth={imageWidth}
                          imageHeight={imageHeight}
                          showBoxes={showBoxes}
                          showLabels={showLabels}
                          activeId={activeDetectionId}
                          hoveredId={hoveredDetectionId}
                          onHover={onHoverDetection}
                          onSelect={onSelectDetection}
                        />
                      ) : null}
                    </>
                  )}
                </div>
                {focusedStatusBar}
              </CardContent>
            </Card>
          </div>
        )}
      </div>

      <ModalDialog
        open={Boolean(lightboxKind)}
        onClose={() => setLightboxKind(null)}
        ariaLabel={
          lightboxKind === "original"
            ? `Expanded image viewer: Original — ${imageName}`
            : `Expanded image viewer: Annotated — ${imageName}`
        }
        backdropClassName="bg-black/80"
        className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-xl border border-border bg-card shadow-2xl"
      >
        {lightboxKind ? (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3">
              <p className="truncate text-sm font-medium text-foreground">
                {lightboxKind === "original" ? `Original — ${imageName}` : `Annotated — ${imageName}`}
              </p>
              <div className="flex items-center gap-2">
                {lightboxKind === "annotated" ? toolbarButtons : null}
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="shrink-0"
                  onClick={() => setLightboxKind(null)}
                  aria-label="Close image viewer"
                >
                  <HugeiconsIcon icon={Cancel01Icon} size={18} />
                </Button>
              </div>
            </div>
            <div className="flex flex-1 flex-col items-center justify-center gap-3 overflow-auto bg-background p-4">
              <div
                style={
                  lightboxKind === "annotated" && hasVector
                    ? { aspectRatio: `${imageWidth} / ${imageHeight}`, maxHeight: "74vh" }
                    : undefined
                }
                className="relative flex max-h-[74vh] w-full max-w-full items-center justify-center overflow-hidden"
              >
                <img
                  src={lightboxKind === "original" ? originalUrl : rightSrc}
                  alt={
                    lightboxKind === "original"
                      ? `Original — ${imageName}`
                      : `Annotated — ${imageName}`
                  }
                  className="max-h-[74vh] w-full object-contain"
                />
                {lightboxKind === "annotated" && canShowVector && detections.length > 0 ? (
                  <InteractiveBboxSvg
                    detections={detections}
                    imageWidth={imageWidth}
                    imageHeight={imageHeight}
                    showBoxes={showBoxes}
                    showLabels={showLabels}
                    activeId={activeDetectionId}
                    hoveredId={hoveredDetectionId}
                    onHover={onHoverDetection}
                    onSelect={onSelectDetection}
                  />
                ) : null}
              </div>
              {lightboxKind === "annotated" ? focusedStatusBar : null}
            </div>
          </>
        ) : null}
      </ModalDialog>
    </>
  );
}
