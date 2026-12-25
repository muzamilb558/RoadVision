import { useEffect, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { useNavigate } from "react-router-dom";
import { useTheme } from "@/hooks/useTheme";
import { cn } from "@/lib/utils";
import { resolveAssetUrl } from "@/services/api";
import type { GeoInspectionItem } from "@/types/api";
import { formatShortDate, getModeBadgeLabel } from "@/utils/formatting";

export type MapBasemap = "carto" | "osm";
export const BASEMAP_STORAGE_KEY = "roadvision-basemap";

interface LeafletDamageMapProps {
  items: GeoInspectionItem[];
  focusedId: string | null;
  basemap: MapBasemap;
  onSelectMarker: (id: string) => void;
}

const CARTO_API_KEY = (import.meta.env.VITE_CARTO_API_KEY ?? "").trim();
export const HAS_CARTO_KEY = CARTO_API_KEY.length > 0;

const DARK_TILES = `https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png?key=${encodeURIComponent(CARTO_API_KEY)}`;
const LIGHT_TILES = `https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png?key=${encodeURIComponent(CARTO_API_KEY)}`;
const CARTO_ATTR =
  '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors, &copy; <a href="https://carto.com/">CARTO</a>';

const OSM_TILES = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
const OSM_ATTR =
  '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

function escapeHtml(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function getMarkerColor(item: GeoInspectionItem): string {
  if (item.inspection_mode === "experimental_cloud") return "#8faf96";
  switch (item.priority_label) {
    case "High":
      return "#ef4444";
    case "Medium":
      return "#f59e0b";
    case "Low":
      return "#38bdf8";
    default:
      return "#8faf96";
  }
}

function buildMarkerIcon(item: GeoInspectionItem, isFocused: boolean): L.DivIcon {
  const color = getMarkerColor(item);
  const isHigh = item.inspection_mode !== "experimental_cloud" && item.priority_label === "High";
  const ring = isFocused ? "3px" : "2px";
  const size = isFocused ? 22 : 18;
  const pulse = isHigh ? `<span class="rv-map-pulse"></span>` : "";

  const html = `
    <div class="rv-map-marker-wrap" data-marker-id="${escapeHtml(item.id)}">
      ${pulse}
      <svg width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true" style="position:relative;z-index:2;filter:drop-shadow(0 2px 4px rgba(0,0,0,0.5));">
        <circle cx="12" cy="12" r="9" fill="${color}" stroke="#f1f5f0" stroke-width="${ring}" />
        <circle cx="12" cy="12" r="3" fill="#0d1712" fill-opacity="0.82" />
      </svg>
    </div>
  `;

  return L.divIcon({
    html,
    className: "rv-leaflet-div-icon",
    iconSize: [28, 28],
    iconAnchor: [14, 14],
    popupAnchor: [0, -14],
  });
}

function buildPopupContent(item: GeoInspectionItem, navigate: ReturnType<typeof useNavigate>): HTMLElement {
  const wrap = document.createElement("div");
  wrap.className = "overflow-hidden rounded-xl text-xs";

  const isCloud = item.inspection_mode === "experimental_cloud";
  const modeLabel = getModeBadgeLabel(item.inspection_mode);
  const title = item.location_name?.trim() || item.original_filename;
  const scoreText = isCloud
    ? "Not assessed"
    : `${item.priority_label ?? "None"} (${item.priority_score ?? 0}/100)`;
  const thumbUrl = resolveAssetUrl(`/api/inspections/${encodeURIComponent(item.id)}/annotated-image`);

  wrap.innerHTML = `
    <div style="position:relative;height:96px;background:var(--secondary);overflow:hidden;">
      <img src="${escapeHtml(thumbUrl)}" alt="${escapeHtml(item.original_filename)}" style="width:100%;height:100%;object-fit:cover;display:block;" onerror="this.style.display='none';" />
      <span style="position:absolute;top:6px;left:6px;background:rgba(13,23,18,0.88);color:#f1f5f0;border:1px solid ${getMarkerColor(item)};border-radius:6px;padding:1px 6px;font-size:10px;font-weight:600;">
        ${escapeHtml(modeLabel)}
      </span>
    </div>
    <div style="padding:10px 12px;display:flex;flex-direction:column;gap:5px;">
      <div style="font-weight:600;color:var(--popover-foreground);font-size:12px;line-height:1.25;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">
        ${escapeHtml(title)}
      </div>
      <div style="font-size:10px;color:var(--muted-foreground);font-family:var(--font-mono);">
        ${item.latitude.toFixed(5)}, ${item.longitude.toFixed(5)}
      </div>
      <div style="display:flex;justify-content:space-between;align-items:center;font-size:11px;color:var(--muted-foreground);margin-top:2px;">
        <span>${escapeHtml(scoreText)}</span>
        <span style="font-family:var(--font-mono);color:var(--popover-foreground);">${item.total_detections} box${item.total_detections === 1 ? "" : "es"}</span>
      </div>
      <div style="display:flex;justify-content:space-between;align-items:center;margin-top:4px;padding-top:6px;border-top:1px solid var(--border);">
        <span style="font-size:10px;color:var(--muted-foreground);">${escapeHtml(formatShortDate(item.created_at))}</span>
        <button type="button" data-open-report="${escapeHtml(item.id)}" style="background:var(--primary);color:var(--primary-foreground);border:none;border-radius:6px;padding:4px 9px;font-size:11px;font-weight:600;cursor:pointer;">
          Open Report
        </button>
      </div>
    </div>
  `;

  const btn = wrap.querySelector("[data-open-report]");
  if (btn) {
    btn.addEventListener("click", () => {
      navigate(`/inspections/${item.id}`);
    });
  }
  return wrap;
}

export function LeafletDamageMap({
  items,
  focusedId,
  basemap,
  onSelectMarker,
}: LeafletDamageMapProps) {
  const activeBasemap: MapBasemap = basemap === "carto" && HAS_CARTO_KEY ? "carto" : "osm";
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const activeLayerKeyRef = useRef<string | null>(null);
  const markersRef = useRef<Map<string, L.Marker>>(new Map());
  const focusedIdRef = useRef<string | null>(focusedId);
  const navigate = useNavigate();
  const navigateRef = useRef(navigate);
  const onSelectMarkerRef = useRef(onSelectMarker);
  useEffect(() => {
    focusedIdRef.current = focusedId;
    navigateRef.current = navigate;
    onSelectMarkerRef.current = onSelectMarker;
  });
  const { theme } = useTheme();
  const [tilesFailed, setTilesFailed] = useState(false);

  const [htmlTheme, setHtmlTheme] = useState<"dark" | "light">(() =>
    typeof document !== "undefined" && document.documentElement.classList.contains("light")
      ? "light"
      : theme,
  );

  useEffect(() => {
    const sync = () => {
      setHtmlTheme(document.documentElement.classList.contains("light") ? "light" : "dark");
    };
    sync();
    const observer = new MutationObserver(sync);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    return () => observer.disconnect();
  }, []);

  // Initialize Leaflet map once.
  useEffect(() => {
    const el = containerRef.current;
    if (!el || mapRef.current) return;

    const map = L.map(el, {
      center: [20.5937, 78.9629],
      zoom: 5,
      zoomControl: true,
      preferCanvas: false,
    });
    mapRef.current = map;

    const resizeObserver = new ResizeObserver(() => {
      map.invalidateSize({ animate: false });
    });
    resizeObserver.observe(el);

    const markersMap = markersRef.current;
    return () => {
      resizeObserver.disconnect();
      markersMap.clear();
      tileLayerRef.current = null;
      activeLayerKeyRef.current = null;
      map.remove();
      mapRef.current = null;
    };
  }, []);

  // Swap basemap layer cleanly without touching zoom, center, or markers.
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const layerKey = activeBasemap === "carto" ? `carto-${htmlTheme}` : "osm";
    if (activeLayerKeyRef.current === layerKey && tileLayerRef.current) return;

    setTilesFailed(false);
    if (tileLayerRef.current) {
      map.removeLayer(tileLayerRef.current);
      tileLayerRef.current = null;
    }

    const layer =
      activeBasemap === "carto"
        ? L.tileLayer(htmlTheme === "light" ? LIGHT_TILES : DARK_TILES, {
            attribution: CARTO_ATTR,
            subdomains: "abcd",
            maxZoom: 19,
          })
        : L.tileLayer(OSM_TILES, {
            attribution: OSM_ATTR,
            maxZoom: 19,
          });

    let errCount = 0;
    layer.on("tileerror", () => {
      errCount += 1;
      if (errCount >= 2) {
        setTilesFailed(true);
      }
    });
    layer.on("tileload", () => {
      setTilesFailed(false);
    });

    layer.addTo(map);
    tileLayerRef.current = layer;
    activeLayerKeyRef.current = layerKey;
  }, [activeBasemap, htmlTheme]);

  // Create markers only when `items` changes — NEVER tear them down on focus selection.
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    for (const marker of markersRef.current.values()) {
      map.removeLayer(marker);
    }
    markersRef.current.clear();

    if (items.length === 0) return;

    const bounds: L.LatLngExpression[] = [];
    for (const item of items) {
      const marker = L.marker([item.latitude, item.longitude], {
        icon: buildMarkerIcon(item, item.id === focusedIdRef.current),
        title: item.location_name || item.original_filename,
      });

      marker.bindPopup(() => buildPopupContent(item, navigateRef.current), {
        className: "rv-leaflet-popup",
        maxWidth: 260,
        closeButton: true,
        autoPan: true,
        autoPanPadding: [32, 32],
      });
      marker.on("click", () => {
        onSelectMarkerRef.current(item.id);
      });
      marker.addTo(map);
      markersRef.current.set(item.id, marker);
      bounds.push([item.latitude, item.longitude]);
    }

    if (!focusedIdRef.current) {
      if (bounds.length === 1) {
        map.setView(bounds[0], 14, { animate: false });
      } else {
        map.fitBounds(L.latLngBounds(bounds), { padding: [48, 48], maxZoom: 15, animate: false });
      }
    }
  }, [items]);

  // Update focused marker icon styling, smoothly flyTo, and keep popup open.
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    for (const item of items) {
      const m = markersRef.current.get(item.id);
      if (m) {
        m.setIcon(buildMarkerIcon(item, item.id === focusedId));
      }
    }

    if (!focusedId) return;
    const item = items.find((i) => i.id === focusedId);
    const marker = markersRef.current.get(focusedId);
    if (!item || !marker) return;

    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (prefersReduced) {
      map.setView([item.latitude, item.longitude], 15, { animate: false });
      marker.openPopup();
      return;
    }

    const openAfterMove = () => {
      if (focusedIdRef.current === item.id) {
        marker.openPopup();
      }
    };
    map.once("moveend", openAfterMove);
    map.flyTo([item.latitude, item.longitude], 15, { duration: 0.55 });
    return () => {
      map.off("moveend", openAfterMove);
    };
  }, [focusedId, items]);

  return (
    <div
      className={cn(
        "relative h-full w-full overflow-hidden rounded-xl border border-border bg-background",
        activeBasemap === "osm" && "rv-osm-tiles",
      )}
    >
      <div
        ref={containerRef}
        className="h-full min-h-[380px] w-full"
        aria-label="Interactive road damage GIS map"
      />
      {tilesFailed ? (
        <div
          role="status"
          className="pointer-events-none absolute top-3 right-3 z-[400] max-w-xs rounded-lg border border-warning/40 bg-popover/92 px-3 py-1.5 text-[11px] text-warning-text shadow-md backdrop-blur-xs"
        >
          Basemap tiles unavailable offline — geolocated damage pins remain active.
        </div>
      ) : null}
    </div>
  );
}
