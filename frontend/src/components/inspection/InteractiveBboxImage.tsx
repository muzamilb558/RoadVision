import { useMemo, useState } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import { Layers01Icon, SquareIcon, ViewIcon, ViewOffIcon } from "@hugeicons/core-free-icons";
import type {
  CloudDetectionItem,
  DetectionItem,
  UnifiedDetectionItem,
} from "@/types/api";
import { cn } from "@/lib/utils";
import { formatBbox, formatConfidence } from "@/utils/formatting";

export interface OverlayDetection {
  id: string;
  label: string;
  displayName?: string;
  confidence: number;
  bbox: [number, number, number, number];
  severity?: string | null;
  isCloud?: boolean;
}

export function fromLocalDetections(items: DetectionItem[]): OverlayDetection[] {
  return items.map((d, idx) => ({
    id: `local-${idx}`,
    label: d.class_code,
    displayName: d.class_name,
    confidence: d.confidence,
    bbox: d.bbox_xyxy,
    severity: d.severity,
    isCloud: false,
  }));
}

export function fromCloudDetections(items: CloudDetectionItem[]): OverlayDetection[] {
  return items.map((d, idx) => ({
    id: `cloud-${idx}`,
    label: d.class_name,
    displayName: d.class_name,
    confidence: d.confidence,
    bbox: d.bbox_xyxy,
    severity: null,
    isCloud: true,
  }));
}

export function fromUnifiedDetections(
  items: UnifiedDetectionItem[],
  isCloud: boolean,
): OverlayDetection[] {
  return items.map((d) => ({
    id: d.id,
    label: d.original_class_name,
    displayName: d.display_class_name,
    confidence: d.confidence,
    bbox: d.bbox_xyxy,
    severity: d.severity_level,
    isCloud,
  }));
}

const LOCAL_COLORS: Record<string, string> = {
  D40: "#ef4444",
  D20: "#f97316",
  D10: "#eab308",
  D00: "#38bdf8",
  Repair: "#94a3b8",
};

const CLOUD_COLORS: Record<string, string> = {
  pothole: "#f43f5e",
  "alligator cracking": "#fb923c",
  "edge cracking": "#c084fc",
  "longitudinal cracking": "#22d3ee",
  "transverse cracking": "#facc15",
  patching: "#a78bfa",
  rutting: "#34d399",
};

export function getDetectionColor(det: OverlayDetection): string {
  if (det.isCloud) {
    return CLOUD_COLORS[det.label.toLowerCase()] ?? "#a78bfa";
  }
  return LOCAL_COLORS[det.label] ?? "#8faf96";
}

interface PlacedRect {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

function overlapArea(a: PlacedRect, b: PlacedRect): number {
  const ox = Math.max(0, Math.min(a.x2, b.x2) - Math.max(a.x1, b.x1));
  const oy = Math.max(0, Math.min(a.y2, b.y2) - Math.max(a.y1, b.y1));
  return ox * oy;
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, v));
}

export interface LabelLayout {
  det: OverlayDetection;
  text: string;
  color: string;
  bx: number;
  by: number;
  bw: number;
  bh: number;
  lx: number;
  ly: number;
  lw: number;
  lh: number;
}

