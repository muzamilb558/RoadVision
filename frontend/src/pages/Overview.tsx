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
  Image01Icon,
  LaptopIcon,
  RefreshIcon,
  Target02Icon,
} from "@hugeicons/core-free-icons";
import {
  CloudDamageCategoryChart,
  LocalDamageCategoryChart,
  LocalSeverityStackedBar,
} from "@/components/dashboard/SessionCharts";
import {
  AnimatedNumber,
  StaggerGrid,
  StaggerItem,
} from "@/components/motion/MotionPrimitives";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useInspection } from "@/context/InspectionContext";
import { resolveAssetUrl } from "@/services/api";
import type { OverallPriority, UnifiedInspectionSummary } from "@/types/api";
import { cn } from "@/lib/utils";
import {
  formatShortDate,
  formatShortFilename,
  getModeBadgeLabel,
  getModeBadgeVariant,
  getPriorityBadgeVariant,
} from "@/utils/formatting";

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
      <CardContent className="flex items-start justify-between gap-3 p-5">
        <div className="min-w-0">
          <p className="text-xs font-medium text-muted-foreground">{label}</p>
          <p className="mt-2 text-2xl font-semibold tracking-tight text-foreground tabular-nums">
            <AnimatedNumber value={value} />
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

function InspectionThumb({ rec }: { rec: UnifiedInspectionSummary }) {
  const [src, setSrc] = useState(() => resolveAssetUrl(rec.annotated_image_url));
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <div className="flex h-8 w-11 shrink-0 items-center justify-center rounded-md border border-border bg-secondary text-muted-foreground">
        <HugeiconsIcon icon={Image01Icon} size={14} />
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={`Thumbnail for ${rec.original_filename}`}
      onError={() => {
        const fallback = resolveAssetUrl(rec.original_image_url);
        if (src !== fallback) {
          setSrc(fallback);
        } else {
          setFailed(true);
        }
      }}
      className="h-8 w-11 shrink-0 rounded-md border border-border bg-background object-cover"
    />
  );
}

type ActivityFilter = "all" | "local" | "experimental_cloud";

