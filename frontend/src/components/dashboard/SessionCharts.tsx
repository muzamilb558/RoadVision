import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { ModelDistributionItem } from "@/types/api";
import { DAMAGE_CLASSES } from "@/utils/formatting";

/* Semantic severity colors aligned with centralized CSS tokens (never brand green). */
const SEVERITY_COLORS: Record<string, string> = {
  High: "var(--destructive)",
  Medium: "var(--warning)",
  Low: "var(--info)",
  Informational: "var(--success)",
};

/* Coordinated Caledon Green botanical palette for cloud raw categories (forest/moss/sage/eucalyptus). */
const CLOUD_BAR_PALETTE = [
  "var(--chart-1)",
  "var(--chart-3)",
  "var(--chart-4)",
  "var(--chart-2)",
  "var(--chart-5)",
  "var(--chart-6)",
  "var(--chart-7)",
];

interface TooltipPayloadItem {
  name?: string;
  value?: number;
  payload?: { label?: string; count?: number; name?: string; unit?: string };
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
  const label = item.payload?.label ?? item.payload?.name ?? item.name ?? "Value";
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

export function LocalDamageCategoryChart({ counts }: { counts: Record<string, number> }) {
  const data = DAMAGE_CLASSES.map((cls) => ({
    code: cls.code,
    label: `${cls.code} · ${cls.name}`,
    count: counts[cls.code] ?? 0,
    color: cls.chartColor,
    unit: "Local Detections",
  }));

  return (
    <div className="h-60 w-full min-w-0">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 12, left: -16, bottom: 4 }}>
          <CartesianGrid stroke="var(--chart-grid)" vertical={false} />
          <XAxis
            dataKey="code"
            tick={{ fill: "var(--chart-axis)", fontSize: 12 }}
            axisLine={{ stroke: "var(--border)" }}
            tickLine={false}
          />
          <YAxis
            allowDecimals={false}
            tick={{ fill: "var(--chart-axis)", fontSize: 12 }}
            axisLine={false}
            tickLine={false}
          />
          <Tooltip content={<EnterpriseTooltip />} cursor={{ fill: "var(--chart-cursor)" }} />
          <Bar dataKey="count" radius={[6, 6, 0, 0]} maxBarSize={52} isAnimationActive={false}>
            {data.map((entry) => (
              <Cell key={entry.code} fill={entry.color} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function CloudDamageCategoryChart({ counts }: { counts: Record<string, number> }) {
  const entries = Object.entries(counts);
  const data = entries.map(([name, count], idx) => ({
    short: name.length > 14 ? `${name.slice(0, 12)}…` : name,
    label: name,
    count,
    color: CLOUD_BAR_PALETTE[idx % CLOUD_BAR_PALETTE.length],
    unit: "Cloud Detections",
  }));

  return (
    <div className="h-60 w-full min-w-0">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 12, left: -16, bottom: 20 }}>
          <CartesianGrid stroke="var(--chart-grid)" vertical={false} />
          <XAxis
            dataKey="short"
            tick={{ fill: "var(--chart-axis)", fontSize: 10 }}
            axisLine={{ stroke: "var(--border)" }}
            tickLine={false}
            interval={0}
            angle={-18}
            textAnchor="end"
          />
          <YAxis
            allowDecimals={false}
            tick={{ fill: "var(--chart-axis)", fontSize: 12 }}
            axisLine={false}
            tickLine={false}
          />
          <Tooltip content={<EnterpriseTooltip />} cursor={{ fill: "var(--chart-cursor)" }} />
          <Bar dataKey="count" radius={[6, 6, 0, 0]} maxBarSize={44} isAnimationActive={false}>
            {data.map((entry) => (
              <Cell key={entry.label} fill={entry.color} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function ModelDistributionChart({ items }: { items: ModelDistributionItem[] }) {
  const data = items.map((item) => ({
    name: item.inspection_mode === "standard" ? "Local YOLOv12s" : "Cloud Road DET",
    label: `${item.model_name} (${item.model_id})`,
    count: item.count,
    color: item.inspection_mode === "standard" ? "var(--primary)" : "var(--chart-cloud-slice)",
    unit: "Inspections",
  }));

  return (
    <div className="flex flex-col items-center gap-4 sm:flex-row">
      <div className="h-52 w-full min-w-0 sm:w-3/5">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={data}
              dataKey="count"
              nameKey="name"
              cx="50%"
              cy="50%"
              innerRadius={48}
              outerRadius={76}
              paddingAngle={3}
              stroke="var(--chart-slice-stroke)"
              strokeWidth={2}
              isAnimationActive={false}
            >
              {data.map((entry) => (
                <Cell key={entry.label} fill={entry.color} />
              ))}
            </Pie>
            <Tooltip content={<EnterpriseTooltip />} />
          </PieChart>
        </ResponsiveContainer>
      </div>
      <div className="flex w-full flex-col gap-2 sm:w-2/5">
        {data.map((entry) => (
          <div
            key={entry.label}
            className="flex items-center justify-between gap-2 rounded-lg border border-border/80 bg-background/60 px-3 py-2 text-xs"
          >
            <span className="flex min-w-0 items-center gap-2 text-foreground">
              <span
                className="size-2.5 shrink-0 rounded-full"
                style={{ backgroundColor: entry.color }}
                aria-hidden="true"
              />
              <span className="truncate">{entry.name}</span>
            </span>
            <span className="font-mono font-semibold text-foreground tabular-nums">
              {entry.count}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function SeverityDistributionChart({ counts }: { counts: Record<string, number> }) {
  const data = ["High", "Medium", "Low", "Informational"]
    .map((label) => ({
      name: label,
      label,
      count: counts[label] ?? 0,
      color: SEVERITY_COLORS[label],
      unit: "Assessed Local Detections",
    }))
    .filter((entry) => entry.count > 0);

  return (
    <div className="flex flex-col items-center gap-4 sm:flex-row">
      <div className="h-52 w-full min-w-0 sm:w-3/5">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={data}
              dataKey="count"
              nameKey="name"
              cx="50%"
              cy="50%"
              innerRadius={48}
              outerRadius={76}
              paddingAngle={3}
              stroke="var(--chart-slice-stroke)"
              strokeWidth={2}
              isAnimationActive={false}
            >
              {data.map((entry) => (
                <Cell key={entry.name} fill={entry.color} />
              ))}
            </Pie>
            <Tooltip content={<EnterpriseTooltip />} />
          </PieChart>
        </ResponsiveContainer>
      </div>
      <div className="flex w-full flex-col gap-2 sm:w-2/5">
        {data.map((entry) => (
          <div
            key={entry.name}
            className="flex items-center justify-between rounded-lg border border-border/80 bg-background/60 px-3 py-2 text-xs"
          >
            <span className="flex items-center gap-2 text-foreground">
              <span
                className="size-2.5 rounded-full"
                style={{ backgroundColor: entry.color }}
                aria-hidden="true"
              />
              {entry.name}
            </span>
            <span className="font-mono font-semibold text-foreground tabular-nums">
              {entry.count}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