export function computeLabelLayouts(
  detections: OverlayDetection[],
  imageWidth: number,
  imageHeight: number,
  scale: number,
): LabelLayout[] {
  const fontSize = 11.5 * scale;
  const lh = 19 * scale;
  const padX = 7 * scale;
  const charW = fontSize * 0.6;
  const gap = 2 * scale;

  const sorted = [...detections].sort((a, b) => a.bbox[1] - b.bbox[1] || a.bbox[0] - b.bbox[0]);
  const placed: PlacedRect[] = [];

  return sorted.map((det) => {
    const [rawX1, rawY1, rawX2, rawY2] = det.bbox;
    const bx = clamp(Math.min(rawX1, rawX2), 0, imageWidth);
    const by = clamp(Math.min(rawY1, rawY2), 0, imageHeight);
    const bx2 = clamp(Math.max(rawX1, rawX2), 0, imageWidth);
    const by2 = clamp(Math.max(rawY1, rawY2), 0, imageHeight);
    const bw = Math.max(1, bx2 - bx);
    const bh = Math.max(1, by2 - by);

    const confPct = `${Math.round(det.confidence * 100)}%`;
    const shortLabel = det.label.length > 18 ? `${det.label.slice(0, 17)}…` : det.label;
    const text = `${shortLabel} ${confPct}`;
    const lw = Math.min(imageWidth, text.length * charW + padX * 2);

    const baseX = clamp(bx, 0, Math.max(0, imageWidth - lw));
    const candidates: Array<{ x: number; y: number }> = [
      { x: baseX, y: by - lh - gap },
      { x: baseX, y: by + gap },
      { x: baseX, y: by2 + gap },
    ];
    for (let step = 1; step <= 8; step++) {
      candidates.push({ x: baseX, y: by - (lh + gap) * (step + 1) });
      candidates.push({ x: baseX, y: by + (lh + gap) * step });
      const shiftedX = clamp(baseX + lw * 0.55 * (step % 2 === 1 ? 1 : -1), 0, Math.max(0, imageWidth - lw));
      candidates.push({ x: shiftedX, y: by - lh - gap });
      candidates.push({ x: shiftedX, y: by + gap });
    }

    let bestRect: PlacedRect = {
      x1: baseX,
      y1: clamp(by - lh - gap, 0, Math.max(0, imageHeight - lh)),
      x2: baseX + lw,
      y2: clamp(by - lh - gap, 0, Math.max(0, imageHeight - lh)) + lh,
    };
    let bestScore = Number.POSITIVE_INFINITY;

    for (const c of candidates) {
      const cy = clamp(c.y, 0, Math.max(0, imageHeight - lh));
      const cx = clamp(c.x, 0, Math.max(0, imageWidth - lw));
      const rect: PlacedRect = { x1: cx, y1: cy, x2: cx + lw, y2: cy + lh };
      let score = 0;
      for (const p of placed) {
        score += overlapArea(rect, p);
      }
      if (score === 0) {
        bestRect = rect;
        break;
      }
      if (score < bestScore) {
        bestScore = score;
        bestRect = rect;
      }
    }

    placed.push(bestRect);
    return {
      det,
      text,
      color: getDetectionColor(det),
      bx,
      by,
      bw,
      bh,
      lx: bestRect.x1,
      ly: bestRect.y1,
      lw,
      lh,
    };
  });
}

interface InteractiveBboxSvgProps {
  detections: OverlayDetection[];
  imageWidth: number;
  imageHeight: number;
  showBoxes: boolean;
  showLabels: boolean;
  activeId?: string | null;
  hoveredId?: string | null;
  interactive?: boolean;
  onHover?: (id: string | null) => void;
  onSelect?: (id: string | null) => void;
}

