import { useCallback, useEffect, useMemo, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { Link, useSearchParams } from "react-router-dom";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  Alert02Icon,
  Camera01Icon,
  Location01Icon,
  MapsLocation01Icon,
  RefreshIcon,
} from "@hugeicons/core-free-icons";
import {
  BASEMAP_STORAGE_KEY,
  HAS_CARTO_KEY,
  LeafletDamageMap,
  type MapBasemap,
} from "@/components/map/LeafletDamageMap";
import { SPRING_CRISP } from "@/components/motion/MotionPrimitives";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { useInspection } from "@/context/InspectionContext";
import { fetchGeoInspections } from "@/services/api";
import type { GeoInspectionItem, OverallPriority } from "@/types/api";
import { cn } from "@/lib/utils";
import {
  formatShortDate,
  formatShortFilename,
  getModeBadgeLabel,
  getModeBadgeVariant,
  getPriorityBadgeVariant,
} from "@/utils/formatting";

type MapSeverityFilter = "all" | "High" | "Medium" | "Low" | "unassessed";

const FILTER_OPTIONS: Array<{ id: MapSeverityFilter; label: string }> = [
  { id: "all", label: "All" },
  { id: "High", label: "High" },
  { id: "Medium", label: "Medium" },
  { id: "Low", label: "Low" },
  { id: "unassessed", label: "Not assessed" },
];

const CARTO_DISABLED_TOOLTIP =
  "Configure VITE_CARTO_API_KEY in frontend/.env.local to enable CARTO basemaps";

function readInitialBasemap(): MapBasemap {
  if (typeof window === "undefined") {
    return HAS_CARTO_KEY ? "carto" : "osm";
  }
  try {
    const stored = window.localStorage.getItem(BASEMAP_STORAGE_KEY);
    if (stored === "carto" && HAS_CARTO_KEY) return "carto";
    if (stored === "osm") return "osm";
  } catch {
    // Ignore storage access errors.
  }
  return HAS_CARTO_KEY ? "carto" : "osm";
}

