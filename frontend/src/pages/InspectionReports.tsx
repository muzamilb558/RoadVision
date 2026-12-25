import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  ArrowLeft01Icon,
  ArrowRight01Icon,
  CloudIcon,
  Delete02Icon,
  Download04Icon,
  EyeIcon,
  File02Icon,
  FilterHorizontalIcon,
  LaptopIcon,
  Search01Icon,
} from "@hugeicons/core-free-icons";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { ModalDialog } from "@/components/ui/modal-dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useInspection } from "@/context/InspectionContext";
import { useToast } from "@/components/ui/ToastProvider";
import {
  fetchInspections,
  getCombinedCsvExportUrl,
  getInspectionReportDownloadUrl,
  resolveAssetUrl,
} from "@/services/api";
import type {
  InspectionListResponse,
  InspectionMode,
  InspectionStatus,
  OverallPriority,
  UnifiedInspectionSummary,
} from "@/types/api";
import {
  formatTimestamp,
  getModeBadgeLabel,
  getModeBadgeVariant,
  getPriorityBadgeVariant,
} from "@/utils/formatting";

type ReportSourceFilter = "" | "local" | InspectionMode;

export function InspectionReports() {
  const { historyRevision, removeInspection } = useInspection();
  const { toast } = useToast();

  const [search, setSearch] = useState("");
  const [modeFilter, setModeFilter] = useState<ReportSourceFilter>("");
  const [statusFilter, setStatusFilter] = useState<"" | InspectionStatus>("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [sort, setSort] = useState<"newest" | "oldest">("newest");
  const [page, setPage] = useState(1);

  const [data, setData] = useState<InspectionListResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<UnifiedInspectionSummary | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      setLoading(true);
      setError(null);
      fetchInspections({
        page,
        page_size: 15,
        inspection_mode: modeFilter === "local" ? undefined : modeFilter,
        model_provider: modeFilter === "local" ? "local_yolo" : undefined,
        status: statusFilter,
        date_from: dateFrom || undefined,
        date_to: dateTo || undefined,
        search: search.trim() || undefined,
        sort,
        signal: controller.signal,
      })
        .then((res) => setData(res))
        .catch((err) => {
          if (err instanceof DOMException && err.name === "AbortError") return;
          setError(err instanceof Error ? err.message : "Failed to load inspection reports.");
        })
        .finally(() => setLoading(false));
    }, 0);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [page, modeFilter, statusFilter, dateFrom, dateTo, search, sort, historyRevision]);

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setError(null);
    try {
      const removedName = deleteTarget.original_filename;
      await removeInspection(deleteTarget.id);
      setDeleteTarget(null);
      toast({
        title: "Inspection deleted",
        description: `Removed ${removedName} and its stored images.`,
        variant: "success",
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to delete inspection record.";
      setError(msg);
      toast({ title: "Delete failed", description: msg, variant: "error" });
    } finally {
      setDeleting(false);
    }
  };

  const resetFilters = () => {
    setSearch("");
    setModeFilter("");
    setStatusFilter("");
    setDateFrom("");
    setDateTo("");
    setSort("newest");
    setPage(1);
    toast({ title: "Filters reset", description: "Showing all saved inspection reports.", variant: "info", durationMs: 2600 });
  };

  const hasFilters = Boolean(search || modeFilter || statusFilter || dateFrom || dateTo);
  const exportCsvUrl = getCombinedCsvExportUrl({
    inspection_mode: modeFilter === "local" ? undefined : modeFilter,
    model_provider: modeFilter === "local" ? "local_yolo" : undefined,
    status: statusFilter,
    date_from: dateFrom || undefined,
    date_to: dateTo || undefined,
    search: search.trim() || undefined,
  });

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 max-w-2xl">
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            Inspection Reports
          </h1>
          <p className="mt-0.5 text-sm text-muted-foreground">
            Saved local and cloud inspection history with search, filters, and exports.
          </p>
        </div>

        <Button asChild size="sm" className="shrink-0" variant={data && data.total > 0 ? "default" : "outline"}>
          <a
            href={exportCsvUrl}
            download
            onClick={() =>
              toast({
                title: "CSV export started",
                description: "Downloading filtered inspection history.",
                variant: "info",
                durationMs: 2800,
              })
            }
          >
            <HugeiconsIcon icon={Download04Icon} size={16} />
            Export Filtered CSV
          </a>
        </Button>
      </div>

      {/* Filters */}
      <Card>
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle className="flex items-center gap-2 text-sm">
              <HugeiconsIcon icon={FilterHorizontalIcon} size={16} className="text-primary-text" />
              Search &amp; Filter Reports
            </CardTitle>
            {hasFilters ? (
              <Button variant="ghost" size="sm" onClick={resetFilters}>
                Reset Filters
              </Button>
            ) : null}
          </div>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
          <div className="flex flex-col gap-1">
            <label htmlFor="rep-search" className="text-[11px] text-muted-foreground">
              Search filename / ID
            </label>
            <div className="relative">
              <HugeiconsIcon
                icon={Search01Icon}
                size={14}
                className="pointer-events-none absolute left-2.5 top-2.5 text-muted-foreground"
              />
              <input
                id="rep-search"
                type="text"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Filename or UUID…"
                className="h-9 w-full rounded-lg border border-input bg-background pl-8 pr-2.5 text-xs text-foreground focus:border-ring"
              />
            </div>
          </div>

          <div className="flex flex-col gap-1">
            <label htmlFor="rep-mode" className="text-[11px] text-muted-foreground">
              Model / Mode
            </label>
            <select
              id="rep-mode"
              value={modeFilter}
              onChange={(e) => {
                setModeFilter(e.target.value as ReportSourceFilter);
                setPage(1);
              }}
              className="h-9 rounded-lg border border-input bg-background px-2.5 text-xs text-foreground focus:border-ring"
            >
              <option value="">All Models</option>
              <option value="local">All Local (v1 + v2)</option>
              <option value="standard">Local · v1 (Dashcam)</option>
              <option value="local_closeup">Local · v2 (Close-Up)</option>
              <option value="experimental_cloud">Cloud (Road Damage DET)</option>
            </select>
          </div>

          <div className="flex flex-col gap-1">
            <label htmlFor="rep-status" className="text-[11px] text-muted-foreground">
              Status
            </label>
            <select
              id="rep-status"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value as "" | InspectionStatus);
                setPage(1);
              }}
              className="h-9 rounded-lg border border-input bg-background px-2.5 text-xs text-foreground focus:border-ring"
            >
              <option value="">All Statuses</option>
              <option value="completed">Completed</option>
              <option value="failed">Failed</option>
            </select>
          </div>

          <div className="flex flex-col gap-1">
            <label htmlFor="rep-from" className="text-[11px] text-muted-foreground">
              From Date
            </label>
            <input
              id="rep-from"
              type="date"
              value={dateFrom}
              onChange={(e) => {
                setDateFrom(e.target.value);
                setPage(1);
              }}
              className="h-9 rounded-lg border border-input bg-background px-2.5 text-xs text-foreground focus:border-ring"
            />
          </div>

          <div className="flex flex-col gap-1">
            <label htmlFor="rep-to" className="text-[11px] text-muted-foreground">
              To Date
            </label>
            <input
              id="rep-to"
              type="date"
              value={dateTo}
              onChange={(e) => {
                setDateTo(e.target.value);
                setPage(1);
              }}
              className="h-9 rounded-lg border border-input bg-background px-2.5 text-xs text-foreground focus:border-ring"
            />
          </div>

          <div className="flex flex-col gap-1">
            <label htmlFor="rep-sort" className="text-[11px] text-muted-foreground">
              Sort Order
            </label>
            <select
              id="rep-sort"
              value={sort}
              onChange={(e) => {
                setSort(e.target.value as "newest" | "oldest");
                setPage(1);
              }}
              className="h-9 rounded-lg border border-input bg-background px-2.5 text-xs text-foreground focus:border-ring"
            >
              <option value="newest">Newest First</option>
              <option value="oldest">Oldest First</option>
            </select>
          </div>
        </CardContent>
      </Card>

      {error ? (
        <div role="alert" className="rounded-xl border border-destructive/35 bg-destructive/10 px-4 py-3 text-sm text-destructive-text">
          {error}
        </div>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle>Persistent Inspection History ({data?.total ?? 0})</CardTitle>
          <CardDescription>
            Combined exports include explicit model/provider columns and blank priority values for
            unassessed cloud records. Export records as CSV or JSON, or open any inspection to print
            a formatted PDF work order.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          {loading && !data ? (
            <div className="flex flex-col gap-2">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
            </div>
          ) : !data || data.items.length === 0 ? (
            <EmptyState
              icon={File02Icon}
              title={hasFilters ? "No reports match your filters" : "No inspection reports yet"}
              description={
                hasFilters
                  ? "Adjust or reset your search/filter criteria."
                  : "Complete a local or opt-in cloud inspection to store a persistent report."
              }
              action={
                hasFilters ? (
                  <Button variant="outline" size="sm" onClick={resetFilters}>
                    Reset Filters
                  </Button>
                ) : (
                  <Button asChild size="sm">
                    <Link to="/inspect">Start Inspection</Link>
                  </Button>
                )
              }
            />
          ) : (
            <>
              <Table wrapperAriaLabel="Saved inspection reports table">
                <TableHeader>
                  <TableRow>
                    <TableHead>ID &amp; Date</TableHead>
                    <TableHead>Image</TableHead>
                    <TableHead>Model</TableHead>
                    <TableHead>Det.</TableHead>
                    <TableHead>Priority</TableHead>
                    <TableHead>Images</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.items.map((rec) => {
                    const isCloud = rec.severity_status === "not_assessed_experimental";
                    return (
                      <TableRow key={rec.id}>
                        <TableCell>
                          <div className="font-mono text-[11px] text-foreground">
                            {rec.id.slice(0, 8)}…
                          </div>
                          <div className="text-[11px] text-muted-foreground">
                            {formatTimestamp(rec.created_at).split(",").slice(0, 2).join(",")}
                          </div>
                        </TableCell>
                        <TableCell className="font-medium text-foreground">
                          <Link
                            to={`/inspections/${rec.id}`}
                            title={rec.original_filename}
                            className="block max-w-[155px] truncate pt-0.5 hover:text-primary-text hover:underline"
                          >
                            {rec.original_filename}
                          </Link>
                          {rec.location_name ? (
                            <span
                              className="block max-w-[155px] truncate text-[10px] font-normal text-muted-foreground"
                              title={rec.location_name}
                            >
                              {rec.location_name}
                            </span>
                          ) : null}
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant={getModeBadgeVariant(rec.inspection_mode)}
                            className="px-1.5 py-0.5 text-[11px]"
                          >
                            <HugeiconsIcon icon={isCloud ? CloudIcon : LaptopIcon} size={11} />
                            {getModeBadgeLabel(rec.inspection_mode)}
                          </Badge>
                        </TableCell>
                        <TableCell className="font-mono text-xs tabular-nums">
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
                        <TableCell>
                          <div className="flex flex-col gap-0.5 text-[11px]">
                            <a
                              href={resolveAssetUrl(rec.annotated_image_url)}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex min-h-[24px] items-center text-primary-text hover:underline"
                            >
                              Annotated
                            </a>
                            <a
                              href={resolveAssetUrl(rec.original_image_url)}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex min-h-[24px] items-center text-muted-foreground hover:text-foreground hover:underline"
                            >
                              Original
                            </a>
                          </div>
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="inline-flex items-center gap-1">
                            <Button asChild variant="ghost" size="sm" title="Open full report">
                              <Link to={`/inspections/${rec.id}`}>
                                <HugeiconsIcon icon={EyeIcon} size={14} />
                                Open
                              </Link>
                            </Button>
                            <Button asChild variant="outline" size="sm" title="Download CSV">
                              <a
                                href={getInspectionReportDownloadUrl(rec.id, "csv")}
                                download
                                onClick={() =>
                                  toast({
                                    title: "Report CSV download started",
                                    description: rec.original_filename,
                                    variant: "info",
                                    durationMs: 2600,
                                  })
                                }
                              >
                                <HugeiconsIcon icon={Download04Icon} size={14} />
                                CSV
                              </a>
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              aria-label={`Delete ${rec.original_filename}`}
                              onClick={() => setDeleteTarget(rec)}
                            >
                              <HugeiconsIcon
                                icon={Delete02Icon}
                                size={15}
                                className="text-destructive-text"
                              />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>

              {data.total_pages > 1 ? (
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span>
                    Page {data.page} of {data.total_pages}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={page <= 1}
                      onClick={() => setPage((p) => Math.max(1, p - 1))}
                    >
                      <HugeiconsIcon icon={ArrowLeft01Icon} size={14} />
                      Prev
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={page >= data.total_pages}
                      onClick={() => setPage((p) => p + 1)}
                    >
                      Next
                      <HugeiconsIcon icon={ArrowRight01Icon} size={14} />
                    </Button>
                  </div>
                </div>
              ) : null}
            </>
          )}
        </CardContent>
      </Card>

      <ModalDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        closeDisabled={deleting}
        ariaLabelledBy="delete-report-title"
        className="w-full max-w-md rounded-xl border border-destructive/40 bg-card p-5 shadow-2xl"
      >
        {deleteTarget ? (
          <>
            <h2 id="delete-report-title" className="text-base font-semibold text-foreground">
              Delete Inspection Report?
            </h2>
            <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
              Permanently remove{" "}
              <strong className="text-foreground">{deleteTarget.original_filename}</strong> (
              <code className="font-mono">{deleteTarget.id.slice(0, 8)}…</code>), its detections,
              and stored original/annotated image files from disk.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={deleting}
                onClick={() => setDeleteTarget(null)}
              >
                Cancel
              </Button>
              <Button
                type="button"
                variant="destructive"
                size="sm"
                disabled={deleting}
                onClick={() => void handleConfirmDelete()}
              >
                {deleting ? "Deleting…" : "Confirm Delete"}
              </Button>
            </div>
          </>
        ) : null}
      </ModalDialog>
    </div>
  );
}