export function InteractiveBboxSvg({
  detections,
  imageWidth,
  imageHeight,
  showBoxes,
  showLabels,
  activeId = null,
  hoveredId = null,
  interactive = true,
  onHover,
  onSelect,
}: InteractiveBboxSvgProps) {
  const scale = useMemo(() => {
    const dim = Math.max(imageWidth, imageHeight, 1);
    return clamp(dim / 640, 0.7, 2.8);
  }, [imageWidth, imageHeight]);

  const layouts = useMemo(
    () => computeLabelLayouts(detections, imageWidth, imageHeight, scale),
    [detections, imageWidth, imageHeight, scale],
  );

  const focusId = hoveredId ?? activeId;

  // Paint active/hovered box last so it always sits cleanly on top.
  const ordered = useMemo(() => {
    if (!focusId) return layouts;
    const rest = layouts.filter((l) => l.det.id !== focusId);
    const focused = layouts.filter((l) => l.det.id === focusId);
    return [...rest, ...focused];
  }, [layouts, focusId]);

  if (!showBoxes && !showLabels) return null;

  const fontSize = 11.5 * scale;
  const baseStroke = 2.4 * scale;
  const activeStroke = 3.8 * scale;
  const radius = 4 * scale;

  return (
    <svg
      viewBox={`0 0 ${imageWidth} ${imageHeight}`}
      preserveAspectRatio="xMidYMid meet"
      aria-label="Interactive detection bounding boxes"
      className={cn(
        "absolute inset-0 h-full w-full select-none",
        !interactive && "pointer-events-none",
      )}
    >
      {ordered.map((item) => {
        const isFocused = focusId === item.det.id;
        const isDimmed = Boolean(focusId) && !isFocused;
        const strokeW = isFocused ? activeStroke : baseStroke;
        const dash = item.det.isCloud ? `${5.5 * scale} ${3 * scale}` : undefined;
        const opacity = isDimmed ? 0.25 : 1;
        const fillOpacity = isFocused ? 0.22 : 0.06;

        return (
          <g
            key={item.det.id}
            data-detection-id={item.det.id}
            data-highlighted={isFocused ? "true" : "false"}
            style={{ opacity, transition: "opacity 160ms ease" }}
            tabIndex={interactive ? 0 : undefined}
            role={interactive ? "button" : undefined}
            aria-label={
              interactive
                ? `${item.det.label}, ${formatConfidence(item.det.confidence)}${item.det.severity ? `, ${item.det.severity} severity` : ", not assessed"}`
                : undefined
            }
            onMouseEnter={interactive ? () => onHover?.(item.det.id) : undefined}
            onMouseLeave={interactive ? () => onHover?.(null) : undefined}
            onFocus={interactive ? () => onHover?.(item.det.id) : undefined}
            onBlur={interactive ? () => onHover?.(null) : undefined}
            onClick={
              interactive
                ? (e) => {
                    e.stopPropagation();
                    onSelect?.(activeId === item.det.id ? null : item.det.id);
                  }
                : undefined
            }
            onKeyDown={
              interactive
                ? (e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      e.stopPropagation();
                      onSelect?.(activeId === item.det.id ? null : item.det.id);
                    }
                  }
                : undefined
            }
            className={interactive ? "cursor-pointer outline-none" : undefined}
          >
            {showBoxes ? (
              <rect
                x={item.bx}
                y={item.by}
                width={item.bw}
                height={item.bh}
                rx={2 * scale}
                fill={item.color}
                fillOpacity={fillOpacity}
                stroke={item.color}
                strokeWidth={strokeW}
                strokeDasharray={dash}
                style={
                  isFocused
                    ? { filter: `drop-shadow(0 0 ${4 * scale}px ${item.color})` }
                    : undefined
                }
              />
            ) : null}

            {showLabels ? (
              <g pointerEvents={interactive ? "auto" : "none"}>
                <rect
                  x={item.lx}
                  y={item.ly}
                  width={item.lw}
                  height={item.lh}
                  rx={radius}
                  fill="rgba(13, 23, 18, 0.9)"
                  stroke={item.color}
                  strokeWidth={isFocused ? 1.8 * scale : 1.1 * scale}
                />
                <text
                  x={item.lx + 6.5 * scale}
                  y={item.ly + item.lh * 0.72}
                  fill="#f1f5f0"
                  fontSize={fontSize}
                  fontWeight={600}
                  fontFamily="Inter, system-ui, sans-serif"
                >
                  {item.text}
                </text>
              </g>
            ) : null}
          </g>
        );
      })}
    </svg>
  );
}

export function DetectionFocusBar({
  detection,
  className,
}: {
  detection: OverlayDetection | null;
  className?: string;
}) {
  return (
    <div
      role="status"
      aria-live="polite"
      data-focused-detection={detection ? detection.id : "none"}
      className={cn(
        "rv-table-scroll flex h-10 min-h-[40px] items-center justify-between gap-3 overflow-y-hidden whitespace-nowrap rounded-lg border border-border bg-card/95 px-3 text-[11px]",
        className,
      )}
    >
      {detection ? (
        <>
          <div className="flex min-w-0 shrink-0 items-center gap-2">
            <span
              className="size-2.5 shrink-0 rounded-full"
              style={{ backgroundColor: getDetectionColor(detection) }}
              aria-hidden="true"
            />
            <span className="font-mono font-semibold text-foreground">{detection.label}</span>
            {detection.displayName && detection.displayName !== detection.label ? (
              <span className="text-muted-foreground">{detection.displayName}</span>
            ) : null}
          </div>
          <div className="flex shrink-0 items-center gap-3 font-mono text-muted-foreground">
            <span>
              Conf: <strong className="text-foreground">{formatConfidence(detection.confidence)}</strong>
            </span>
            <span>
              BBox: <strong className="text-foreground">{formatBbox(detection.bbox)}</strong>
            </span>
            <span>
              Severity:{" "}
              <strong className="text-foreground">
                {detection.severity ?? "Not assessed"}
              </strong>
            </span>
          </div>
        </>
      ) : (
        <span className="truncate text-muted-foreground">
          Hover or click any bounding box or table row to inspect details
        </span>
      )}
    </div>
  );
}