export function DamageMap() {
  const { historyRevision } = useInspection();
  const [searchParams, setSearchParams] = useSearchParams();
  const prefersReduced = useReducedMotion();

  const [items, setItems] = useState<GeoInspectionItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<MapSeverityFilter>("all");
  const [basemap, setBasemap] = useState<MapBasemap>(readInitialBasemap);
  const [focusedId, setFocusedId] = useState<string | null>(() => searchParams.get("focus"));

  const handleBasemapChange = useCallback((next: MapBasemap) => {
    const resolved: MapBasemap = next === "carto" && HAS_CARTO_KEY ? "carto" : "osm";
    setBasemap(resolved);
    try {
      window.localStorage.setItem(BASEMAP_STORAGE_KEY, resolved);
    } catch {
      // Ignore storage access errors.
    }
  }, []);

  const loadGeo = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchGeoInspections(signal);
      setItems(res.items);
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") return;
      setError(err instanceof Error ? err.message : "Failed to load geolocated inspections.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      void loadGeo(controller.signal);
    }, 0);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [loadGeo, historyRevision]);

  const paramFocus = searchParams.get("focus");
  const effectiveFocusedId =
    focusedId && items.some((i) => i.id === focusedId)
      ? focusedId
      : paramFocus && items.some((i) => i.id === paramFocus)
        ? paramFocus
        : null;

  const filteredItems = useMemo(() => {
    if (filter === "all") return items;
    if (filter === "unassessed") {
      return items.filter(
        (i) =>
          i.inspection_mode === "experimental_cloud" ||
          i.priority_label === null ||
          i.priority_label === "None" ||
          i.priority_label === "Informational",
      );
    }
    return items.filter(
      (i) => i.inspection_mode !== "experimental_cloud" && i.priority_label === filter,
    );
  }, [items, filter]);

  const handleSelectItem = useCallback(
    (id: string) => {
      setFocusedId(id);
      setSearchParams({ focus: id }, { replace: true });
    },
    [setSearchParams],
  );

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            Damage Map
          </h1>
          <p className="mt-0.5 text-sm text-muted-foreground">
            Interactive GIS plot of geolocated road damage inspections (EXIF GPS &amp; manual tags).
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <Badge variant="muted">{items.length} geolocated</Badge>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={loading}
            onClick={() => void loadGeo()}
          >
            <HugeiconsIcon
              icon={RefreshIcon}
              size={14}
              className={loading ? "animate-spin" : undefined}
            />
            Refresh
          </Button>
        </div>
      </div>

      {error ? (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-destructive/35 bg-destructive/10 px-4 py-3 text-sm text-destructive-text"
        >
          <HugeiconsIcon icon={Alert02Icon} size={18} className="mt-0.5 shrink-0" />
          <span>{error}</span>
        </div>
      ) : null}

      {loading && items.length === 0 ? (
        <div className="grid gap-4 lg:grid-cols-3">
          <Skeleton className="h-[520px] w-full rounded-xl lg:col-span-2" />
          <Skeleton className="h-[520px] w-full rounded-xl" />
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          icon={MapsLocation01Icon}
          title="No geolocated inspections yet"
          description="Tag a location or latitude/longitude on Road Inspection — or upload photos with EXIF GPS metadata — to plot damage markers on the map."
          action={
            <Button asChild size="sm">
              <Link to="/inspect">
                <HugeiconsIcon icon={Camera01Icon} size={15} />
                Open Road Inspection
              </Link>
            </Button>
          }
        />
      ) : (
        <section className="grid gap-4 lg:grid-cols-3">
          {/* 2/3 Map Stage */}
          <div className="relative flex flex-col gap-2.5 lg:col-span-2">
            {/* Severity filter pills + basemap switcher */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <div
                  role="group"
                  aria-label="Filter map markers by severity"
                  className="inline-flex flex-wrap items-center gap-1 rounded-lg border border-border bg-card p-1"
                >
                  {FILTER_OPTIONS.map((opt) => {
                    const active = filter === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => {
                          setFilter(opt.id);
                          setFocusedId(null);
                        }}
                        className={cn(
                          "relative rounded-md px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer",
                          active ? "text-primary-foreground" : "text-muted-foreground hover:text-foreground",
                        )}
                      >
                        {active ? (
                          <motion.span
                            layoutId="map-severity-pill"
                            transition={prefersReduced ? { duration: 0 } : SPRING_CRISP}
                            aria-hidden="true"
                            className="absolute inset-0 rounded-md bg-primary"
                          />
                        ) : null}
                        <span className="relative z-10">{opt.label}</span>
                      </button>
                    );
                  })}
                </div>

                <div
                  role="group"
                  aria-label="Select map basemap"
                  className="inline-flex items-center gap-1 rounded-lg border border-border bg-card p-1"
                >
                  {(
                    [
                      { id: "carto", label: "CARTO", disabled: !HAS_CARTO_KEY },
                      { id: "osm", label: "OpenStreetMap", disabled: false },
                    ] as const
                  ).map((opt) => {
                    const active = basemap === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        aria-pressed={active}
                        disabled={opt.disabled}
                        title={opt.disabled ? CARTO_DISABLED_TOOLTIP : undefined}
                        onClick={() => handleBasemapChange(opt.id)}
                        className={cn(
                          "relative rounded-md px-2.5 py-1 text-xs font-medium transition-colors",
                          opt.disabled
                            ? "cursor-not-allowed text-muted-foreground opacity-60"
                            : "cursor-pointer",
                          active
                            ? "text-primary-foreground"
                            : !opt.disabled && "text-muted-foreground hover:text-foreground",
                        )}
                      >
                        {active ? (
                          <motion.span
                            layoutId="map-basemap-pill"
                            transition={prefersReduced ? { duration: 0 } : SPRING_CRISP}
                            aria-hidden="true"
                            className="absolute inset-0 rounded-md bg-primary"
                          />
                        ) : null}
                        <span className="relative z-10">{opt.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 text-[11px] text-muted-foreground">
                <span className="inline-flex items-center gap-1.5">
                  <span className="size-2.5 rounded-full bg-[#ef4444]" aria-hidden="true" />
                  High
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="size-2.5 rounded-full bg-[#f59e0b]" aria-hidden="true" />
                  Medium
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="size-2.5 rounded-full bg-[#38bdf8]" aria-hidden="true" />
                  Low
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="size-2.5 rounded-full bg-[#8faf96]" aria-hidden="true" />
                  Other / Cloud
                </span>
              </div>
            </div>

            <div className="h-[460px] w-full lg:h-[560px]">
              <LeafletDamageMap
                items={filteredItems}
                focusedId={effectiveFocusedId}
                basemap={basemap}
                onSelectMarker={handleSelectItem}
              />
            </div>
          </div>

          {/* 1/3 Scrollable Geolocated Inspections Panel */}
          <Card className="flex max-h-[600px] flex-col">
            <CardHeader className="pb-2.5 pt-4">
              <CardTitle className="flex items-center gap-2 text-sm">
                <HugeiconsIcon icon={Location01Icon} size={16} className="text-primary-text" />
                Geolocated Inspections ({filteredItems.length})
              </CardTitle>
              <CardDescription className="text-xs">
                Click any item to center the map and inspect details.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex-1 overflow-y-auto px-3 pb-3">
              {filteredItems.length === 0 ? (
                <p className="rounded-lg border border-border bg-background/60 p-4 text-center text-xs text-muted-foreground">
                  No geolocated markers match the selected filter.
                </p>
              ) : (
                <ul className="flex flex-col gap-2">
                  {filteredItems.map((item) => {
                    const isCloud = item.inspection_mode === "experimental_cloud";
                    const active = effectiveFocusedId === item.id;
                    return (
                      <li key={item.id}>
                        <button
                          type="button"
                          onClick={() => handleSelectItem(item.id)}
                          className={cn(
                            "flex w-full flex-col gap-1.5 rounded-lg border p-3 text-left transition-colors cursor-pointer",
                            active
                              ? "border-primary bg-primary/14 ring-1 ring-inset ring-eucalyptus/30"
                              : "border-border bg-background/50 hover:bg-secondary/50",
                          )}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <p className="min-w-0 truncate text-xs font-semibold text-foreground">
                              {item.location_name?.trim() ||
                                formatShortFilename(item.original_filename, 24)}
                            </p>
                            <Badge variant={getModeBadgeVariant(item.inspection_mode)} className="shrink-0 px-1.5 py-0 text-[10px]">
                              {getModeBadgeLabel(item.inspection_mode)}
                            </Badge>
                          </div>
                          <p className="font-mono text-[10px] text-muted-foreground">
                            {item.latitude.toFixed(5)}, {item.longitude.toFixed(5)} ·{" "}
                            {formatShortDate(item.created_at)}
                          </p>
                          <div className="flex items-center justify-between gap-2">
                            {isCloud ? (
                              <Badge variant="muted" className="text-[10px]">Not assessed</Badge>
                            ) : (
                              <Badge
                                variant={getPriorityBadgeVariant(
                                  (item.priority_label ?? "None") as OverallPriority,
                                )}
                                className="text-[10px]"
                              >
                                {item.priority_label ?? "None"} ({item.priority_score ?? 0})
                              </Badge>
                            )}
                            <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
                              {item.total_detections} box{item.total_detections === 1 ? "" : "es"}
                            </span>
                          </div>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </CardContent>
          </Card>
        </section>
      )}
    </div>
  );
}
