import type { InspectionRecord } from "@/types/api";

function escapeCsvCell(value: string | number): string {
  let raw = String(value);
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

export function downloadSessionReportCsv(records: InspectionRecord[]): void {
  const header = [
    "Inspection Timestamp",
    "Image Filename",
    "Image Width (px)",
    "Image Height (px)",
    "Total Detections",
    "Priority Score (0-100)",
    "Overall Priority",
    "Detected Class Codes",
  ];

  const rows = records.map((rec) => {
    const p = rec.prediction;
    const codes = p.detections.map((d) => `${d.class_code}(${d.confidence.toFixed(4)})`).join("; ");
    return [
      rec.timestamp,
      p.image_name,
      p.image_width,
      p.image_height,
      p.total_detections,
      p.priority_score,
      p.overall_priority,
      codes || "None",
    ].map(escapeCsvCell);
  });

  const csv = [header.map(escapeCsvCell).join(","), ...rows.map((r) => r.join(","))].join("\r\n");
  const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-");
  triggerCsvDownload(csv, `roadvision_session_report_${stamp}.csv`);
}

export function downloadSingleInspectionCsv(record: InspectionRecord): void {
  const p = record.prediction;
  const header = [
    "Inspection Timestamp",
    "Image Filename",
    "Detection #",
    "Class Index",
    "Class Code",
    "Damage Type",
    "Confidence",
    "BBox X1",
    "BBox Y1",
    "BBox X2",
    "BBox Y2",
    "Severity",
    "Priority Weight",
    "Overall Priority Score",
    "Overall Priority",
  ];

  const rows =
    p.detections.length > 0
      ? p.detections.map((det, idx) =>
          [
            record.timestamp,
            p.image_name,
            idx + 1,
            det.class_index,
            det.class_code,
            det.class_name,
            det.confidence.toFixed(4),
            det.bbox_xyxy[0],
            det.bbox_xyxy[1],
            det.bbox_xyxy[2],
            det.bbox_xyxy[3],
            det.severity,
            det.priority_weight,
            p.priority_score,
            p.overall_priority,
          ].map(escapeCsvCell),
        )
      : [
          [
            record.timestamp,
            p.image_name,
            0,
            "",
            "",
            "No Damage Detected",
            "",
            "",
            "",
            "",
            "",
            "None",
            0,
            p.priority_score,
            p.overall_priority,
          ].map(escapeCsvCell),
        ];

  const csv = [header.map(escapeCsvCell).join(","), ...rows.map((r) => r.join(","))].join("\r\n");
  const safeBase = p.image_name.replace(/\.[^.]+$/, "").replace(/[^A-Za-z0-9_-]+/g, "_") || "road";
  triggerCsvDownload(csv, `roadvision_${safeBase}_report.csv`);
}
