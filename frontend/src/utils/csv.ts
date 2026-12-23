import type { UnifiedInspectionDetail, UnifiedInspectionSummary } from "@/types/api";

function escapeCsvCell(value: string | number | null | undefined): string {
  let raw = value === null || value === undefined ? "" : String(value);
  // Defend spreadsheet software against CSV formula injection on untrusted filenames.
  if (/^[=+\-@\t\r]/.test(raw)) {
    raw = `'${raw}`;
  }
  if (/[",\r\n]/.test(raw)) {
    return `"${raw.replace(/"/g, '""')}"`;
  }
  return raw;
}

function triggerCsvDownload(csvText: string, filename: string): void {
  const blob = new Blob([csvText], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

/**
 * Client-side fallback CSV exporter preserving originating model & unassessed cloud fields.
 * Primary exports are served directly by `GET /api/inspections/export.csv` and
 * `GET /api/inspections/{id}/report?format=csv`.
 */
export function downloadUnifiedHistoryCsv(records: UnifiedInspectionSummary[]): void {
  const header = [
    "Inspection ID",
    "Timestamp (UTC)",
    "Inspection Mode",
    "Model Provider",
    "Model Name",
    "Model ID",
    "Image Filename",
    "Total Detections",
    "Severity Status",
    "Priority Score (0-100)",
    "Priority Label",
  ];

  const rows = records.map((rec) => {
    const isCloud = rec.severity_status === "not_assessed_experimental";
    return [
      rec.id,
      rec.created_at,
      rec.inspection_mode,
      rec.model_provider,
      rec.model_name,
      rec.model_id,
      rec.original_filename,
      rec.total_detections,
      isCloud ? "Not Assessed (Experimental)" : "Assessed (Prototype)",
      isCloud ? "" : (rec.priority_score ?? ""),
      isCloud ? "Not Assessed" : (rec.priority_label ?? ""),
    ].map(escapeCsvCell);
  });

  const csv = [header.map(escapeCsvCell).join(","), ...rows.map((r) => r.join(","))].join("\r\n");
  const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-");
  triggerCsvDownload(csv, `roadvision_history_${stamp}.csv`);
}

export function downloadSingleUnifiedCsv(detail: UnifiedInspectionDetail): void {
  const isCloud = detail.severity_status === "not_assessed_experimental";
  const header = [
    "Inspection ID",
    "Timestamp (UTC)",
    "Model Provider",
    "Model Name",
    "Model ID",
    "Image Filename",
    "Original Class Name",
    "Display Class Name",
    "Confidence",
    "BBox X1",
    "BBox Y1",
    "BBox X2",
    "BBox Y2",
    "Severity Status",
    "Detection Severity",
    "Overall Priority Score",
  ];

  const rows = detail.detections.map((det) =>
    [
      detail.id,
      detail.created_at,
      detail.model_provider,
      detail.model_name,
      detail.model_id,
      detail.original_filename,
      det.original_class_name,
      det.display_class_name,
      det.confidence.toFixed(4),
      det.bbox_xyxy[0],
      det.bbox_xyxy[1],
      det.bbox_xyxy[2],
      det.bbox_xyxy[3],
      isCloud ? "Not Assessed (Experimental)" : "Assessed (Prototype)",
      isCloud ? "Not Assessed" : (det.severity_level ?? ""),
      isCloud ? "" : (detail.priority_score ?? ""),
    ].map(escapeCsvCell),
  );

  const csv = [header.map(escapeCsvCell).join(","), ...rows.map((r) => r.join(","))].join("\r\n");
  const safeBase =
    detail.original_filename.replace(/\.[^.]+$/, "").replace(/[^A-Za-z0-9_-]+/g, "_") || "road";
  triggerCsvDownload(csv, `roadvision_${safeBase}_${detail.id.slice(0, 8)}.csv`);
}
