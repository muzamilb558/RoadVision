import { useEffect, useState } from "react";
import { useReducedMotion } from "framer-motion";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

const LOCAL_READABLE_LABELS: Array<{ code: string; label: string; colorVar: string }> = [
  { code: "D00", label: "Longitudinal crack", colorVar: "--chart-3" },
  { code: "D10", label: "Transverse crack", colorVar: "--chart-4" },
  { code: "D20", label: "Alligator crack", colorVar: "--chart-2" },
  { code: "D40", label: "Pothole", colorVar: "--chart-1" },
  { code: "Repair", label: "Repair", colorVar: "--chart-5" },
];

const CLOUD_COLOR_VARS = [
  "--chart-1",
  "--chart-3",
  "--chart-4",
  "--chart-2",
  "--chart-5",
  "--chart-6",
  "--chart-7",
];

interface ResolvedChartTheme {
  key: string;
  axis: string;
  grid: string;
  border: string;
  cursor: string;
  destructive: string;
  warning: string;
  info: string;
  success: string;
  charts: Record<string, string>;
}

function readChartTheme(): ResolvedChartTheme {
  const root = document.documentElement;
  const styles = getComputedStyle(root);
  const val = (name: string, fallback: string) => styles.getPropertyValue(name).trim() || fallback;
  const isDark = root.classList.contains("dark");
  return {
    key: isDark ? "dark" : "light",
    axis: val("--chart-axis", isDark ? "#b0bdb3" : "#3d4e42"),
    grid: val("--chart-grid", isDark ? "rgba(176,189,179,0.14)" : "rgba(23,37,27,0.12)"),
    border: val("--border", isDark ? "#557863" : "#768a7a"),
    cursor: val("--chart-cursor", isDark ? "rgba(143,175,150,0.12)" : "rgba(56,102,74,0.08)"),
    destructive: val("--destructive", "#dc2626"),
    warning: val("--warning", "#d97706"),
    info: val("--info", isDark ? "#0ea5e9" : "#0284c7"),
    success: val("--success", "#16a34a"),
    charts: {
      "--chart-1": val("--chart-1", isDark ? "#477659" : "#2f5d40"),
      "--chart-2": val("--chart-2", isDark ? "#63936e" : "#38664a"),
      "--chart-3": val("--chart-3", isDark ? "#8faf96" : "#477659"),
      "--chart-4": val("--chart-4", isDark ? "#ace1af" : "#5a8263"),
      "--chart-5": val("--chart-5", isDark ? "#6e8276" : "#526357"),
      "--chart-6": val("--chart-6", isDark ? "#7ca984" : "#466b54"),
      "--chart-7": val("--chart-7", isDark ? "#b0bdb3" : "#6b8073"),
    },
  };
}

function useChartTheme(): ResolvedChartTheme {
  const [theme, setTheme] = useState<ResolvedChartTheme>(() => readChartTheme());

  useEffect(() => {
    const sync = () => setTheme(readChartTheme());
    sync();
    const observer = new MutationObserver(sync);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    return () => observer.disconnect();
  }, []);

  return theme;
}

interface TooltipPayloadItem {
  name?: string;
  value?: number;
  payload?: { label?: string; code?: string; unit?: string };
}

function EnterpriseTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: TooltipPayloadItem[];
}) {
  if (!active || !payload || payload.length === 0) return null;
  const item = payload[0];
  const label = item.payload?.label ?? item.name ?? "Value";
  const count = item.value ?? 0;
  const unit = item.payload?.unit ?? "Detections";

  return (
    <div className="rounded-lg border border-border bg-popover px-3 py-2 text-xs shadow-lg">
      <p className="font-medium text-popover-foreground">{label}</p>
      <p className="mt-0.5 text-muted-foreground">
        {unit}: <span className="font-mono font-semibold text-popover-foreground">{count}</span>
      </p>
    </div>
  );
}

function StackedTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: Array<{ name?: string; value?: number; color?: string }>;
}) {
  if (!active || !payload || payload.length === 0) return null;
  return (
    <div className="rounded-lg border border-border bg-popover px-3 py-2 text-xs shadow-lg">
      <p className="mb-1 font-medium text-popover-foreground">Local Assessed Detections</p>
      {payload.map((entry) => (
        <div key={entry.name} className="flex items-center justify-between gap-4 text-muted-foreground">
          <span className="flex items-center gap-1.5">
            <span
              className="size-2 rounded-full"
              style={{ backgroundColor: entry.color }}
              aria-hidden="true"
            />
            {entry.name}
          </span>
          <span className="font-mono font-semibold text-popover-foreground tabular-nums">
            {entry.value ?? 0}
          </span>
        </div>
      ))}
    </div>
  );
}

