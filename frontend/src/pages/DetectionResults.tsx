import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  ArrowLeft01Icon,
  ArrowRight01Icon,
  CloudIcon,
  File02Icon,
  FilterHorizontalIcon,
  LaptopIcon,
  Search01Icon,
  Target02Icon,
} from "@hugeicons/core-free-icons";
import {
  InteractiveBboxImage,
  fromUnifiedDetections,
} from "@/components/inspection/InteractiveBboxImage";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useInspection } from "@/context/InspectionContext";
import { useToast } from "@/components/ui/ToastProvider";
import { fetchDetections, resolveAssetUrl } from "@/services/api";
import type { DetectionListResponse, InspectionMode, UnifiedDetectionRow } from "@/types/api";
import { cn } from "@/lib/utils";
import {
  formatBbox,
  formatConfidence,
  formatTimestamp,
  getModeBadgeLabel,
  getModeBadgeVariant,
  getSeverityBadgeVariant,
} from "@/utils/formatting";

export function DetectionResults() {
  const { historyRevision } = useInspection();
  const { toast } = useToast();

  const [modeFilter, setModeFilter] = useState<"" | InspectionMode>("");
  const [classFilter, setClassFilter] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [minConf, setMinConf] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);

  const [data, setData] = useState<DetectionListResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedRow, setSelectedRow] = useState<UnifiedDetectionRow | null>(null);
  const [previewKind, setPreviewKind] = useState<"annotated" | "original">("annotated");
  const [natSize, setNatSize] = useState<{ id: string; w: number; h: number }>({
    id: "",
    w: 0,
    h: 0,
  });

  useEffect(() => {
    const controller = new AbortController();
    const parsedMinConf =
      minConf.trim() !== "" && !Number.isNaN(Number(minConf))
        ? Math.min(1, Math.max(0, Number(minConf)))
        : undefined;

    const timer = window.setTimeout(() => {
      setLoading(true);
      setError(null);
      fetchDetections({
        page,
        page_size: 20,
        inspection_mode: modeFilter,
        class_name: classFilter || undefined,
        date_from: dateFrom || undefined,
        date_to: dateTo || undefined,
        min_conf: parsedMinConf,
        search: search.trim() || undefined,
        signal: controller.signal,
      })
        .then((res) => {
          setData(res);
          setSelectedRow((current) =>
            current && res.items.some((r) => r.id === current.id)
              ? current
              : (res.items[0] ?? null),
          );
        })
        .catch((err) => {
          if (err instanceof DOMException && err.name === "AbortError") return;
          setError(err instanceof Error ? err.message : "Failed to load detections.");
        })
        .finally(() => setLoading(false));
    }, 0);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [page, modeFilter, classFilter, dateFrom, dateTo, minConf, search, historyRevision]);

  const resetFilters = () => {
    setModeFilter("");
    setClassFilter("");
    setDateFrom("");
    setDateTo("");
    setMinConf("");
    setSearch("");
    setPage(1);
    toast({ title: "Filters reset", description: "Showing all persisted detections.", variant: "info", durationMs: 2600 });
  };

  const hasFilters = Boolean(modeFilter || classFilter || dateFrom || dateTo || minConf || search);

  const localClasses = data?.available_local_classes ?? [];
  const cloudClasses = data?.available_cloud_classes ?? [];

  const siblingOverlayDets = selectedRow && data
    ? fromUnifiedDetections(
        data.items.filter((row) => row.inspection_id === selectedRow.inspection_id),
        selectedRow.inspection_mode === "experimental_cloud",
      )
    : [];

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            Detection Results
          </h1>
          <p className="mt-0.5 text-sm text-muted-foreground">
            Browse detections from both models — original class labels stay separate.
          </p>
        </div>
        <Badge variant="muted" className="shrink-0">{data?.total ?? 0} total detections</Badge>
      </div>

      {/* Filters */}
      <Card>
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle className="flex items-center gap-2 text-sm">
              <HugeiconsIcon icon={FilterHorizontalIcon} size={16} className="text-primary-text" />
              Filter Detections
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
            <label htmlFor="det-search" className="text-[11px] text-muted-foreground">
              Search filename / ID
            </label>
            <div className="relative">
              <HugeiconsIcon
                icon={Search01Icon}
                size={14}
                className="pointer-events-none absolute left-2.5 top-2.5 text-muted-foreground"
              />
              <input
                id="det-search"
                type="text"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="e.g. pothole..."
                className="h-9 w-full rounded-lg border border-input bg-background pl-8 pr-2.5 text-xs text-foreground focus:border-ring"
              />
            </div>
          </div>

          <div className="flex flex-col gap-1">
            <label htmlFor="det-mode" className="text-[11px] text-muted-foreground">
              Source Model
            </label>
            <select
              id="det-mode"
              value={modeFilter}
              onChange={(e) => {
                setModeFilter(e.target.value as "" | InspectionMode);
                setClassFilter("");
                setPage(1);
              }}
              className="h-9 rounded-lg border border-input bg-background px-2.5 text-xs text-foreground focus:border-ring"
            >
              <option value="">All Models</option>
              <option value="standard">Local · v1 (Dashcam)</option>
              <option value="local_closeup">Local · v2 (Close-Up)</option>
              <option value="experimental_cloud">Cloud (Road Damage DET)</option>
            </select>
          </div>

          <div className="flex flex-col gap-1">
            <label htmlFor="det-class" className="text-[11px] text-muted-foreground">
              Original Class
            </label>
            <select
              id="det-class"
              value={classFilter}
              onChange={(e) => {
                setClassFilter(e.target.value);
                setPage(1);
              }}
              className="h-9 rounded-lg border border-input bg-background px-2.5 text-xs text-foreground focus:border-ring"
            >
              <option value="">All Classes</option>
              {(modeFilter === "" || modeFilter === "standard" || modeFilter === "local_closeup") &&
              localClasses.length > 0 ? (
                <optgroup label="Local YOLO (v1 + v2)">
                  {localClasses.map((cls) => (
                    <option key={`local-${cls}`} value={cls}>
                      {cls}
                    </option>
                  ))}
                </optgroup>
              ) : null}
              {(modeFilter === "" || modeFilter === "experimental_cloud") &&
              cloudClasses.length > 0 ? (
                <optgroup label="Cloud Road Damage DET (raw)">
                  {cloudClasses.map((cls) => (
                    <option key={`cloud-${cls}`} value={cls}>
                      {cls}
                    </option>
                  ))}
                </optgroup>
              ) : null}
            </select>
          </div>

          <div className="flex flex-col gap-1">
            <label htmlFor="det-conf" className="text-[11px] text-muted-foreground">
              Min Confidence (0–1)
            </label>
            <input
              id="det-conf"
              type="number"
              min="0"
              max="1"
              step="0.05"
              value={minConf}
              onChange={(e) => {
                setMinConf(e.target.value);
                setPage(1);
              }}
              placeholder="e.g. 0.50"
              className="h-9 rounded-lg border border-input bg-background px-2.5 text-xs text-foreground focus:border-ring"
            />
          </div>

          <div className="flex flex-col gap-1">
            <label htmlFor="det-from" className="text-[11px] text-muted-foreground">
              From Date
            </label>
            <input
              id="det-from"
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
            <label htmlFor="det-to" className="text-[11px] text-muted-foreground">
              To Date
            </label>
            <input
              id="det-to"
              type="date"
              value={dateTo}
              onChange={(e) => {
                setDateTo(e.target.value);
                setPage(1);
              }}
              className="h-9 rounded-lg border border-input bg-background px-2.5 text-xs text-foreground focus:border-ring"
            />
          </div>
        </CardContent>
      </Card>

      {error ? (
        <div role="alert" className="rounded-xl border border-destructive/35 bg-destructive/10 px-4 py-3 text-sm text-destructive-text">
          {error}
        </div>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader className="pb-3">
            <CardTitle className="text-base">
              Detections ({data?.items.length ?? 0} shown of {data?.total ?? 0})
            </CardTitle>
            <CardDescription className="text-xs">
              Click any row to preview its original and annotated images on the right.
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
                icon={Target02Icon}
                title={hasFilters ? "No detections match your filters" : "No detections persisted yet"}
                description={
                  hasFilters
                    ? "Try broadening or resetting the active filters."
                    : "Run a local or opt-in cloud inspection to populate detection records."
                }
                action={
                  hasFilters ? (
                    <Button variant="outline" size="sm" onClick={resetFilters}>
                      Reset Filters
                    </Button>
                  ) : (
                    <Button asChild size="sm">
                      <Link to="/inspect">Open Road Inspection</Link>
                    </Button>
                  )
                }
              />
            ) : (
              <>
                <Table wrapperAriaLabel="Detection results table">
                  <TableHeader>
                    <TableRow>
                      <TableHead className="px-2.5">Image</TableHead>
                      <TableHead className="px-2.5">Model</TableHead>
                      <TableHead className="px-2.5">Class</TableHead>
                      <TableHead className="px-2.5">Conf.</TableHead>
                      <TableHead className="hidden px-2.5 2xl:table-cell">BBox [x1,y1,x2,y2]</TableHead>
                      <TableHead className="px-2.5">Severity</TableHead>
                      <TableHead className="px-2.5 text-right">Action</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {data.items.map((det) => {
                      const isCloud = det.inspection_mode === "experimental_cloud";
                      const active = selectedRow?.id === det.id;
                      return (
                        <TableRow
                          key={det.id}
                          tabIndex={0}
                          aria-selected={active}
                          onClick={() => setSelectedRow(det)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" || e.key === " ") {
                              e.preventDefault();
                              setSelectedRow(det);
                            }
                          }}
                          className={cn(
                            "cursor-pointer focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring",
                            active && "bg-primary/14 hover:bg-primary/18",
                          )}
                        >
                          <TableCell className="px-2.5">
                            <div className="max-w-[100px] truncate text-xs font-medium text-foreground" title={det.original_filename}>
                              {det.original_filename}
                            </div>
                            <div className="text-[10px] text-muted-foreground">
                              {formatTimestamp(det.created_at).split(",")[0]}
                            </div>
                          </TableCell>
                          <TableCell className="px-2.5">
                            <Badge
                              variant={getModeBadgeVariant(det.inspection_mode)}
                              className="px-1.5 py-0.5 text-[11px]"
                            >
                              <HugeiconsIcon icon={isCloud ? CloudIcon : LaptopIcon} size={11} />
                              {getModeBadgeLabel(det.inspection_mode)}
                            </Badge>
                          </TableCell>
                          <TableCell className="px-2.5">
                            <span className="font-mono text-xs font-medium text-primary-text">
                              {det.original_class_name}
                            </span>
                            {!isCloud && det.display_class_name !== det.original_class_name ? (
                              <span className="block text-[10px] text-muted-foreground">
                                {det.display_class_name}
                              </span>
                            ) : null}
                          </TableCell>
                          <TableCell className="px-2.5 font-mono text-xs tabular-nums">
                            {formatConfidence(det.confidence)}
                          </TableCell>
                          <TableCell className="hidden px-2.5 font-mono text-[11px] text-muted-foreground 2xl:table-cell">
                            {formatBbox(det.bbox_xyxy)}
                          </TableCell>
                          <TableCell className="px-2.5">
                            {det.severity_level ? (
                              <Badge variant={getSeverityBadgeVariant(det.severity_level)}>
                                {det.severity_level}
                              </Badge>
                            ) : (
                              <Badge variant="muted">Not assessed</Badge>
                            )}
                          </TableCell>
                          <TableCell className="px-2.5 text-right">
                            <Button
                              asChild
                              variant="ghost"
                              size="sm"
                              onClick={(e) => e.stopPropagation()}
                              onKeyDown={(e) => e.stopPropagation()}
                            >
                              <Link to={`/inspections/${det.inspection_id}`}>Report</Link>
                            </Button>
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

        <Card className="h-fit lg:sticky lg:top-16 lg:self-start lg:max-h-[calc(100vh-5.5rem)] lg:overflow-y-auto">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm">Selected Detection Preview</CardTitle>
            <CardDescription className="truncate text-xs">
              {selectedRow ? selectedRow.original_filename : "Select a row to inspect images"}
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            {selectedRow ? (
              <>
                <div className="flex gap-1.5" role="group" aria-label="Preview image mode">
                  <button
                    type="button"
                    aria-pressed={previewKind === "annotated"}
                    onClick={() => setPreviewKind("annotated")}
                    className={cn(
                      "h-9 flex-1 rounded-md border px-2.5 text-xs font-medium transition-colors cursor-pointer",
                      previewKind === "annotated"
                        ? "border-primary bg-primary/22 text-primary-text"
                        : "border-border bg-background/60 text-muted-foreground hover:text-foreground",
                    )}
                  >
                    Annotated
                  </button>
                  <button
                    type="button"
                    aria-pressed={previewKind === "original"}
                    onClick={() => setPreviewKind("original")}
                    className={cn(
                      "h-9 flex-1 rounded-md border px-2.5 text-xs font-medium transition-colors cursor-pointer",
                      previewKind === "original"
                        ? "border-primary bg-primary/22 text-primary-text"
                        : "border-border bg-background/60 text-muted-foreground hover:text-foreground",
                    )}
                  >
                    Original
                  </button>
                </div>
                {previewKind === "annotated" ? (
                  <InteractiveBboxImage
                    key={selectedRow.inspection_id}
                    originalUrl={resolveAssetUrl(selectedRow.original_image_url)}
                    annotatedUrl={resolveAssetUrl(selectedRow.annotated_image_url)}
                    imageName={selectedRow.original_filename}
                    imageWidth={natSize.id === selectedRow.inspection_id ? natSize.w : 0}
                    imageHeight={natSize.id === selectedRow.inspection_id ? natSize.h : 0}
                    detections={siblingOverlayDets}
                    showFocusBar={false}
                    activeDetectionId={selectedRow.id}
                    onSelectDetection={(id) => {
                      if (!id || !data) return;
                      const match = data.items.find((r) => r.id === id);
                      if (match) setSelectedRow(match);
                    }}
                    onImageLoad={(w, h) => {
                      if (
                        w > 0 &&
                        h > 0 &&
                        (natSize.id !== selectedRow.inspection_id || w !== natSize.w || h !== natSize.h)
                      ) {
                        setNatSize({ id: selectedRow.inspection_id, w, h });
                      }
                    }}
                  />
                ) : (
                  <div className="flex aspect-[4/3] items-center justify-center overflow-hidden rounded-lg border border-border bg-background/70">
                    <img
                      src={resolveAssetUrl(selectedRow.original_image_url)}
                      alt={`Original image for ${selectedRow.original_filename}`}
                      onLoad={(e) => {
                        const w = e.currentTarget.naturalWidth;
                        const h = e.currentTarget.naturalHeight;
                        if (
                          w > 0 &&
                          h > 0 &&
                          (natSize.id !== selectedRow.inspection_id || w !== natSize.w || h !== natSize.h)
                        ) {
                          setNatSize({ id: selectedRow.inspection_id, w, h });
                        }
                      }}
                      className="h-full w-full object-contain"
                    />
                  </div>
                )}
                <div className="flex flex-col gap-1.5 rounded-lg border border-border bg-background/50 p-3 text-xs">
                  <div className="flex justify-between gap-2">
                    <span className="text-muted-foreground">Model</span>
                    <span className="font-medium text-foreground">{selectedRow.model_name}</span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-muted-foreground">Original Class</span>
                    <span className="font-mono text-primary-text">{selectedRow.original_class_name}</span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-muted-foreground">Confidence</span>
                    <span className="font-mono text-foreground">
                      {formatConfidence(selectedRow.confidence)}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-muted-foreground">Bounding Box</span>
                    <span className="font-mono text-[11px] text-foreground">
                      {formatBbox(selectedRow.bbox_xyxy)}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-muted-foreground">Severity</span>
                    <span className="text-foreground">
                      {selectedRow.severity_level ?? "Not assessed"}
                    </span>
                  </div>
                </div>
                <Button asChild size="sm" variant="outline">
                  <Link to={`/inspections/${selectedRow.inspection_id}`}>
                    <HugeiconsIcon icon={File02Icon} size={14} />
                    Open Full Inspection Report
                  </Link>
                </Button>
              </>
            ) : (
              <div className="py-10 text-center text-xs text-muted-foreground">
                No detection selected.
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
