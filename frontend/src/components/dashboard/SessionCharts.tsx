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
import type { InspectionRecord } from "@/types/api";
import { DAMAGE_CLASSES } from "@/utils/formatting";

const SEVERITY_COLORS: Record<string, string> = {
  High: "#ef4444",
  Medium: "#f59e0b",
  Low: "#38bdf8",
  Informational: "#34d399",
};

interface TooltipPayloadItem {
  name?: string;
  value?: number;
  payload?: { label?: string; count?: number; name?: string };
}

function DarkTooltip({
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

  return (
    <div className="rounded-lg border border-border bg-popover px-3 py-2 text-xs shadow-lg">
      <p className="font-medium text-foreground">{label}</p>
      <p className="mt-0.5 text-muted-foreground">
        Detections: <span className="font-mono font-semibold text-foreground">{count}</span>
      </p>
    </div>
  );
}

export function DamageCategoryChart({ records }: { records: InspectionRecord[] }) {
  const counts = new Map<string, number>();
  for (const rec of records) {
    for (const det of rec.prediction.detections) {
      counts.set(det.class_code, (counts.get(det.class_code) ?? 0) + 1);
    }
  }

  const data = DAMAGE_CLASSES.map((cls) => ({
    code: cls.code,
    label: `${cls.code} · ${cls.name}`,
    count: counts.get(cls.code) ?? 0,
    color: cls.chartColor,
  }));

  return (
    <div className="h-64 w-full min-w-0">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 12, left: -16, bottom: 4 }}>
          <CartesianGrid stroke="rgba(255,255,255,0.06)" vertical={false} />
          <XAxis
            dataKey="code"
            tick={{ fill: "#a3a3a3", fontSize: 12 }}
            axisLine={{ stroke: "rgba(255,255,255,0.1)" }}
            tickLine={false}
          />
          <YAxis
            allowDecimals={false}
            tick={{ fill: "#a3a3a3", fontSize: 12 }}
            axisLine={false}
            tickLine={false}
          />
          <Tooltip content={<DarkTooltip />} cursor={{ fill: "rgba(255,255,255,0.04)" }} />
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

export function SeverityDistributionChart({ records }: { records: InspectionRecord[] }) {
  const counts = new Map<string, number>();
  for (const rec of records) {
    for (const det of rec.prediction.detections) {
      counts.set(det.severity, (counts.get(det.severity) ?? 0) + 1);
    }
  }

  const data = ["High", "Medium", "Low", "Informational"]
    .map((label) => ({
      name: label,
      label,
      count: counts.get(label) ?? 0,
      color: SEVERITY_COLORS[label],
    }))
    .filter((entry) => entry.count > 0);

  return (
    <div className="flex flex-col items-center gap-4 sm:flex-row">
      <div className="h-60 w-full min-w-0 sm:w-3/5">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={data}
              dataKey="count"
              nameKey="name"
              cx="50%"
              cy="50%"
              innerRadius={52}
              outerRadius={82}
              paddingAngle={3}
              stroke="rgba(23,23,23,0.9)"
              strokeWidth={2}
              isAnimationActive={false}
            >
              {data.map((entry) => (
                <Cell key={entry.name} fill={entry.color} />
              ))}
            </Pie>
            <Tooltip content={<DarkTooltip />} />
          </PieChart>
        </ResponsiveContainer>
      </div>
      <div className="flex w-full flex-col gap-2 sm:w-2/5">
        {data.map((entry) => (
          <div
            key={entry.name}
            className="flex items-center justify-between rounded-lg border border-border/70 bg-background/50 px-3 py-2 text-xs"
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
