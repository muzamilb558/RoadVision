import { Link, useNavigate } from "react-router-dom";
import { HugeiconsIcon, type IconSvgElement } from "@hugeicons/react";
import {
  Activity01Icon,
  Alert02Icon,
  AlertCircleIcon,
  ArrowRight01Icon,
  Camera01Icon,
  CheckmarkCircle02Icon,
  Clock01Icon,
  DashboardSquare01Icon,
  RefreshIcon,
  ServerStack01Icon,
  Target02Icon,
} from "@hugeicons/core-free-icons";
import {
  DamageCategoryChart,
  SeverityDistributionChart,
} from "@/components/dashboard/SessionCharts";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useInspection } from "@/context/InspectionContext";
import { formatTimestamp, getPriorityBadgeVariant } from "@/utils/formatting";

interface KpiCardProps {
  label: string;
  value: number;
  note: string;
  icon: IconSvgElement;
  accent?: string;
}

function KpiCard({
  label,
  value,
  note,
  icon,
  accent = "text-primary bg-primary/14",
}: KpiCardProps) {
  return (
    <Card>
      <CardContent className="flex items-start justify-between gap-4 p-5">
        <div className="min-w-0">
          <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
            {label}
          </p>
          <p className="mt-2 text-2xl font-semibold tracking-tight text-foreground tabular-nums">
            {value}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">{note}</p>
        </div>
        <div className={`flex size-10 shrink-0 items-center justify-center rounded-lg ${accent}`}>
          <HugeiconsIcon icon={icon} size={20} />
        </div>
      </CardContent>
    </Card>
  );
}