export function Overview() {
  const { overviewSummary, loadingHistory, historyError, refreshAll } = useInspection();
  const [activityFilter, setActivityFilter] = useState<ActivityFilter>("all");

  const filteredRecent = useMemo(() => {
    const items = overviewSummary?.recent_inspections ?? [];
    if (activityFilter === "all") return items;
    if (activityFilter === "local") {
      return items.filter(
        (item) => item.inspection_mode === "standard" || item.inspection_mode === "local_closeup",
      );
    }
    return items.filter((item) => item.inspection_mode === activityFilter);
  }, [overviewSummary, activityFilter]);

  const totalInspections = overviewSummary?.total_inspections ?? 0;
  const localInspections = overviewSummary?.local_inspections ?? 0;
  const cloudInspections = overviewSummary?.cloud_inspections ?? 0;
  const totalDetections = overviewSummary?.total_detections ?? 0;
  const localDetections = overviewSummary?.local_detections ?? 0;
  const cloudDetections = overviewSummary?.cloud_detections ?? 0;
  const unassessedCloud = overviewSummary?.unassessed_cloud_inspections ?? 0;
  const sevCounts = overviewSummary?.severity_distribution_detections ?? {};
  const highLocalDetections = sevCounts.High ?? 0;
  const hasLocalSeverityData = Object.keys(sevCounts).length > 0;

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">Overview</h1>
          <p className="mt-0.5 text-sm text-muted-foreground">
            Saved results across local and optional cloud road inspections.
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="shrink-0"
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
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-28 w-full rounded-xl" />
          ))}
        </div>
      ) : (
        <StaggerGrid className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StaggerItem>
            <KpiCard
              label="High-severity detections (local)"
              value={highLocalDetections}
              note="Assessed local detections only"
              icon={Alert02Icon}
              accent="text-destructive-text bg-destructive/14"
            />
          </StaggerItem>
          <StaggerItem>
            <KpiCard
              label="Inspections"
              value={totalInspections}
              note={`${localInspections} local · ${cloudInspections} cloud`}
              icon={Camera01Icon}
            />
          </StaggerItem>
          <StaggerItem>
            <KpiCard
              label="Detections"
              value={totalDetections}
              note={`${localDetections} local · ${cloudDetections} cloud`}
              icon={Target02Icon}
              accent="text-foreground bg-secondary"
            />
          </StaggerItem>
          <StaggerItem>
            <KpiCard
              label="Not assessed"
              value={unassessedCloud}
              note="Cloud inspections excluded from severity"
              icon={CloudIcon}
              accent="text-warning-text bg-warning/14"
            />
          </StaggerItem>
        </StaggerGrid>
      )}

      {/* Row 2: Recent inspections (2/3) + High/Medium/Low stacked bar (1/3) */}
      <section className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader className="flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle>Recent Inspections</CardTitle>
              <CardDescription>Latest saved inspections from both models.</CardDescription>
            </div>
            <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter recent inspections">
              {(
                [
                  { id: "all", label: "All" },
                  { id: "local", label: "Local" },
                  { id: "experimental_cloud", label: "Cloud" },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  aria-pressed={activityFilter === tab.id}
                  onClick={() => setActivityFilter(tab.id)}
                  className={cn(
                    "min-h-[32px] rounded-md border px-2.5 text-xs transition-colors cursor-pointer",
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
              <Table wrapperAriaLabel="Recent inspections table">
                <TableHeader>
                  <TableRow>
                    <TableHead>Image</TableHead>
                    <TableHead>Model</TableHead>
                    <TableHead className="text-right">Count</TableHead>
                    <TableHead>Priority</TableHead>
                    <TableHead>Date</TableHead>
                    <TableHead className="text-right">Action</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredRecent.map((rec) => {
                    const isCloud = rec.inspection_mode === "experimental_cloud";
                    return (
                      <TableRow key={rec.id}>
                        <TableCell>
                          <Link
                            to={`/inspections/${rec.id}`}
                            title={rec.original_filename}
                            className="flex items-center gap-2.5 font-medium text-foreground hover:text-primary-text hover:underline"
                          >
                            <InspectionThumb rec={rec} />
                            <span className="max-w-[116px] truncate text-xs">
                              {formatShortFilename(rec.original_filename, 16)}
                            </span>
                          </Link>
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant={getModeBadgeVariant(rec.inspection_mode)}
                            className="px-1.5 py-0.5 text-[11px]"
                          >
                            {getModeBadgeLabel(rec.inspection_mode)}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right font-mono text-xs tabular-nums">
                          {rec.total_detections}
                        </TableCell>
                        <TableCell>
                          {isCloud ? (
                            <Badge variant="muted">Not assessed</Badge>
                          ) : (
                            <Badge
                              variant={getPriorityBadgeVariant(
                                (rec.priority_label ?? "None") as OverallPriority,
                              )}
                            >
                              {rec.priority_label ?? "None"} ({rec.priority_score ?? 0})
                            </Badge>
                          )}
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {formatShortDate(rec.created_at)}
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
                description="Run a road damage inspection to see saved results here."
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
          <CardHeader>
            <CardTitle>Local Severity Breakdown</CardTitle>
            <CardDescription>
              High, Medium, and Low detections from local inspections (cloud excluded).
            </CardDescription>
          </CardHeader>
          <CardContent>
            {hasLocalSeverityData && overviewSummary ? (
              <LocalSeverityStackedBar counts={sevCounts} />
            ) : (
              <EmptyState
                icon={Activity01Icon}
                title="No assessed local detections yet"
                description="Complete a local inspection to see severity counts."
                className="py-10"
              />
            )}
          </CardContent>
        </Card>
      </section>

      {/* Row 3: Separate Local & Cloud horizontal bar charts */}
      <section className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <HugeiconsIcon icon={LaptopIcon} size={18} className="text-primary-text" />
              Local Damage Categories
            </CardTitle>
            <CardDescription>
              Classes reported by the local model — kept separate from cloud results.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {localDetections > 0 && overviewSummary ? (
              <LocalDamageCategoryChart counts={overviewSummary.local_category_counts} />
            ) : (
              <EmptyState
                icon={LaptopIcon}
                title="No local detections yet"
                description="Local category counts appear here after standard inspections."
                className="py-10"
              />
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <HugeiconsIcon icon={CloudIcon} size={18} className="text-sage-text" />
              Cloud Damage Categories
            </CardTitle>
            <CardDescription>
              Raw labels reported by the optional cloud scan — not assessed for severity.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {cloudDetections > 0 && overviewSummary ? (
              <CloudDamageCategoryChart counts={overviewSummary.cloud_category_counts} />
            ) : (
              <EmptyState
                icon={CloudIcon}
                title="No cloud detections yet"
                description="Optional cloud scan detections appear separately here."
                className="py-10"
              />
            )}
          </CardContent>
        </Card>
      </section>
    </div>
  );
}
