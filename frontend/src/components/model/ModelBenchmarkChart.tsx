import { useEffect, useState } from "react";
import { useReducedMotion } from "framer-motion";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

interface BenchmarkDatum {
  metric: string;
  baseline: number;
  promoted: number;
  gain: string;
}

const BENCHMARK_DATA: BenchmarkDatum[] = [
  { metric: "Precision", baseline: 67.5, promoted: 83.4, gain: "+15.9 pp" },
  { metric: "Recall", baseline: 33.3, promoted: 84.0, gain: "+50.6 pp" },
  { metric: "F1 Score", baseline: 44.6, promoted: 83.7, gain: "+39.1 pp" },
  { metric: "AP@50", baseline: 40.1, promoted: 90.7, gain: "+50.6 pp" },
  { metric: "Large (>96²) Recall", baseline: 32.1, promoted: 89.6, gain: "+57.5 pp" },
];

function readBenchmarkTheme() {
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
    baseline: isDark ? "#6e8276" : "#6b8073",
    promoted: isDark ? "#ace1af" : "#38664a",
  };
}

function BenchmarkTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: Array<{ payload?: BenchmarkDatum }>;
}) {
  if (!active || !payload || payload.length === 0) return null;
  const d = payload[0]?.payload;
  if (!d) return null;

  return (
    <div className="rounded-lg border border-border bg-popover px-3.5 py-2.5 text-xs shadow-xl">
      <p className="font-semibold text-popover-foreground">{d.metric}</p>
      <div className="mt-1.5 flex flex-col gap-1 font-mono tabular-nums">
        <div className="flex items-center justify-between gap-5 text-muted-foreground">
          <span>YOLOv12s (6E baseline)</span>
          <span className="font-semibold text-popover-foreground">{d.baseline.toFixed(1)}%</span>
        </div>
        <div className="flex items-center justify-between gap-5 text-muted-foreground">
          <span>YOLO11s v2 (6F promoted)</span>
          <span className="font-semibold text-primary-text">{d.promoted.toFixed(1)}%</span>
        </div>
        <div className="mt-0.5 flex items-center justify-between gap-5 border-t border-border/70 pt-1 text-success-text">
          <span className="font-sans">Net gain</span>
          <span className="font-semibold">{d.gain}</span>
        </div>
      </div>
    </div>
  );
}

export function ModelBenchmarkChart() {
  const prefersReduced = useReducedMotion();
  const [theme, setTheme] = useState(() => readBenchmarkTheme());

  useEffect(() => {
    const sync = () => setTheme(readBenchmarkTheme());
    sync();
    const observer = new MutationObserver(sync);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    return () => observer.disconnect();
  }, []);

  return (
    <div className="flex flex-col gap-4">
      <div className="grid gap-2.5 sm:grid-cols-3">
        <div className="rounded-lg border border-success/35 bg-success/8 px-3.5 py-2.5 text-xs">
          <p className="text-muted-foreground">Crack False Alarms (Domain B)</p>
          <p className="mt-0.5 font-mono text-sm font-semibold text-foreground tabular-nums">
            48 → 2 <span className="text-success-text">(-95.8%)</span>
          </p>
        </div>
        <div className="rounded-lg border border-primary/35 bg-primary/10 px-3.5 py-2.5 text-xs">
          <p className="text-muted-foreground">Unseen Close-Up AP@50</p>
          <p className="mt-0.5 font-mono text-sm font-semibold text-foreground tabular-nums">
            40.1% → 90.7% <span className="text-primary-text">(+50.6 pp)</span>
          </p>
        </div>
        <div className="rounded-lg border border-border bg-background/60 px-3.5 py-2.5 text-xs">
          <p className="text-muted-foreground">RTX 3050 Latency (p50)</p>
          <p className="mt-0.5 font-mono text-sm font-semibold text-foreground tabular-nums">
            21.12 ms <span className="font-sans font-normal text-muted-foreground">vs 23.96 ms</span>
          </p>
        </div>
      </div>

      <div className="h-72 w-full min-w-0">
        <ResponsiveContainer key={`bench-${theme.key}`} width="100%" height="100%">
          <BarChart
            data={BENCHMARK_DATA}
            margin={{ top: 10, right: 16, left: 0, bottom: 8 }}
            barGap={6}
          >
            <CartesianGrid stroke={theme.grid} vertical={false} />
            <XAxis
              dataKey="metric"
              tick={{ fill: theme.axis, fontSize: 11 }}
              axisLine={{ stroke: theme.border }}
              tickLine={false}
              interval={0}
            />
            <YAxis
              domain={[0, 100]}
              tickFormatter={(v) => `${v}%`}
              tick={{ fill: theme.axis, fontSize: 11 }}
              axisLine={{ stroke: theme.border }}
              tickLine={false}
              width={44}
            />
            <Tooltip content={<BenchmarkTooltip />} cursor={{ fill: theme.cursor }} />
            <Legend
              wrapperStyle={{ fontSize: "12px", color: theme.axis, paddingTop: "8px" }}
            />
            <Bar
              dataKey="baseline"
              name="Phase 6E Baseline (YOLOv12s)"
              fill={theme.baseline}
              radius={[5, 5, 0, 0]}
              maxBarSize={36}
              isAnimationActive={!prefersReduced}
              animationDuration={550}
              animationEasing="ease-out"
            />
            <Bar
              dataKey="promoted"
              name="Phase 6F Promoted (YOLO11s v2)"
              fill={theme.promoted}
              radius={[5, 5, 0, 0]}
              maxBarSize={36}
              isAnimationActive={!prefersReduced}
              animationDuration={650}
              animationEasing="ease-out"
            />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