export function Overview() {
  const navigate = useNavigate();
  const {
    records,
    selectRecord,
    healthState: { health, connectionState, error, lastChecked, refresh },
  } = useInspection();

  const totalImages = records.length;
  const totalDetections = records.reduce((sum, rec) => sum + rec.prediction.total_detections, 0);
  const highCount = records.filter((rec) => rec.prediction.overall_priority === "High").length;
  const mediumCount = records.filter((rec) => rec.prediction.overall_priority === "Medium").length;
  const lowCount = records.filter((rec) => rec.prediction.overall_priority === "Low").length;
  const recent = records.slice(0, 6);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-foreground">
            Inspection Overview
          </h2>
          <p className="mt-0.5 text-sm text-muted-foreground">
            Session-based metrics computed strictly from real YOLOv12s inspections in this browser
            session.
          </p>
        </div>
        <Badge variant="muted">Session-based · Resets on refresh</Badge>
      </div>

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <KpiCard
          label="Images Analyzed"
          value={totalImages}
          note="Current session"
          icon={Camera01Icon}
        />
        <KpiCard
          label="Total Detections"
          value={totalDetections}
          note="Across all uploads"
          icon={Target02Icon}
          accent="text-info bg-info/14"
        />
        <KpiCard
          label="High Priority"
          value={highCount}
          note="Score 66–100"
          icon={Alert02Icon}
          accent="text-destructive bg-destructive/14"
        />
        <KpiCard
          label="Medium Priority"
          value={mediumCount}
          note="Score 31–65"
          icon={AlertCircleIcon}
          accent="text-warning bg-warning/14"
        />
        <KpiCard
          label="Low Priority"
          value={lowCount}
          note="Score 0–30"
          icon={CheckmarkCircle02Icon}
          accent="text-success bg-success/14"
        />
      </section>

      <section className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Damage Category Distribution</CardTitle>
            <CardDescription>
              Cumulative counts by RDD2022 class code (D00, D10, D20, D40, Repair).
            </CardDescription>
          </CardHeader>
          <CardContent>
            {totalDetections > 0 ? (
              <DamageCategoryChart records={records} />
            ) : (
              <EmptyState
                icon={DashboardSquare01Icon}
                title="No detections yet"
                description="Analyze a road photograph containing visible damage to populate category counts."
                className="py-10"
              />
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Severity Distribution</CardTitle>
            <CardDescription>
              Individual detection counts grouped by backend prototype severity label.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {totalDetections > 0 ? (
              <SeverityDistributionChart records={records} />
            ) : (
              <EmptyState
                icon={Activity01Icon}
                title="No severity data yet"
                description="Severity charts update automatically after each inspection."
                className="py-10"
              />
            )}
          </CardContent>
        </Card>
      </section>

      <section className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader className="flex-row items-center justify-between gap-2">
            <div>
              <CardTitle>Recent Inspection Activity</CardTitle>
              <CardDescription>Latest road photographs analyzed during this session.</CardDescription>
            </div>
            {records.length > 0 ? (
              <Button asChild variant="ghost" size="sm">
                <Link to="/reports">
                  All Reports
                  <HugeiconsIcon icon={ArrowRight01Icon} size={14} />
                </Link>
              </Button>
            ) : null}
          </CardHeader>
          <CardContent>
            {recent.length > 0 ? (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Image</TableHead>
                    <TableHead>Detections</TableHead>
                    <TableHead>Score</TableHead>
                    <TableHead>Priority</TableHead>
                    <TableHead>Analyzed</TableHead>
                    <TableHead />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {recent.map((rec) => (
                    <TableRow key={rec.id}>
                      <TableCell className="max-w-[200px] truncate font-medium text-foreground">
                        {rec.prediction.image_name}
                      </TableCell>
                      <TableCell className="font-mono text-xs tabular-nums">
                        {rec.prediction.total_detections}
                      </TableCell>
                      <TableCell className="font-mono text-xs tabular-nums">
                        {rec.prediction.priority_score}
                      </TableCell>
                      <TableCell>
                        <Badge variant={getPriorityBadgeVariant(rec.prediction.overall_priority)}>
                          {rec.prediction.overall_priority}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {formatTimestamp(rec.timestamp)}
                      </TableCell>
                      <TableCell className="text-right">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => {
                            selectRecord(rec.id);
                            navigate("/inspect");
                          }}
                        >
                          Open
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            ) : (
              <EmptyState
                icon={Clock01Icon}
                title="No inspections recorded yet"
                description="Run your first road damage inspection to review results, bounding boxes, and priority scores here."
                action={
                  <Button asChild size="sm">
                    <Link to="/inspect">Open Road Inspection</Link>
                  </Button>
                }
              />
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex-row items-start justify-between gap-2">
            <div>
              <CardTitle>Backend &amp; Model Status</CardTitle>
              <CardDescription>Live FastAPI health check.</CardDescription>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={() => void refresh()}
              aria-label="Refresh backend status"
            >
              <HugeiconsIcon
                icon={RefreshIcon}
                size={16}
                className={connectionState === "checking" ? "animate-spin" : undefined}
              />
            </Button>
          </CardHeader>
          <CardContent className="flex flex-col gap-3 text-sm">
            <div className="flex items-center justify-between rounded-lg border border-border bg-background/50 px-3.5 py-2.5">
              <span className="flex items-center gap-2 text-xs text-muted-foreground">
                <HugeiconsIcon icon={ServerStack01Icon} size={15} />
                Connection
              </span>
              <Badge
                variant={
                  connectionState === "online"
                    ? "success"
                    : connectionState === "degraded"
                      ? "warning"
                      : connectionState === "checking"
                        ? "muted"
                        : "danger"
                }
              >
                {connectionState === "online"
                  ? "Connected"
                  : connectionState === "degraded"
                    ? "Degraded"
                    : connectionState === "checking"
                      ? "Checking"
                      : "Offline"}
              </Badge>
            </div>

            <div className="flex items-center justify-between gap-2 rounded-lg border border-border bg-background/50 px-3.5 py-2.5 text-xs">
              <span className="text-muted-foreground">Model status</span>
              <span className="font-mono font-medium text-foreground">
                {health?.model_status ?? "unavailable"}
              </span>
            </div>

            <div className="flex items-center justify-between gap-2 rounded-lg border border-border bg-background/50 px-3.5 py-2.5 text-xs">
              <span className="text-muted-foreground">Device</span>
              <span className="font-mono font-medium text-foreground">
                {health?.device ?? "—"}
              </span>
            </div>

            <div className="rounded-lg border border-border bg-background/50 px-3.5 py-2.5 text-xs">
              <div className="text-muted-foreground">Model identifier</div>
              <div className="mt-1 truncate font-mono font-medium text-foreground">
                {health?.model_id ?? "rezzzq/yolo12s-road-damage-rdd2022"}
              </div>
            </div>

            {error ? (
              <p className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
                {error}
              </p>
            ) : null}

            {lastChecked ? (
              <p className="text-[11px] text-muted-foreground">
                Last checked: {formatTimestamp(lastChecked)}
              </p>
            ) : null}
          </CardContent>
        </Card>
      </section>
    </div>
  );
}
