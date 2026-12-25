import { HugeiconsIcon } from "@hugeicons/react";
import {
  AiChipIcon,
  AlertCircleIcon,
  ChartBarLineIcon,
  CloudIcon,
  LaptopIcon,
  LinkSquare02Icon,
  Shield01Icon,
  TestTube01Icon,
  ZoomInAreaIcon,
} from "@hugeicons/core-free-icons";
import { ModelBenchmarkChart } from "@/components/model/ModelBenchmarkChart";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useInspection } from "@/context/InspectionContext";
import { API_BASE_URL } from "@/services/api";
import { DAMAGE_CLASSES, getSeverityBadgeVariant } from "@/utils/formatting";

export function AboutModel() {
  const {
    cloudStatus,
    healthState: { health, connectionState, error },
  } = useInspection();

  const v1Info = health?.models?.v1_dashcam;
  const v2Info = health?.models?.v2_closeup;
  const liveV1Classes = v1Info?.classes
    ? Object.entries(v1Info.classes)
    : health?.classes
      ? Object.entries(health.classes)
      : [];
  const liveV2Classes = v2Info?.classes ? Object.entries(v2Info.classes) : [];
  const cloudClasses = cloudStatus?.supported_classes ?? [
    "pothole",
    "alligator cracking",
    "edge cracking",
    "longitudinal cracking",
    "patching",
    "rutting",
    "transverse cracking",
  ];

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            Model Information
          </h1>
          <p className="mt-0.5 text-sm text-muted-foreground">
            Verified specs, Phase 6E vs. Phase 6F holdout benchmarks, and honest limitations for all three models.
          </p>
        </div>
        <Badge variant="muted" className="shrink-0">Profiles updated: 2026-12-25</Badge>
      </div>

      {/* BENCHMARK PROOF: Phase 6E vs Phase 6F Domain B */}
      <Card className="border-primary/40">
        <CardHeader>
          <CardTitle className="flex flex-wrap items-center gap-2">
            <HugeiconsIcon icon={ChartBarLineIcon} size={18} className="text-primary-text" />
            Phase 6E vs. Phase 6F — Unseen Domain B Close-Up Holdout
            <Badge variant="success">n=100 · 156 GT potholes</Badge>
          </CardTitle>
          <CardDescription>
            Identical locked operating point (<code className="font-mono text-xs">conf=0.25</code>,{" "}
            <code className="font-mono text-xs">iou=0.45</code>, <code className="font-mono text-xs">imgsz=640</code>)
            on the frozen SHA-256 verified close-up holdout split (zero training overlap).
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ModelBenchmarkChart />
        </CardContent>
      </Card>

      {/* PROFILE 1: YOLOv12s (Standard Dashcam, Default Offline) */}
      <Card className="border-primary/35">
        <CardHeader className="flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <CardTitle className="flex flex-wrap items-center gap-2">
              <HugeiconsIcon icon={LaptopIcon} size={18} className="text-primary-text" />
              1. Standard Dashcam: YOLOv12s RDD2022
              <Badge variant="default">Local · v1 · Default</Badge>
            </CardTitle>
            <CardDescription>
              Primary offline dashcam checkpoint served locally via FastAPI ({API_BASE_URL}).
            </CardDescription>
          </div>
          <Badge
            variant={
              connectionState === "online" && (v1Info?.ready ?? health?.model_available)
                ? "success"
                : connectionState === "degraded"
                  ? "warning"
                  : "danger"
            }
          >
            {error ? "Offline" : `${v1Info?.status ?? health?.model_status ?? "checking"} · ${v1Info?.device ?? health?.device ?? "—"}`}
          </Badge>
        </CardHeader>

        <CardContent className="flex flex-col gap-4 text-sm">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-lg border border-border bg-background/50 p-3.5 text-xs">
              <p className="text-muted-foreground">Architecture &amp; Size</p>
              <p className="mt-1 font-semibold text-foreground">YOLOv12-small (A2C2f)</p>
              <p className="mt-0.5 text-muted-foreground">9.26M params · 18.97 MB · nc=5</p>
            </div>
            <div className="rounded-lg border border-border bg-background/50 p-3.5 text-xs">
              <p className="text-muted-foreground">Training Dataset</p>
              <p className="mt-1 font-semibold text-foreground">RDD2022</p>
              <p className="mt-0.5 text-muted-foreground">Multi-national dashcam corpus</p>
            </div>
            <div className="rounded-lg border border-border bg-background/50 p-3.5 text-xs">
              <p className="text-muted-foreground">Measured GPU Latency</p>
              <p className="mt-1 font-mono font-semibold text-foreground">23.96–24.1 ms p50</p>
              <p className="mt-0.5 text-muted-foreground">RTX 3050 batch=1 (conf=0.25)</p>
            </div>
            <div className="rounded-lg border border-border bg-background/50 p-3.5 text-xs">
              <p className="text-muted-foreground">License</p>
              <p className="mt-1 font-semibold text-destructive-text">AGPL-3.0 (runtime/ckpt)</p>
              <p className="mt-0.5 text-muted-foreground">HF card YAML declares MIT</p>
            </div>
          </div>

          <div className="flex flex-col gap-2 text-xs text-muted-foreground">
            <p>
              <strong className="text-foreground">Model ID:</strong>{" "}
              <code className="font-mono text-foreground">rezzzq/yolo12s-road-damage-rdd2022</code>{" "}
              (<code className="font-mono">yolo12s_RDD2022_best.pt</code>).
            </p>
            {liveV1Classes.length > 0 ? (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="font-medium text-foreground">Live classes (nc=5):</span>
                {liveV1Classes.map(([idx, code]) => (
                  <span
                    key={idx}
                    className="inline-block rounded-sm bg-secondary/70 px-2 py-0.5 font-mono text-[11px] text-muted-foreground"
                  >
                    {idx}: {code}
                  </span>
                ))}
              </div>
            ) : null}
          </div>

          <div className="grid gap-3 md:grid-cols-2 text-xs">
            <div className="rounded-lg border border-border bg-background/50 p-3.5 text-muted-foreground">
              <p className="mb-1.5 flex items-center gap-1.5 font-medium text-foreground">
                <HugeiconsIcon icon={AiChipIcon} size={14} className="text-primary-text" />
                Phase 6E Frozen Baseline Observations
              </p>
              <ul className="list-disc space-y-1 pl-4">
                <li>
                  <strong className="text-foreground">Domain B close-up (n=100):</strong> Recall{" "}
                  <span className="font-mono">33.3%</span> (52/156), AP@50{" "}
                  <span className="font-mono">40.1%</span>, Precision <span className="font-mono">67.5%</span>,
                  Large recall <span className="font-mono">32.1%</span>, 48 crack false alarms.
                </li>
                <li>
                  <strong className="text-foreground">Domain A forward-facing (n=3,156):</strong>{" "}
                  mAP@50 was <span className="font-mono">97.8%</span> (24.1 ms p50),{" "}
                  <strong className="text-warning-text">likely reflecting RDD2022 training-split overlap</strong>{" "}
                  — not claimed as independent generalization.
                </li>
              </ul>
            </div>
            <div className="rounded-lg border border-border bg-background/50 p-3.5 text-muted-foreground">
              <p className="mb-1.5 flex items-center gap-1.5 font-medium text-foreground">
                <HugeiconsIcon icon={Shield01Icon} size={14} className="text-destructive-text" />
                Known Weaknesses &amp; License Note
              </p>
              <ul className="list-disc space-y-1 pl-4">
                <li>Struggles on close-up / large / water-filled potholes (33.3% recall).</li>
                <li>Includes <code className="font-mono">Repair</code> class, though no real-photo hits observed in fixtures.</li>
                <li>Review AGPL-3.0 obligations prior to closed-source commercial deployment.</li>
              </ul>
            </div>
          </div>

          <a
            href="https://huggingface.co/rezzzq/yolo12s-road-damage-rdd2022"
            target="_blank"
            rel="noreferrer"
            className="inline-flex w-fit items-center gap-1.5 text-xs font-medium text-primary-text hover:underline"
          >
            View model card on Hugging Face
            <HugeiconsIcon icon={LinkSquare02Icon} size={14} />
          </a>
        </CardContent>
      </Card>

      {/* PROFILE 2: YOLO11s RoadVision v2 (Promoted Close-Up Specialist) */}
      <Card className="border-success/45">
        <CardHeader className="flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <CardTitle className="flex flex-wrap items-center gap-2">
              <HugeiconsIcon icon={ZoomInAreaIcon} size={18} className="text-success-text" />
              2. Close-Up Specialist: YOLO11s RoadVision v2
              <Badge variant="success">Local · v2 · Promoted Offline</Badge>
            </CardTitle>
            <CardDescription>
              Phase 6F Option C dual-domain fine-tune (COCO-only init, 30 epochs, 3× Domain B oversampling, 0 NaNs).
            </CardDescription>
          </div>
          <Badge
            variant={v2Info?.ready ? "success" : error ? "danger" : "warning"}
          >
            {error ? "Offline" : `${v2Info?.status ?? "checking"} · ${v2Info?.device ?? "—"}`}
          </Badge>
        </CardHeader>

        <CardContent className="flex flex-col gap-4 text-sm">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-lg border border-border bg-background/50 p-3.5 text-xs">
              <p className="text-muted-foreground">Architecture &amp; Size</p>
              <p className="mt-1 font-semibold text-foreground">YOLO11-small</p>
              <p className="mt-0.5 text-muted-foreground">19.15 MB .pt · nc=4 (no Repair)</p>
            </div>
            <div className="rounded-lg border border-border bg-background/50 p-3.5 text-xs">
              <p className="text-muted-foreground">Domain B Holdout AP@50</p>
              <p className="mt-1 font-mono font-semibold text-success-text">90.71% (60.12% 50-95)</p>
              <p className="mt-0.5 text-muted-foreground">P 83.4% · R 84.0% · F1 83.7%</p>
            </div>
            <div className="rounded-lg border border-border bg-background/50 p-3.5 text-xs">
              <p className="text-muted-foreground">Zero-Leakage Domain A</p>
              <p className="mt-1 font-mono font-semibold text-foreground">48.08% mAP@50</p>
              <p className="mt-0.5 text-muted-foreground">95.47% clean zero-FP (0.0475 FP/img)</p>
            </div>
            <div className="rounded-lg border border-border bg-background/50 p-3.5 text-xs">
              <p className="text-muted-foreground">Measured GPU Latency</p>
              <p className="mt-1 font-mono font-semibold text-foreground">21.12 ms p50</p>
              <p className="mt-0.5 text-muted-foreground">19.52 ms on Domain A (RTX 3050)</p>
            </div>
          </div>

          <div className="flex flex-col gap-2 text-xs text-muted-foreground">
            <p>
              <strong className="text-foreground">Model ID:</strong>{" "}
              <code className="font-mono text-foreground">roadvision/yolo11s-dual-domain-v2</code>{" "}
              (version <code className="font-mono">phase6f_option_c</code>,{" "}
              <code className="font-mono">yolo11s_roadvision_v2_best.pt</code>).
            </p>
            {liveV2Classes.length > 0 ? (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="font-medium text-foreground">Live classes (nc=4):</span>
                {liveV2Classes.map(([idx, code]) => (
                  <span
                    key={idx}
                    className="inline-block rounded-sm bg-secondary/70 px-2 py-0.5 font-mono text-[11px] text-muted-foreground"
                  >
                    {idx}: {code}
                  </span>
                ))}
              </div>
            ) : null}
          </div>

          <div className="rounded-lg border border-warning/30 bg-warning/6 p-3.5 text-xs text-muted-foreground">
            <p className="mb-1 flex items-center gap-1.5 font-medium text-foreground">
              <HugeiconsIcon icon={AlertCircleIcon} size={14} className="text-warning-text" />
              Honest Training &amp; Dataset Limitations
            </p>
            <ul className="list-disc space-y-1 pl-4">
              <li>
                <strong className="text-foreground">0 close-up clean negatives:</strong>{" "}
                Close-up Domain B training had only damaged pothole photos; clean asphalt / puddle false-positive rate in close-up framing is not yet benchmarked.
              </li>
              <li>
                <strong className="text-foreground">No <code className="font-mono">Repair</code> class (nc=4):</strong>{" "}
                Trained strictly on <code className="font-mono">D00/D10/D20/D40</code>; use <code className="font-mono">Local · v1</code> for repair tracking or Cloud for patching/rutting.
              </li>
              <li>
                <strong className="text-foreground">Untagged wet/dry state:</strong>{" "}
                Source Mendeley archive lacks per-image water/dry labels, so water-filled recall cannot be reported separately.
              </li>
            </ul>
          </div>

          <Table wrapperAriaLabel="Shared RDD2022 damage class mapping table">
            <TableHeader>
              <TableRow>
                <TableHead>Code</TableHead>
                <TableHead>Display Name</TableHead>
                <TableHead>Prototype Severity</TableHead>
                <TableHead>Weight</TableHead>
                <TableHead>Supported By</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {DAMAGE_CLASSES.map((item) => (
                <TableRow key={item.code}>
                  <TableCell className="font-mono text-xs">{item.code}</TableCell>
                  <TableCell className="font-medium text-foreground">{item.name}</TableCell>
                  <TableCell>
                    <Badge variant={getSeverityBadgeVariant(item.severity)}>{item.severity}</Badge>
                  </TableCell>
                  <TableCell className="font-mono text-xs tabular-nums">{item.weight}</TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    {item.code === "Repair" ? "Local · v1 only" : "Local · v1 & v2"}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* PROFILE 3: Optional Secondary Cloud Mode */}
      <Card className="border-sage/35">
        <CardHeader className="flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <CardTitle className="flex flex-wrap items-center gap-2">
              <HugeiconsIcon icon={CloudIcon} size={18} className="text-sage-text" />
              3. Optional Secondary Mode: Road Damage DET
              <Badge variant="warning">
                <HugeiconsIcon icon={TestTube01Icon} size={12} />
                Opt-In Cloud
              </Badge>
            </CardTitle>
            <CardDescription>
              Secondary Roboflow Serverless API model for extra taxonomy labels (<code className="font-mono">edge cracking</code>,{" "}
              <code className="font-mono">patching</code>, <code className="font-mono">rutting</code>) — requires consent per upload.
            </CardDescription>
          </div>
          <Badge variant={cloudStatus?.configured ? "sage" : "muted"}>
            {cloudStatus?.configured ? "API Key Configured" : "Key Not Set"}
          </Badge>
        </CardHeader>

        <CardContent className="flex flex-col gap-4 text-sm">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-lg border border-border bg-background/50 p-3.5 text-xs">
              <p className="text-muted-foreground">Actual Architecture</p>
              <p className="mt-1 font-semibold text-foreground">YOLOv8n</p>
              <p className="mt-0.5 text-muted-foreground">Roboflow 3.0 Fast (ONNX FP32)</p>
            </div>
            <div className="rounded-lg border border-border bg-background/50 p-3.5 text-xs">
              <p className="text-muted-foreground">Model ID</p>
              <p className="mt-1 truncate font-mono font-semibold text-foreground">
                road-damage-det-us3xf/1
              </p>
              <p className="mt-0.5 text-muted-foreground">Auto-downscaled ≤ 1280 px</p>
            </div>
            <div className="rounded-lg border border-border bg-background/50 p-3.5 text-xs">
              <p className="text-muted-foreground">Measured Latency</p>
              <p className="mt-1 font-mono font-semibold text-foreground">1.45–3.02 s RTT</p>
              <p className="mt-0.5 text-muted-foreground">Compute: 6.3–63.4 ms server</p>
            </div>
            <div className="rounded-lg border border-border bg-background/50 p-3.5 text-xs">
              <p className="text-muted-foreground">License</p>
              <p className="mt-1 font-semibold text-success-text">CC BY 4.0</p>
              <p className="mt-0.5 text-muted-foreground">Severity: Not assessed</p>
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {cloudClasses.map((cls) => (
              <span
                key={cls}
                className="inline-block rounded-sm bg-secondary/70 px-2 py-0.5 font-mono text-[11px] text-muted-foreground"
              >
                {cls}
              </span>
            ))}
          </div>

          <div className="flex items-start gap-2.5 rounded-lg border border-warning/25 bg-warning/8 p-3.5 text-xs text-muted-foreground">
            <HugeiconsIcon icon={AlertCircleIcon} size={16} className="mt-0.5 shrink-0 text-warning-text" />
            <div>
              Returned <strong>0 detections</strong> on 4 RDD2022 dashcam photos (including conf=0.05 on India),
              and produced a likely false-positive <code className="font-mono">patching</code> box on{" "}
              <code className="font-mono">pothole_kyiv_cc0.jpg</code>. Prefer local{" "}
              <strong>YOLO11s RoadVision v2</strong> for offline close-up pothole scans; keep Cloud strictly opt-in for extra classes.
            </div>
          </div>

          <a
            href="https://universe.roboflow.com/roof-test-19wtm/road-damage-det-us3xf"
            target="_blank"
            rel="noreferrer"
            className="inline-flex w-fit items-center gap-1.5 text-xs font-medium text-primary-text hover:underline"
          >
            View dataset/model page on Roboflow Universe
            <HugeiconsIcon icon={LinkSquare02Icon} size={14} />
          </a>
        </CardContent>
      </Card>
    </div>
  );
}