interface InteractiveBboxImageProps {
  originalUrl: string;
  annotatedUrl?: string;
  imageName: string;
  imageWidth: number;
  imageHeight: number;
  detections: OverlayDetection[];
  showBoxes?: boolean;
  showLabels?: boolean;
  useRawJpeg?: boolean;
  showToolbar?: boolean;
  showFocusBar?: boolean;
  activeDetectionId?: string | null;
  hoveredDetectionId?: string | null;
  onHoverDetection?: (id: string | null) => void;
  onSelectDetection?: (id: string | null) => void;
  className?: string;
  imageClassName?: string;
  onImageLoad?: (width: number, height: number) => void;
}

export function InteractiveBboxImage({
  originalUrl,
  annotatedUrl,
  imageName,
  imageWidth,
  imageHeight,
  detections,
  showBoxes: controlledBoxes,
  showLabels: controlledLabels,
  useRawJpeg: controlledRaw,
  showToolbar = true,
  showFocusBar = true,
  activeDetectionId = null,
  hoveredDetectionId = null,
  onHoverDetection,
  onSelectDetection,
  className,
  imageClassName,
  onImageLoad,
}: InteractiveBboxImageProps) {
  const [localBoxes, setLocalBoxes] = useState(true);
  const [localLabels, setLocalLabels] = useState(true);
  const [localRaw, setLocalRaw] = useState(false);

  const showBoxes = controlledBoxes ?? localBoxes;
  const showLabels = controlledLabels ?? localLabels;
  const useRawJpeg = controlledRaw ?? localRaw;

  const canRenderVector = imageWidth > 0 && imageHeight > 0 && !useRawJpeg;
  const effectiveSrc = canRenderVector ? originalUrl : (annotatedUrl ?? originalUrl);

  const focusedDet = useMemo(() => {
    const id = hoveredDetectionId ?? activeDetectionId;
    if (!id) return null;
    return detections.find((d) => d.id === id) ?? null;
  }, [detections, hoveredDetectionId, activeDetectionId]);

  return (
    <div className={cn("flex flex-col gap-2", className)}>
      {showToolbar && imageWidth > 0 && imageHeight > 0 ? (
        <div className="flex flex-wrap items-center gap-1.5" role="toolbar" aria-label="Detection overlay controls">
          <button
            type="button"
            aria-pressed={showBoxes}
            disabled={useRawJpeg}
            onClick={() => setLocalBoxes((v) => !v)}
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
            onClick={() => setLocalLabels((v) => !v)}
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
          {annotatedUrl ? (
            <button
              type="button"
              aria-pressed={useRawJpeg}
              onClick={() => setLocalRaw((v) => !v)}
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
          ) : null}
        </div>
      ) : null}

      <div
        className={cn(
          "relative flex aspect-[4/3] w-full items-center justify-center overflow-hidden rounded-lg border border-border bg-background/70",
          imageClassName,
        )}
      >
        <img
          src={effectiveSrc}
          alt={
            canRenderVector
              ? `Interactive road damage overlay for ${imageName}`
              : `Annotated road damage output for ${imageName}`
          }
          onLoad={(e) => {
            onImageLoad?.(e.currentTarget.naturalWidth, e.currentTarget.naturalHeight);
          }}
          className="h-full w-full object-contain"
        />
        {canRenderVector && detections.length > 0 ? (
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

      {showFocusBar && detections.length > 0 ? <DetectionFocusBar detection={focusedDet} /> : null}
    </div>
  );
}
