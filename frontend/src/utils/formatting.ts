import type { BadgeProps } from "@/components/ui/badge";
import type { InspectionMode, OverallPriority } from "@/types/api";

export function getModeBadgeLabel(mode: InspectionMode): string {
  switch (mode) {
    case "local_closeup":
      return "Local · v2";
    case "experimental_cloud":
      return "Cloud";
    case "standard":
    default:
      return "Local · v1";
  }
}

export function getModeBadgeVariant(mode: InspectionMode): BadgeProps["variant"] {
  switch (mode) {
    case "local_closeup":
      return "success";
    case "experimental_cloud":
      return "sage";
    case "standard":
    default:
      return "default";
  }
}

export function computeAreaRatioPercent(
  bbox: [number, number, number, number],
  imageWidth: number,
  imageHeight: number,
  explicitAreaRatio?: number | null,
): number {
  if (typeof explicitAreaRatio === "number" && Number.isFinite(explicitAreaRatio)) {
    return Math.max(0, Math.min(100, explicitAreaRatio * 100));
  }
  if (imageWidth <= 0 || imageHeight <= 0) return 0;
  const [x1, y1, x2, y2] = bbox;
  const area = Math.max(0, x2 - x1) * Math.max(0, y2 - y1);
  return Math.max(0, Math.min(100, (area / (imageWidth * imageHeight)) * 100));
}

export function computeSeverityV2Term(
  weight: number,
  confidence: number,
  areaRatioFraction: number,
): { sizeFactor: number; confFactor: number; term: number } {
  if (weight <= 0) return { sizeFactor: 1, confFactor: 0, term: 0 };
  const c = Math.max(0, Math.min(1, confidence));
  const a = Math.max(0, Math.min(1, areaRatioFraction));
  const sizeFactor = Math.min(1.5, 1.0 + Math.sqrt(a) * 1.2);
  const confFactor = 0.7 + 0.3 * c;
  return { sizeFactor, confFactor, term: weight * confFactor * sizeFactor };
}

export function formatCoords(lat?: number | null, lon?: number | null): string | null {
  if (typeof lat !== "number" || typeof lon !== "number" || !Number.isFinite(lat) || !Number.isFinite(lon)) {
    return null;
  }
  return `${lat.toFixed(5)}, ${lon.toFixed(5)}`;
}

export interface ClassMeta {
  code: string;
  name: string;
  severity: string;
  weight: number;
  description: string;
  chartColor: string;
}

/**
 * Reference metadata matching backend `config.py` and Phase 1 model card.
 * Runtime severity/weight values displayed in results always come verbatim from the API response.
 */
export const DAMAGE_CLASSES: ClassMeta[] = [
  {
    code: "D00",
    name: "Longitudinal Crack",
    severity: "Low",
    weight: 1,
    description: "Crack running parallel to the direction of travel.",
    chartColor: "var(--chart-3)",
  },
  {
    code: "D10",
    name: "Transverse Crack",
    severity: "Medium",
    weight: 2,
    description: "Crack running across the lane perpendicular to traffic.",
    chartColor: "var(--chart-4)",
  },
  {
    code: "D20",
    name: "Alligator Crack",
    severity: "High",
    weight: 3,
    description: "Interconnected fatigue cracking resembling alligator scales.",
    chartColor: "var(--chart-2)",
  },
  {
    code: "D40",
    name: "Pothole",
    severity: "High",
    weight: 4,
    description: "Localized surface cavity or depression in the pavement.",
    chartColor: "var(--chart-1)",
  },
  {
    code: "Repair",
    name: "Repaired Area",
    severity: "Informational",
    weight: 0,
    description: "Previously patched or sealed pavement surface section.",
    chartColor: "var(--chart-5)",
  },
];

export const DAMAGE_CLASS_MAP: Record<string, ClassMeta> = Object.fromEntries(
  DAMAGE_CLASSES.map((item) => [item.code, item]),
);

export function formatConfidence(value: number): string {
  return `${(value * 100).toFixed(1)}%`;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function formatTimestamp(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(undefined, {
    year: "numeric",
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

export function formatShortDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "2-digit",
  });
}

export function formatShortFilename(filename: string, maxChars = 18): string {
  const dot = filename.lastIndexOf(".");
  const stem = dot > 0 ? filename.slice(0, dot) : filename;
  if (stem.length <= maxChars) return stem;
  return `${stem.slice(0, maxChars - 1)}…`;
}

export function formatBbox(bbox: [number, number, number, number]): string {
  const [x1, y1, x2, y2] = bbox;
  return `[${x1}, ${y1}, ${x2}, ${y2}]`;
}

export function getSeverityBadgeVariant(severity: string): BadgeProps["variant"] {
  switch (severity.toLowerCase()) {
    case "high":
      return "danger";
    case "medium":
      return "warning";
    case "low":
      return "info";
    case "informational":
      return "success";
    case "none":
    default:
      return "muted";
  }
}

export function getPriorityBadgeVariant(priority: OverallPriority): BadgeProps["variant"] {
  return getSeverityBadgeVariant(priority);
}

export function getMaintenanceRecommendation(
  priority: OverallPriority,
  detectedCodes: string[],
): { title: string; summary: string; actions: string[] } {
  const codeSet = new Set(detectedCodes);

  if (priority === "None") {
    return {
      title: "No visible defects detected",
      summary:
        "The model did not detect any road-damage classes at the current confidence threshold (0.25).",
      actions: [
        "No immediate repair dispatch indicated from this image alone.",
        "Continue routine visual monitoring; verify close-up potholes manually if lighting or angle is unusual.",
      ],
    };
  }

  if (priority === "Informational") {
    return {
      title: "Previously repaired surface observed",
      summary:
        "Only Repair regions were flagged. These are informational and carry a prototype risk weight of 0.",
      actions: [
        "Log patch condition for longitudinal tracking.",
        "Schedule follow-up visual check after heavy rain or high traffic cycles.",
      ],
    };
  }

  if (priority === "High") {
    const actions = [
      "Flag segment for prompt on-site engineering inspection.",
    ];
    if (codeSet.has("D40")) {
      actions.push("Assess pothole cavity depth/safety hazard and plan temporary patching if needed.");
    }
    if (codeSet.has("D20")) {
      actions.push("Evaluate underlying base stability where interconnected alligator cracking appears.");
    }
    actions.push("Consider temporary signage or traffic calming if located in active wheel paths.");
    return {
      title: "High inspection priority",
      summary:
        "High-weight damage categories (e.g., pothole or alligator cracking) or multiple defects contributed to a prototype score between 66 and 100.",
      actions,
    };
  }

  if (priority === "Medium") {
    return {
      title: "Scheduled maintenance review",
      summary:
        "Moderate cumulative risk indicators place this image in the 31–65 prototype priority band.",
      actions: [
        "Queue for planned field verification and preventive crack sealing.",
        "Monitor progression to prevent moisture ingress and widening cracks.",
      ],
    };
  }

  return {
    title: "Routine monitoring",
    summary:
      "Low-weight or sparse surface cracking produced a prototype score between 0 and 30.",
    actions: [
      "Record location in routine road-condition log.",
      "Bundle minor sealing work with upcoming corridor maintenance.",
    ],
  };
}