export function LocalSeverityStackedBar({ counts }: { counts: Record<string, number> }) {
  const theme = useChartTheme();
  const prefersReduced = useReducedMotion();
  const high = counts.High ?? 0;
  const medium = counts.Medium ?? 0;
  const low = counts.Low ?? 0;
  const informational = counts.Informational ?? 0;
  const activeTotal = high + medium + low;

  const data = [{ name: "Local", High: high, Medium: medium, Low: low }];
  const legendRows = [
    { label: "High", value: high, color: theme.destructive },
    { label: "Medium", value: medium, color: theme.warning },
    { label: "Low", value: low, color: theme.info },
  ];

  return (
    <div className="flex flex-col gap-4">
      <div className="h-24 w-full min-w-0">
        <ResponsiveContainer key={`sev-${theme.key}`} width="100%" height="100%">
          <BarChart
            data={data}
            layout="vertical"
            margin={{ top: 8, right: 12, left: 4, bottom: 8 }}
          >
            <XAxis
              type="number"
              domain={[0, Math.max(activeTotal, 1)]}
              allowDecimals={false}
              tick={{ fill: theme.axis, fontSize: 11 }}
              axisLine={{ stroke: theme.border }}
              tickLine={false}
            />
            <YAxis type="category" dataKey="name" hide />
            <Tooltip content={<StackedTooltip />} cursor={{ fill: theme.cursor }} />
            <Bar dataKey="High" stackId="sev" fill={theme.destructive} barSize={32} isAnimationActive={!prefersReduced} animationDuration={500} animationEasing="ease-out" />
            <Bar dataKey="Medium" stackId="sev" fill={theme.warning} barSize={32} isAnimationActive={!prefersReduced} animationDuration={500} animationEasing="ease-out" />
            <Bar dataKey="Low" stackId="sev" fill={theme.info} barSize={32} isAnimationActive={!prefersReduced} animationDuration={500} animationEasing="ease-out" />
          </BarChart>
        </ResponsiveContainer>
      </div>

      <div className="flex flex-col gap-2">
        {legendRows.map((row) => {
          const pct = activeTotal > 0 ? ((row.value / activeTotal) * 100).toFixed(0) : "0";
          return (
            <div
              key={row.label}
              className="flex items-center justify-between gap-2 rounded-lg border border-border/80 bg-background/60 px-3 py-2 text-xs"
            >
              <span className="flex items-center gap-2 font-medium text-foreground">
                <span
                  className="size-2.5 shrink-0 rounded-full"
                  style={{ backgroundColor: row.color }}
                  aria-hidden="true"
                />
                {row.label}
              </span>
              <span className="font-mono text-foreground tabular-nums">
                {row.value}{" "}
                <span className="text-muted-foreground">({pct}%)</span>
              </span>
            </div>
          );
        })}
        {informational > 0 ? (
          <p className="text-[11px] text-muted-foreground">
            Informational (Repair): <span className="font-mono text-foreground">{informational}</span>
          </p>
        ) : null}
      </div>
    </div>
  );
}

export function LocalDamageCategoryChart({ counts }: { counts: Record<string, number> }) {
  const theme = useChartTheme();
  const prefersReduced = useReducedMotion();
  const data = LOCAL_READABLE_LABELS.map((item) => ({
    label: item.label,
    count: counts[item.code] ?? 0,
    color: theme.charts[item.colorVar],
    unit: `Local Detections (${item.code})`,
  }));

  return (
    <div className="h-60 w-full min-w-0">
      <ResponsiveContainer key={`local-${theme.key}`} width="100%" height="100%">
        <BarChart
          data={data}
          layout="vertical"
          margin={{ top: 4, right: 20, left: 4, bottom: 4 }}
        >
          <CartesianGrid stroke={theme.grid} horizontal={false} />
          <XAxis
            type="number"
            allowDecimals={false}
            tick={{ fill: theme.axis, fontSize: 11 }}
            axisLine={{ stroke: theme.border }}
            tickLine={false}
          />
          <YAxis
            type="category"
            dataKey="label"
            width={144}
            tick={{ fill: theme.axis, fontSize: 12 }}
            axisLine={false}
            tickLine={false}
          />
          <Tooltip content={<EnterpriseTooltip />} cursor={{ fill: theme.cursor }} />
          <Bar dataKey="count" radius={[0, 6, 6, 0]} barSize={22} isAnimationActive={!prefersReduced} animationDuration={550} animationEasing="ease-out">
            {data.map((entry) => (
              <Cell key={entry.label} fill={entry.color} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function CloudDamageCategoryChart({ counts }: { counts: Record<string, number> }) {
  const theme = useChartTheme();
  const prefersReduced = useReducedMotion();
  const entries = Object.entries(counts).sort((a, b) => b[1] - a[1]);
  const data = entries.map(([name, count], idx) => ({
    label: name.charAt(0).toUpperCase() + name.slice(1),
    count,
    color: theme.charts[CLOUD_COLOR_VARS[idx % CLOUD_COLOR_VARS.length]],
    unit: "Cloud Detections (raw)",
  }));

  const chartHeight = Math.max(180, data.length * 42 + 48);

  return (
    <div className="w-full min-w-0" style={{ height: `${chartHeight}px` }}>
      <ResponsiveContainer key={`cloud-${theme.key}`} width="100%" height="100%">
        <BarChart
          data={data}
          layout="vertical"
          margin={{ top: 4, right: 20, left: 4, bottom: 4 }}
        >
          <CartesianGrid stroke={theme.grid} horizontal={false} />
          <XAxis
            type="number"
            allowDecimals={false}
            tick={{ fill: theme.axis, fontSize: 11 }}
            axisLine={{ stroke: theme.border }}
            tickLine={false}
          />
          <YAxis
            type="category"
            dataKey="label"
            width={148}
            tick={{ fill: theme.axis, fontSize: 12 }}
            axisLine={false}
            tickLine={false}
          />
          <Tooltip content={<EnterpriseTooltip />} cursor={{ fill: theme.cursor }} />
          <Bar dataKey="count" radius={[0, 6, 6, 0]} barSize={22} isAnimationActive={!prefersReduced} animationDuration={550} animationEasing="ease-out">
            {data.map((entry) => (
              <Cell key={entry.label} fill={entry.color} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
