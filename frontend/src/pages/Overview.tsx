import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { HugeiconsIcon, type IconSvgElement } from "@hugeicons/react";
import {
  Activity01Icon,
  Alert02Icon,
  ArrowRight01Icon,
  Camera01Icon,
  Clock01Icon,
  CloudIcon,
  DashboardSquare01Icon,
  Database01Icon,
  LaptopIcon,
  RefreshIcon,
  ServerStack01Icon,
  Target02Icon,
} from "@hugeicons/core-free-icons";
import {
  CloudDamageCategoryChart,
  LocalDamageCategoryChart,
  ModelDistributionChart,
  SeverityDistributionChart,
} from "@/components/dashboard/SessionCharts";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useInspection } from "@/context/InspectionContext";
import { cn } from "@/lib/utils";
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
  accent = "text-primary-text bg-primary/22",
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

type ActivityFilter = "all" | "standard" | "experimental_cloud";

export function Overview() {
  const {
    overviewSummary,
    loadingHistory,
    historyError,
    refreshAll,
    cloudStatus,
    healthState: { health, connectionState, error, lastChecked, refresh },
  } = useInspection();
  const [activityFilter, setActivityFilter] = useState<ActivityFilter>("all");

  const filteredRecent = useMemo(() => {
    const items = overviewSummary?.recent_inspections ?? [];
    if (activityFilter === "all") return items;
    return items.filter((item) => item.inspection_mode === activityFilter);
  }, [overviewSummary, activityFilter]);

  const totalInspections = overviewSummary?.total_inspections ?? 0;
  const localInspections = overviewSummary?.local_inspections ?? 0;
  const cloudInspections = overviewSummary?.cloud_inspections ?? 0;
  const totalDetections = overviewSummary?.total_detections ?? 0;
  const localDetections = overviewSummary?.local_detections ?? 0;
  const cloudDetections = overviewSummary?.cloud_detections ?? 0;
  const unassessedCloud = overviewSummary?.unassessed_cloud_inspections ?? 0;
  const hasLocalSeverityData = Object.keys(overviewSummary?.severity_distribution_detections ?? {}).length > 0;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-foreground">
            Unified Inspection Overview
          </h2>
          <p className="mt-0.5 text-sm text-muted-foreground">
            Persistent SQLite metrics across both Local YOLOv12s and Experimental Cloud Road Damage
            DET inspections.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Badge variant="sage">
            <HugeiconsIcon icon={Database01Icon} size={12} />
            Persistent SQLite
          </Badge>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void refreshAll()}
            disabled={loadingHistory}
          >
            <HugeiconsIcon
              icon={RefreshIcon}
              size={14}
              className={loadingHistory ? "animate-spin" : undefined}
            />
            Refresh
          </Button>
        </div>
      </div>

      {historyError ? (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-destructive/35 bg-destructive/10 px-4 py-3 text-sm text-destructive-text"
        >
          <HugeiconsIcon icon={Alert02Icon} size={18} className="mt-0.5 shrink-0" />
          <span>{historyError}</span>
        </div>
      ) : null}

      {loadingHistory && !overviewSummary ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-28 w-full rounded-xl" />
          ))}
        </div>
      ) : (
        <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
          <KpiCard
            label="Total Inspections"
            value={totalInspections}
            note={`${overviewSummary?.completed_inspections ?? 0} completed`}
            icon={Camera01Icon}
          />
          <KpiCard
            label="Local YOLOv12s"
            value={localInspections}
            note={`${localDetections} detections · assessed`}
            icon={LaptopIcon}
            accent="text-primary-text bg-primary/22"
          />
          <KpiCard
            label="Cloud Road DET"
            value={cloudInspections}
            note={`${cloudDetections} detections · experimental`}
            icon={CloudIcon}
            accent="text-sage-text bg-sage/14"
          />
          <KpiCard
            label="Total Defects"
            value={totalDetections}
            note="Separate taxonomies"
            icon={Target02Icon}
            accent="text-foreground bg-secondary"
          />
          <KpiCard
            label="Cloud Unassessed"
            value={unassessedCloud}
            note="Awaiting severity validation"
            icon={Alert02Icon}
            accent="text-warning-text bg-warning/14"
          />
        </section>
      )}

      <section className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Model Usage Distribution</CardTitle>
            <CardDescription>Share of persisted inspections by originating model.</CardDescription>
          </CardHeader>
          <CardContent>
            {overviewSummary && overviewSummary.model_distribution.length > 0 ? (
              <ModelDistributionChart items={overviewSummary.model_distribution} />
            ) : (
              <EmptyState
                icon={DashboardSquare01Icon}
                title="No inspections recorded yet"
                description="Run a local or opt-in cloud inspection to populate model usage."
                className="py-10"
              />
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Local Severity Distribution</CardTitle>
            <CardDescription>
              Strictly assessed Local YOLOv12s detections (unassessed cloud records excluded).
            </CardDescription>
          </CardHeader>
          <CardContent>
            {hasLocalSeverityData && overviewSummary ? (
              <SeverityDistributionChart counts={overviewSummary.severity_distribution_detections} />
            ) : (
              <EmptyState
                icon={Activity01Icon}
                title="No assessed local severity data yet"
                description="Complete a Standard YOLOv12s inspection to populate severity counts."
                className="py-10"
              />
            )}
          </CardContent>
        </Card>
      </section>

      <section className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Local RDD2022 Categories</CardTitle>
            <CardDescription>
              Native classes from YOLOv12s (D00, D10, D20, D40, Repair) — never mixed with cloud.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {localDetections > 0 && overviewSummary ? (
              <LocalDamageCategoryChart counts={overviewSummary.local_category_counts} />
            ) : (
              <EmptyState
                icon={LaptopIcon}
                title="No local detections yet"
                description="Local RDD2022 category counts appear here after Standard inspections."
                className="py-10"
              />
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Cloud Original Categories</CardTitle>
            <CardDescription>
              Raw classes from road-damage-det-us3xf/1 (preserved verbatim, separate chart).
            </CardDescription>
          </CardHeader>
          <CardContent>
            {cloudDetections > 0 && overviewSummary ? (
              <CloudDamageCategoryChart counts={overviewSummary.cloud_category_counts} />
            ) : (
              <EmptyState
                icon={CloudIcon}
                title="No cloud detections yet"
                description="Opt-in experimental cloud detections appear separately here."
                className="py-10"
              />
            )}
          </CardContent>
        </Card>
      </section>

      <section className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader className="flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle>Recent Inspection Activity</CardTitle>
              <CardDescription>Latest persisted records across both models.</CardDescription>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: "all", label: "All" },
                  { id: "standard", label: "Local" },
                  { id: "experimental_cloud", label: "Cloud" },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActivityFilter(tab.id)}
                  className={cn(
                    "rounded-md border px-2.5 py-1 text-xs transition-colors cursor-pointer",
                    activityFilter === tab.id
                      ? "border-primary bg-primary/22 font-medium text-primary-text"
                      : "border-border bg-background/60 text-muted-foreground hover:text-foreground",
                  )}
                >
                  {tab.label}
                </button>
              ))}
              {totalInspections > 0 ? (
                <Button asChild variant="ghost" size="sm">
                  <Link to="/reports">
                    All Reports
                    <HugeiconsIcon icon={ArrowRight01Icon} size={14} />
                  </Link>
                </Button>
              ) : null}
            </div>
          </CardHeader>
          <CardContent>
            {filteredRecent.length > 0 ? (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Image</TableHead>
                    <TableHead>Model</TableHead>
                    <TableHead>Det.</TableHead>
                    <TableHead>Severity / Priority</TableHead>
                    <TableHead>Analyzed</TableHead>
                    <TableHead />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredRecent.map((rec) => {
                    const isCloud = rec.inspection_mode === "experimental_cloud";
                    return (
                      <TableRow key={rec.id}>
                        <TableCell className="max-w-[180px] truncate font-medium text-foreground">
                          <Link
                            to={`/inspections/${rec.id}`}
                            className="hover:text-primary-text hover:underline"
                          >
                            {rec.original_filename}
                          </Link>
                        </TableCell>
                        <TableCell>
                          <Badge variant={isCloud ? "sage" : "default"}>
                            {isCloud ? "Cloud YOLOv8n" : "Local YOLOv12s"}
                          </Badge>
                        </TableCell>
                        <TableCell className="font-mono text-xs tabular-nums">
                          {rec.total_detections}
                        </TableCell>
                        <TableCell>
                          {isCloud ? (
                            <Badge variant="muted">Not Assessed</Badge>
                          ) : (
                            <Badge
                              variant={getPriorityBadgeVariant(
                                (rec.priority_label ?? "None") as
                                  | "None"
                                  | "Informational"
                                  | "Low"
                                  | "Medium"
                                  | "High",
                              )}
                            >
                              {rec.priority_label ?? "None"} ({rec.priority_score ?? 0})
                            </Badge>
                          )}
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {formatTimestamp(rec.created_at)}
                        </TableCell>
                        <TableCell className="text-right">
                          <Button asChild variant="ghost" size="sm">
                            <Link to={`/inspections/${rec.id}`}>Open</Link>
                          </Button>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            ) : (
              <EmptyState
                icon={Clock01Icon}
                title={
                  activityFilter === "all"
                    ? "No inspections recorded yet"
                    : "No inspections for selected filter"
                }
                description="Run a road damage inspection to store persistent records and view them across every page."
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
              <CardDescription>Live local + cloud configuration check.</CardDescription>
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
                FastAPI Backend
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
              <span className="text-muted-foreground">Local device</span>
              <span className="font-mono font-medium text-foreground">
                {health?.device ?? "—"}
              </span>
            </div>

            <div className="flex items-center justify-between gap-2 rounded-lg border border-border bg-background/50 px-3.5 py-2.5 text-xs">
              <span className="text-muted-foreground">Cloud API key</span>
              <Badge variant={cloudStatus?.configured ? "sage" : "muted"}>
                {cloudStatus === null
                  ? "Unknown"
                  : cloudStatus.configured
                    ? "Configured"
                    : "Not set"}
              </Badge>
            </div>

            <div className="rounded-lg border border-border bg-background/50 px-3.5 py-2.5 text-xs">
              <div className="text-muted-foreground">Local Model</div>
              <div className="mt-1 truncate font-mono font-medium text-foreground">
                {health?.model_id ?? "rezzzq/yolo12s-road-damage-rdd2022"}
              </div>
            </div>

            <div className="rounded-lg border border-border bg-background/50 px-3.5 py-2.5 text-xs">
              <div className="text-muted-foreground">Experimental Cloud Model</div>
              <div className="mt-1 truncate font-mono font-medium text-foreground">
                {cloudStatus?.model_id ?? "road-damage-det-us3xf/1"}
              </div>
            </div>

            {error ? (
              <p className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive-text">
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
