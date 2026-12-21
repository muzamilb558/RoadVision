import { Link } from "react-router-dom";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  BalanceScaleIcon,
  CheckmarkCircle02Icon,
  InformationCircleIcon,
} from "@hugeicons/core-free-icons";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useInspection } from "@/context/InspectionContext";
import { cn } from "@/lib/utils";
import {
  DAMAGE_CLASSES,
  formatConfidence,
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
  const { records, activeRecord, selectRecord } = useInspection();

  const recommendation = activeRecord
    ? getMaintenanceRecommendation(
        activeRecord.prediction.overall_priority,
        activeRecord.prediction.detections.map((d) => d.class_code),
      )
    : null;

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h2 className="text-xl font-semibold tracking-tight text-foreground">
          Severity Prioritization
        </h2>
        <p className="mt-0.5 text-sm text-muted-foreground">
          Displays exact priority scores and severities returned by the RoadVision FastAPI backend.
        </p>
      </div>

      <Card className="border-warning/30 bg-warning/6">
        <CardContent className="flex items-start gap-3 p-4">
          <HugeiconsIcon
            icon={InformationCircleIcon}
            size={20}
            className="mt-0.5 shrink-0 text-warning"
          />
          <div className="text-xs leading-relaxed text-foreground/90">
            <strong className="font-semibold">Preliminary Visual-Risk Assessment:</strong> This
            score is a prototype ranking heuristic for demonstration — it is{" "}
            <strong className="font-semibold">not</strong> a certified structural or civil
            engineering assessment. Detector <em>confidence</em> reflects statistical prediction
            certainty, not physical pothole depth or crack width.
          </div>
        </CardContent>
      </Card>

      {activeRecord && recommendation ? (
        <>
          {records.length > 1 ? (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs text-muted-foreground">Inspection:</span>
              {records.map((rec) => (
                <button
                  key={rec.id}
                  type="button"
                  onClick={() => selectRecord(rec.id)}
                  className={cn(
                    "rounded-lg border px-3 py-1.5 text-xs transition-colors cursor-pointer",
                    rec.id === activeRecord.id
                      ? "border-primary bg-primary/14 font-medium text-foreground"
                      : "border-border bg-card text-muted-foreground hover:bg-secondary hover:text-foreground",
                  )}
                >
                  {rec.prediction.image_name} ({rec.prediction.priority_score})
                </button>
              ))}
            </div>
          ) : null}

          <section className="grid gap-4 lg:grid-cols-3">
            <Card>
              <CardHeader>
                <CardTitle className="text-sm">Overall Priority Score</CardTitle>
                <CardDescription className="truncate font-mono text-xs">
                  {activeRecord.prediction.image_name}
                </CardDescription>
              </CardHeader>
              <CardContent className="flex flex-col gap-4">
                <div className="flex items-end justify-between">
                  <div className="text-4xl font-semibold tracking-tight text-foreground tabular-nums">
                    {activeRecord.prediction.priority_score}
                    <span className="ml-1 text-base font-normal text-muted-foreground">/ 100</span>
                  </div>
                  <Badge
                    variant={getPriorityBadgeVariant(activeRecord.prediction.overall_priority)}
                    className="px-2.5 py-1 text-xs font-semibold"
                  >
                    {activeRecord.prediction.overall_priority}
                  </Badge>
                </div>

                <div>
                  <div className="h-3 w-full overflow-hidden rounded-full bg-secondary">
                    <div
                      className={cn(
                        "h-full rounded-full transition-all duration-300",
                        scoreBarColor(activeRecord.prediction.overall_priority),
                      )}
                      style={{ width: `${activeRecord.prediction.priority_score}%` }}
                    />
                  </div>
                  <div className="mt-1.5 flex justify-between font-mono text-[10px] text-muted-foreground">
                    <span>0</span>
                    <span>30 Low</span>
                    <span>65 Med</span>
                    <span>100 High</span>
                  </div>
                </div>

                <p className="text-xs text-muted-foreground">
                  Value read verbatim from backend{" "}
                  <code className="font-mono text-foreground">priority_score</code> and{" "}
                  <code className="font-mono text-foreground">overall_priority</code> fields.
                </p>
              </CardContent>
            </Card>

            <Card className="lg:col-span-2">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <HugeiconsIcon
                    icon={CheckmarkCircle02Icon}
                    size={18}
                    className="text-primary"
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

          {activeRecord.prediction.detections.length > 0 ? (
            <Card>
              <CardHeader>
                <CardTitle>Individual Detection Severity Breakdown</CardTitle>
                <CardDescription>
                  Each detection carries its backend-assigned category severity and risk weight.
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
                    {activeRecord.prediction.detections.map((det, idx) => (
                      <TableRow key={`${det.class_code}-${idx}-${det.bbox_xyxy.join("-")}`}>
                        <TableCell className="font-mono text-xs text-muted-foreground tabular-nums">
                          {idx + 1}
                        </TableCell>
                        <TableCell className="font-mono text-xs text-primary">
                          {det.class_code}
                        </TableCell>
                        <TableCell className="font-medium text-foreground">
                          {det.class_name}
                        </TableCell>
                        <TableCell>
                          <Badge variant={getSeverityBadgeVariant(det.severity)}>
                            {det.severity}
                          </Badge>
                        </TableCell>
                        <TableCell className="font-mono text-xs tabular-nums">
                          {det.priority_weight}
                        </TableCell>
                        <TableCell className="font-mono text-xs tabular-nums">
                          {formatConfidence(det.confidence)}
                        </TableCell>
                        <TableCell className="font-mono text-xs text-muted-foreground tabular-nums">
                          {(det.priority_weight * det.confidence).toFixed(4)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          ) : null}
        </>
      ) : (
        <EmptyState
          icon={BalanceScaleIcon}
          title="No inspection scored yet"
          description="Analyze a road image to view its backend-calculated priority score, category breakdown, and maintenance recommendations."
          action={
            <Button asChild size="sm">
              <Link to="/inspect">Run Road Inspection</Link>
            </Button>
          }
        />
      )}

      <Card>
        <CardHeader>
          <CardTitle>Damage Category Weights &amp; Calculation Methodology</CardTitle>
          <CardDescription>
            Reference documentation mirroring <code className="font-mono text-xs">backend/app/severity.py</code>.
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
