import {
  InteractiveBboxSvg,
  fromUnifiedDetections,
} from "@/components/inspection/InteractiveBboxImage";
import type { OverallPriority, UnifiedInspectionDetail } from "@/types/api";
import {
  computeSeverityV2Term,
  formatBbox,
  formatConfidence,
  formatCoords,
  formatTimestamp,
  getMaintenanceRecommendation,
  getModeBadgeLabel,
} from "@/utils/formatting";

interface InspectionPrintSheetProps {
  detail: UnifiedInspectionDetail;
  originalUrl: string;
}

/**
 * Print-only 1-page engineering maintenance work order (`hidden print:block`).
 * Styled explicitly for crisp white paper export via `window.print()` -> Save as PDF,
 * even when the user is viewing the app in Dark Mode.
 */
export function InspectionPrintSheet({ detail, originalUrl }: InspectionPrintSheetProps) {
  const isCloud = detail.severity_status === "not_assessed_experimental";
  const overlayDets = fromUnifiedDetections(detail.detections, isCloud);

  const rawWeightedScore = !isCloud
    ? detail.detections.reduce((sum, d) => {
        const areaFrac =
          detail.image_width > 0 && detail.image_height > 0
            ? (Math.max(0, d.bbox_xyxy[2] - d.bbox_xyxy[0]) *
                Math.max(0, d.bbox_xyxy[3] - d.bbox_xyxy[1])) /
              (detail.image_width * detail.image_height)
            : 0;
        return sum + computeSeverityV2Term(d.priority_weight ?? 0, d.confidence, areaFrac).term;
      }, 0)
    : 0;
  const coordsText = formatCoords(detail.latitude, detail.longitude);

  const recommendation = !isCloud
    ? getMaintenanceRecommendation(
        (detail.priority_label ?? "None") as OverallPriority,
        detail.detections.map((d) => d.original_class_name),
      )
    : null;

  return (
    <section
      aria-label="Printable maintenance work order"
      className="rv-print-sheet hidden bg-white text-neutral-900 print:block"
    >
      {/* Header */}
      <header className="flex items-start justify-between gap-4 border-b-2 border-[#38664a] pb-3">
        <div>
          <p className="text-[10px] font-bold tracking-widest text-[#38664a] uppercase">
            RoadVision · Maintenance Work Order
          </p>
          <h2 className="mt-0.5 text-xl font-bold text-neutral-900">
            {detail.original_filename}
          </h2>
          <p className="mt-0.5 font-mono text-[10px] text-neutral-600">
            ID: {detail.id} · {detail.image_width}×{detail.image_height} px
          </p>
          {detail.location_name || coordsText ? (
            <p className="mt-0.5 text-[10px] text-neutral-700">
              <strong>Location:</strong> {detail.location_name ?? "Tagged GPS"}
              {coordsText ? ` (${coordsText})` : ""}
            </p>
          ) : null}
        </div>
        <div className="text-right text-[10px] text-neutral-700">
          <div className="inline-block rounded border border-[#38664a] bg-[#eaf1ea] px-2 py-0.5 font-semibold text-[#234931]">
            {getModeBadgeLabel(detail.inspection_mode)} · {detail.model_name}
          </div>
          <p className="mt-1">Analyzed: {formatTimestamp(detail.created_at)}</p>
          {isCloud && detail.cloud_consent_timestamp ? (
            <p className="text-neutral-600">
              Consent: {formatTimestamp(detail.cloud_consent_timestamp)}
            </p>
          ) : null}
        </div>
      </header>

      {/* Side-by-side Original + Vector SVG Annotated */}
      <div className="mt-3 grid grid-cols-2 gap-3">
        <div className="rounded border border-neutral-300 p-1.5">
          <p className="mb-1 text-[10px] font-semibold text-neutral-700">Original Road Image</p>
          <div className="relative flex aspect-[4/3] items-center justify-center overflow-hidden bg-neutral-100">
            <img
              src={originalUrl}
              alt={`Original ${detail.original_filename}`}
              className="h-full w-full object-contain"
            />
          </div>
        </div>
        <div className="rounded border border-neutral-300 p-1.5">
          <p className="mb-1 text-[10px] font-semibold text-neutral-700">
            Detected Damage Overlay ({detail.total_detections}{" "}
            {detail.total_detections === 1 ? "box" : "boxes"})
          </p>
          <div className="relative flex aspect-[4/3] items-center justify-center overflow-hidden bg-neutral-100">
            <img
              src={originalUrl}
              alt={`Annotated ${detail.original_filename}`}
              className="h-full w-full object-contain"
            />
            {detail.image_width > 0 && detail.image_height > 0 && overlayDets.length > 0 ? (
              <InteractiveBboxSvg
                detections={overlayDets}
                imageWidth={detail.image_width}
                imageHeight={detail.image_height}
                showBoxes
                showLabels
                interactive={false}
              />
            ) : null}
          </div>
        </div>
      </div>

      {/* Priority Summary */}
      <div className="mt-3 rounded border border-neutral-300 bg-neutral-50 p-3">
        {isCloud ? (
          <div>
            <p className="text-xs font-bold text-amber-800">
              Severity: Not Assessed — Experimental Cloud Model
            </p>
            <p className="mt-1 text-[10px] leading-relaxed text-neutral-700">
              Original seven-class cloud labels from{" "}
              <span className="font-mono">{detail.model_id}</span> are preserved verbatim.
              Prototype RDD2022 severity scoring is intentionally not applied.
            </p>
          </div>
        ) : (
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0 flex-1">
              <p className="text-[10px] font-bold tracking-wide text-[#38664a] uppercase">
                Priority Summary &amp; Recommended Actions
              </p>
              <p className="mt-0.5 text-xs font-bold text-neutral-900">
                {recommendation?.title ?? "Assessment Complete"}
              </p>
              {recommendation ? (
                <ul className="mt-1 list-disc space-y-0.5 pl-4 text-[10px] text-neutral-700">
                  {recommendation.actions.map((action) => (
                    <li key={action}>{action}</li>
                  ))}
                </ul>
              ) : null}
            </div>
            <div className="shrink-0 rounded border border-neutral-300 bg-white px-3 py-2 text-center">
              <p className="text-[9px] font-semibold tracking-wide text-neutral-500 uppercase">
                Priority Score
              </p>
              <p className="text-2xl font-bold leading-tight text-neutral-900 tabular-nums">
                {detail.priority_score ?? 0}
                <span className="text-xs font-normal text-neutral-500">/100</span>
              </p>
              <p className="mt-0.5 text-[10px] font-semibold text-[#38664a]">
                {detail.priority_label ?? "None"}
              </p>
              {rawWeightedScore > 0 ? (
                <p className="mt-0.5 text-[9px] text-neutral-600">
                  Raw v2: {rawWeightedScore.toFixed(2)}
                </p>
              ) : null}
            </div>
          </div>
        )}
      </div>

      {/* Persisted Detections Table */}
      <div className="mt-3">
        <p className="mb-1.5 text-[10px] font-bold tracking-wide text-neutral-700 uppercase">
          Persisted Detections ({detail.detections.length})
        </p>
        {detail.detections.length === 0 ? (
          <p className="rounded border border-neutral-300 p-2 text-[10px] text-neutral-600">
            Zero detections recorded for this inspection.
          </p>
        ) : (
          <table className="w-full border-collapse text-[10px]">
            <thead>
              <tr className="border-y border-neutral-400 bg-neutral-100 text-left">
                <th className="px-2 py-1 font-semibold">#</th>
                <th className="px-2 py-1 font-semibold">Class</th>
                <th className="px-2 py-1 font-semibold">Confidence</th>
                <th className="px-2 py-1 font-semibold">Bounding Box [x1, y1, x2, y2]</th>
                <th className="px-2 py-1 font-semibold">Severity</th>
                <th className="px-2 py-1 text-right font-semibold">Weight</th>
              </tr>
            </thead>
            <tbody>
              {detail.detections.map((det, idx) => (
                <tr key={det.id} className="border-b border-neutral-200">
                  <td className="px-2 py-1 font-mono text-neutral-600">{idx + 1}</td>
                  <td className="px-2 py-1 font-medium text-neutral-900">
                    <span className="font-mono">{det.original_class_name}</span>
                    {det.display_class_name && det.display_class_name !== det.original_class_name
                      ? ` (${det.display_class_name})`
                      : ""}
                  </td>
                  <td className="px-2 py-1 font-mono tabular-nums">
                    {formatConfidence(det.confidence)}
                  </td>
                  <td className="px-2 py-1 font-mono text-neutral-700">
                    {formatBbox(det.bbox_xyxy)}
                  </td>
                  <td className="px-2 py-1">{det.severity_level ?? "Not assessed"}</td>
                  <td className="px-2 py-1 text-right font-mono tabular-nums">
                    {det.priority_weight ?? "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Footer Disclaimer */}
      <footer className="mt-4 border-t border-neutral-300 pt-2 text-[9px] text-neutral-600">
        <strong>Engineering Disclaimer:</strong> Local priority scores use the{" "}
        <span className="font-mono">v2_area_smooth</span> prototype visual-risk heuristic (
        <span className="font-mono">min(100, round(100 × (1 − e^(−0.22 × raw))))</span>) — not
        certified civil-engineering standards. Verify defects on-site prior to maintenance dispatch.
      </footer>
    </section>
  );
}
