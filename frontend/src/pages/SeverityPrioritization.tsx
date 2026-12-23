import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  BalanceScaleIcon,
  CheckmarkCircle02Icon,
  CloudIcon,
  File02Icon,
  InformationCircleIcon,
  LaptopIcon,
} from "@hugeicons/core-free-icons";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useInspection } from "@/context/InspectionContext";
import { fetchInspectionById } from "@/services/api";
import type { OverallPriority, UnifiedInspectionDetail } from "@/types/api";
import { cn } from "@/lib/utils";
import {
  DAMAGE_CLASSES,
  formatConfidence,
  formatTimestamp,
  getMaintenanceRecommendation,
  getPriorityBadgeVariant,
  getSeverityBadgeVariant,
} from "@/utils/formatting";

function scoreBarColor(priority: string): string {
  switch (priority) {
    case "High":
      return "bg-destructive";
    case "Medium":
      return "bg-warning";
    case "Low":
      return "bg-info";
    case "Informational":
      return "bg-success";
    default:
      return "bg-muted-foreground";
  }
}

export function SeverityPrioritization() {
  const { inspections, overviewSummary } = useInspection();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<UnifiedInspectionDetail | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);

  const assessedLocal = useMemo(
    () => inspections.filter((r) => r.severity_status === "assessed_prototype"),
    [inspections],
  );
  const unassessedCloud = useMemo(
    () => inspections.filter((r) => r.severity_status === "not_assessed_experimental"),
    [inspections],
  );

  const activeSummary = useMemo(() => {
    if (inspections.length === 0) return null;
    if (selectedId) {
      return inspections.find((r) => r.id === selectedId) ?? inspections[0];
    }
    return inspections[0];
  }, [inspections, selectedId]);

  useEffect(() => {
    if (!activeSummary) {
      setDetail(null);
      return;
    }
    const controller = new AbortController();
    setLoadingDetail(true);
    fetchInspectionById(activeSummary.id, controller.signal)
      .then((res) => setDetail(res))
      .catch(() => setDetail(null))
      .finally(() => setLoadingDetail(false));
    return () => controller.abort();
  }, [activeSummary]);

  const isCloudSelected = detail?.severity_status === "not_assessed_experimental";
  const recommendation =
    detail && !isCloudSelected
      ? getMaintenanceRecommendation(
          (detail.priority_label ?? "None") as OverallPriority,
          detail.detections.map((d) => d.original_class_name),
        )
      : null;

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h2 className="text-xl font-semibold tracking-tight text-foreground">
          Severity Prioritization
        </h2>
        <p className="mt-0.5 text-sm text-muted-foreground">
          Assessed Local YOLOv12s inspections use the backend prototype formula. Experimental cloud
          inspections are displayed transparently as <strong>Severity Not Assessed</strong>.
        </p>
      </div>

      {/* Separate counts — cloud NEVER included in severity averages */}
      <section className="grid gap-4 sm:grid-cols-2">
        <Card>
          <CardContent className="flex items-center justify-between p-5">
            <div>
              <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                Assessed Local Inspections
              </p>
              <p className="mt-1.5 text-2xl font-semibold text-foreground tabular-nums">
                {overviewSummary?.assessed_local_inspections ?? assessedLocal.length}
              </p>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Scored via prototype <code className="font-mono">severity.py</code> heuristic
              </p>
            </div>
            <span className="flex size-10 items-center justify-center rounded-lg bg-primary/22 text-primary-text">
              <HugeiconsIcon icon={LaptopIcon} size={20} />
            </span>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="flex items-center justify-between p-5">
            <div>
              <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                Unassessed Experimental Cloud
              </p>
              <p className="mt-1.5 text-2xl font-semibold text-foreground tabular-nums">
                {overviewSummary?.unassessed_cloud_inspections ?? unassessedCloud.length}
              </p>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Excluded from severity scores and charts
              </p>
            </div>
            <span className="flex size-10 items-center justify-center rounded-lg bg-sage/14 text-sage-text">
              <HugeiconsIcon icon={CloudIcon} size={20} />
            </span>
          </CardContent>
        </Card>
      </section>

      <Card className="border-warning/30 bg-warning/6">
        <CardContent className="flex items-start gap-3 p-4">
          <HugeiconsIcon
            icon={InformationCircleIcon}
            size={20}
            className="mt-0.5 shrink-0 text-warning-text"
          />
          <div className="text-xs leading-relaxed text-foreground/90">
            <strong className="font-semibold">Preliminary Visual-Risk Assessment:</strong> Local
            scores are prototype heuristics — <strong className="font-semibold">not</strong>{" "}
            certified engineering assessments. Cloud <code className="font-mono">road-damage-det-us3xf/1</code>{" "}
            outputs carry unvalidated 7-class labels and are <strong>never</strong> fed into the
            local severity formula or assigned fake priority scores.
          </div>
        </CardContent>
      </Card>

      {inspections.length > 0 ? (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs text-muted-foreground">Select inspection:</span>
            {inspections.slice(0, 12).map((rec) => {
              const isCloud = rec.severity_status === "not_assessed_experimental";
              const isActive = activeSummary?.id === rec.id;
              return (
                <button
                  key={rec.id}
                  type="button"
                  onClick={() => setSelectedId(rec.id)}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs transition-colors cursor-pointer",
                    isActive
                      ? isCloud
                        ? "border-sage bg-sage/14 font-medium text-foreground"
                        : "border-primary bg-primary/22 font-medium text-foreground"
                      : "border-border bg-card text-muted-foreground hover:bg-secondary hover:text-foreground",
                  )}
                >
                  <span className="max-w-[140px] truncate">{rec.original_filename}</span>
                  <Badge variant={isCloud ? "muted" : getPriorityBadgeVariant((rec.priority_label ?? "None") as OverallPriority)}>
                    {isCloud ? "Not Assessed" : rec.priority_score ?? 0}
                  </Badge>
                </button>
              );
            })}
          </div>

          {loadingDetail || !detail ? (
            <div className="rounded-xl border border-border bg-card p-8 text-center text-xs text-muted-foreground">
              Loading persisted inspection details…
            </div>
          ) : isCloudSelected ? (
            <Card className="border-sage/35">
              <CardHeader className="flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <CardTitle className="flex flex-wrap items-center gap-2">
                    <HugeiconsIcon icon={CloudIcon} size={18} className="text-sage-text" />
                    Severity Not Assessed
                    <Badge variant="warning">Experimental Cloud</Badge>
                  </CardTitle>
                  <CardDescription>
                    <span className="font-mono text-xs text-foreground">
                      {detail.original_filename}
                    </span>{" "}
                    · {detail.model_name} ({detail.model_id}) · {formatTimestamp(detail.created_at)}
                  </CardDescription>
                </div>
                <Button asChild size="sm" variant="outline">
                  <Link to={`/inspections/${detail.id}`}>
                    <HugeiconsIcon icon={File02Icon} size={14} />
                    Open Full Report
                  </Link>
                </Button>
              </CardHeader>
              <CardContent className="flex flex-col gap-4">
                <div className="rounded-lg border border-warning/30 bg-warning/8 p-4 text-xs leading-relaxed text-foreground">
                  The seven-class cloud model (<code className="font-mono">pothole</code>,{" "}
                  <code className="font-mono">alligator cracking</code>,{" "}
                  <code className="font-mono">edge cracking</code>,{" "}
                  <code className="font-mono">longitudinal cracking</code>,{" "}
                  <code className="font-mono">patching</code>,{" "}
                  <code className="font-mono">rutting</code>,{" "}
                  <code className="font-mono">transverse cracking</code>) has{" "}
                  <strong>not yet been validated</strong> against RoadVision&apos;s RDD2022 severity
                  methodology. Priority score is intentionally left empty (<code>NULL</code>) and
                  excluded from severity averages.
                </div>

                {detail.detections.length > 0 ? (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>#</TableHead>
                        <TableHead>Original Cloud Class</TableHead>
                        <TableHead>Confidence</TableHead>
                        <TableHead>Severity Status</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {detail.detections.map((det, idx) => (
                        <TableRow key={det.id}>
                          <TableCell className="font-mono text-xs text-muted-foreground">
                            {idx + 1}
                          </TableCell>
                          <TableCell className="font-medium text-foreground">
                            {det.original_class_name}
                          </TableCell>
                          <TableCell className="font-mono text-xs tabular-nums">
                            {formatConfidence(det.confidence)}
                          </TableCell>
                          <TableCell>
                            <Badge variant="muted">Severity Not Assessed</Badge>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                ) : (
                  <p className="text-xs text-muted-foreground">Zero cloud detections recorded.</p>
                )}
              </CardContent>
            </Card>
          ) : recommendation ? (
            <>
              <section className="grid gap-4 lg:grid-cols-3">
                <Card>
                  <CardHeader>
                    <CardTitle className="text-sm">Overall Priority Score</CardTitle>
                    <CardDescription className="truncate font-mono text-xs">
                      {detail.original_filename}
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="flex flex-col gap-4">
                    <div className="flex items-end justify-between">
                      <div className="text-4xl font-semibold tracking-tight text-foreground tabular-nums">
                        {detail.priority_score ?? 0}
                        <span className="ml-1 text-base font-normal text-muted-foreground">
                          / 100
                        </span>
                      </div>
                      <Badge
                        variant={getPriorityBadgeVariant(
                          (detail.priority_label ?? "None") as OverallPriority,
                        )}
                        className="px-2.5 py-1 text-xs font-semibold"
                      >
                        {detail.priority_label ?? "None"}
                      </Badge>
                    </div>

                    <div>
                      <div className="h-3 w-full overflow-hidden rounded-full bg-secondary">
                        <div
                          className={cn(
                            "h-full rounded-full transition-all duration-300",
                            scoreBarColor(detail.priority_label ?? "None"),
                          )}
                          style={{ width: `${detail.priority_score ?? 0}%` }}
                        />
                      </div>
                      <div className="mt-1.5 flex justify-between font-mono text-[10px] text-muted-foreground">
                        <span>0</span>
                        <span>30 Low</span>
                        <span>65 Med</span>
                        <span>100 High</span>
                      </div>
                    </div>

                    <Button asChild size="sm" variant="outline">
                      <Link to={`/inspections/${detail.id}`}>
                        <HugeiconsIcon icon={File02Icon} size={14} />
                        Open Full Report
                      </Link>
                    </Button>
                  </CardContent>
                </Card>

                <Card className="lg:col-span-2">
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <HugeiconsIcon
                        icon={CheckmarkCircle02Icon}
                        size={18}
                        className="text-primary-text"
                      />
                      {recommendation.title}
                    </CardTitle>
                    <CardDescription>{recommendation.summary}</CardDescription>
                  </CardHeader>
                  <CardContent>
                    <ul className="flex list-disc flex-col gap-2 pl-5 text-sm text-foreground/90">
                      {recommendation.actions.map((line) => (
                        <li key={line}>{line}</li>
                      ))}
                    </ul>
                  </CardContent>
                </Card>
              </section>

              {detail.detections.length > 0 ? (
                <Card>
                  <CardHeader>
                    <CardTitle>Individual Detection Severity Breakdown</CardTitle>
                    <CardDescription>
                      Stored local YOLOv12s severities and risk weights.
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>#</TableHead>
                          <TableHead>Class Code</TableHead>
                          <TableHead>Damage Type</TableHead>
                          <TableHead>Severity</TableHead>
                          <TableHead>Weight</TableHead>
                          <TableHead>Confidence</TableHead>
                          <TableHead>Weighted Term (w × c)</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {detail.detections.map((det, idx) => (
                          <TableRow key={det.id}>
                            <TableCell className="font-mono text-xs text-muted-foreground tabular-nums">
                              {idx + 1}
                            </TableCell>
                            <TableCell className="font-mono text-xs text-primary-text">
                              {det.original_class_name}
                            </TableCell>
                            <TableCell className="font-medium text-foreground">
                              {det.display_class_name}
                            </TableCell>
                            <TableCell>
                              <Badge variant={getSeverityBadgeVariant(det.severity_level ?? "None")}>
                                {det.severity_level ?? "—"}
                              </Badge>
                            </TableCell>
                            <TableCell className="font-mono text-xs tabular-nums">
                              {det.priority_weight ?? 0}
                            </TableCell>
                            <TableCell className="font-mono text-xs tabular-nums">
                              {formatConfidence(det.confidence)}
                            </TableCell>
                            <TableCell className="font-mono text-xs text-muted-foreground tabular-nums">
                              {((det.priority_weight ?? 0) * det.confidence).toFixed(4)}
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </CardContent>
                </Card>
              ) : null}
            </>
          ) : null}
        </>
      ) : (
        <EmptyState
          icon={BalanceScaleIcon}
          title="No inspections recorded yet"
          description="Analyze a road image to view local priority scores or unassessed experimental cloud records."
          action={
            <Button asChild size="sm">
              <Link to="/inspect">Run Road Inspection</Link>
            </Button>
          }
        />
      )}

      <Card>
        <CardHeader>
          <CardTitle>Local Damage Category Weights &amp; Formula</CardTitle>
          <CardDescription>
            Applies strictly to Local YOLOv12s (<code className="font-mono text-xs">backend/app/severity.py</code>).
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-5">
          <div className="rounded-lg border border-border bg-background/60 p-4 font-mono text-xs text-foreground">
            score = min(100, round(sum(weight × confidence) × 25))
            <div className="mt-2 font-sans text-muted-foreground">
              Active damage bands: <strong>0–30</strong> Low · <strong>31–65</strong> Medium ·{" "}
              <strong>66–100</strong> High · Zero detections: <strong>None</strong> · Repair only:{" "}
              <strong>Informational</strong>
            </div>
          </div>

          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Class Code</TableHead>
                <TableHead>Damage Category</TableHead>
                <TableHead>Category Severity</TableHead>
                <TableHead>Risk Weight</TableHead>
                <TableHead>Description</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {DAMAGE_CLASSES.map((item) => (
                <TableRow key={item.code}>
                  <TableCell className="font-mono text-xs text-foreground">{item.code}</TableCell>
                  <TableCell className="font-medium text-foreground">{item.name}</TableCell>
                  <TableCell>
                    <Badge variant={getSeverityBadgeVariant(item.severity)}>{item.severity}</Badge>
                  </TableCell>
                  <TableCell className="font-mono text-xs tabular-nums">{item.weight}</TableCell>
                  <TableCell className="whitespace-normal text-xs text-muted-foreground">
                    {item.description}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
