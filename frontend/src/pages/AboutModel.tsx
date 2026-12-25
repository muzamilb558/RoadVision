import { HugeiconsIcon } from "@hugeicons/react";
import {
  AiChipIcon,
  AlertCircleIcon,
  CloudIcon,
  LaptopIcon,
  LinkSquare02Icon,
  Shield01Icon,
  TestTube01Icon,
} from "@hugeicons/core-free-icons";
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

  const liveClasses = health?.classes ? Object.entries(health.classes) : [];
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
            Verified technical specs, settings, and measured benchmarks for both inspection models.
          </p>
        </div>
        <Badge variant="muted" className="shrink-0">Profiles updated: 2026-12-25</Badge>
      </div>

      {/* SECTION 1: LOCAL YOLOv12s */}
      <Card className="border-primary/40">
        <CardHeader className="flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <CardTitle className="flex flex-wrap items-center gap-2">
              <HugeiconsIcon icon={LaptopIcon} size={18} className="text-primary-text" />
              Local Production Model: YOLOv12s RDD2022
              <Badge variant="default">Default · Offline</Badge>
            </CardTitle>
            <CardDescription>
              Primary local checkpoint running natively via Ultralytics on FastAPI ({API_BASE_URL}).
            </CardDescription>
          </div>
          <Badge
            variant={
              connectionState === "online"
                ? "success"
                : connectionState === "degraded"
                  ? "warning"
                  : "danger"
            }
          >
            {error
              ? "Offline"
              : `${health?.model_status ?? "checking"} · ${health?.device ?? "—"}`}
          </Badge>
        </CardHeader>

        <CardContent className="flex flex-col gap-5 text-sm">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-lg border border-border bg-background/50 p-3.5 text-xs">
              <p className="text-muted-foreground">Architecture &amp; Size</p>
              <p className="mt-1 font-semibold text-foreground">YOLOv12-small (A2C2f)</p>
              <p className="mt-0.5 text-muted-foreground">9.26M params · 18.97 MB .pt</p>
            </div>
            <div className="rounded-lg border border-border bg-background/50 p-3.5 text-xs">
              <p className="text-muted-foreground">Training Dataset</p>
              <p className="mt-1 font-semibold text-foreground">RDD2022</p>
              <p className="mt-0.5 text-muted-foreground">Multi-national dashcam corpus</p>
            </div>
            <div className="rounded-lg border border-border bg-background/50 p-3.5 text-xs">
              <p className="text-muted-foreground">Measured GPU Latency</p>
              <p className="mt-1 font-mono font-semibold text-foreground">24.0–24.1 ms p50</p>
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
              <strong className="text-foreground">Checkpoint source:</strong>{" "}
              <code className="font-mono text-foreground">rezzzq/yolo12s-road-damage-rdd2022</code>{" "}
              (<code className="font-mono">yolo12s_RDD2022_best.pt</code>, Ultralytics{" "}
              <code className="font-mono">8.4.251</code>). Defaults:{" "}
              <code className="font-mono">conf=0.25</code>, <code className="font-mono">iou=0.45</code>,{" "}
              <code className="font-mono">imgsz=640</code>.
            </p>
            {liveClasses.length > 0 ? (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="font-medium text-foreground">Live checkpoint classes:</span>
                {liveClasses.map(([idx, code]) => (
                  <span
                    key={idx}
                    className="inline-block cursor-default rounded-sm bg-secondary/70 px-2 py-0.5 font-mono text-[11px] text-muted-foreground select-text"
                  >
                    {idx}: {code}
                  </span>
                ))}
              </div>
            ) : null}
            <a
              href="https://huggingface.co/rezzzq/yolo12s-road-damage-rdd2022"
              target="_blank"
              rel="noreferrer"
              className="inline-flex w-fit items-center gap-1.5 font-medium text-primary-text hover:underline"
            >
              View model card on Hugging Face
              <HugeiconsIcon icon={LinkSquare02Icon} size={14} />
            </a>
          </div>

          <Table wrapperAriaLabel="Local YOLOv12s class mapping table">
            <TableHeader>
              <TableRow>
                <TableHead>Code</TableHead>
                <TableHead>Display Name</TableHead>
                <TableHead>Prototype Severity</TableHead>
                <TableHead>Weight</TableHead>
                <TableHead>Meaning</TableHead>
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
                  <TableCell className="whitespace-normal text-xs text-muted-foreground">
                    {item.description}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>

          <div className="grid gap-3 md:grid-cols-2 text-xs">
            <div className="rounded-lg border border-border bg-background/50 p-3.5 text-muted-foreground">
              <p className="mb-1.5 flex items-center gap-1.5 font-medium text-foreground">
                <HugeiconsIcon icon={AiChipIcon} size={14} className="text-primary-text" />
                Phase 6E Frozen Baseline Evaluation
              </p>
              <ul className="list-disc space-y-1 pl-4">
                <li>
                  <strong className="text-foreground">Close-up unseen Domain B (n=100, 156 potholes):</strong>{" "}
                  Pothole recall <strong className="font-mono text-foreground">33.3%</strong> (52/156),{" "}
                  AP@50 <strong className="font-mono text-foreground">40.1%</strong>, AP@50-95{" "}
                  <strong className="font-mono text-foreground">20.5%</strong>, precision{" "}
                  <span className="font-mono">67.5%</span>, large pothole recall{" "}
                  <span className="font-mono">32.1%</span> (34/106).
                </li>
                <li>
                  <strong className="text-foreground">Forward-facing Domain A (n=3,156):</strong>{" "}
                  mAP@50 was <span className="font-mono">97.8%</span> (24.1 ms p50),{" "}
                  <strong className="text-warning-text">likely reflecting RDD2022 training-split overlap</strong>{" "}
                  — not an independent generalization result or accuracy score.
                </li>
                <li>
                  Phase 1 sample check: 11 detections across 7 test images; 0 FP on clean Czech control.
                </li>
              </ul>
            </div>
            <div className="rounded-lg border border-border bg-background/50 p-3.5 text-muted-foreground">
              <p className="mb-1 flex items-center gap-1.5 font-medium text-foreground">
                <HugeiconsIcon icon={Shield01Icon} size={14} className="text-destructive-text" />
                Known Limitations &amp; License Note
              </p>
              <ul className="list-disc space-y-1 pl-4">
                <li>Perspective domain gap on giant close-up / water-filled craters.</li>
                <li>No real-photo <code className="font-mono">Repair</code> detection observed yet in test fixtures.</li>
                <li>Commercial closed-source networked use must review AGPL-3.0 obligations.</li>
              </ul>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* SECTION 2: CLOUD ROAD DAMAGE DET */}
      <Card className="border-sage/35">
        <CardHeader className="flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <CardTitle className="flex flex-wrap items-center gap-2">
              <HugeiconsIcon icon={CloudIcon} size={18} className="text-sage-text" />
              Experimental Cloud Model: Road Damage DET
              <Badge variant="warning">
                <HugeiconsIcon icon={TestTube01Icon} size={12} />
                Opt-In Only
              </Badge>
            </CardTitle>
            <CardDescription>
              External hosted inference via Roboflow Serverless Cloud API — requires internet,
              server-side <code className="font-mono">ROBOFLOW_API_KEY</code>, and explicit upload consent per image.
            </CardDescription>
          </div>
          <Badge variant={cloudStatus?.configured ? "sage" : "muted"}>
            {cloudStatus?.configured ? "API Key Configured" : "Key Not Set"}
          </Badge>
        </CardHeader>

        <CardContent className="flex flex-col gap-5 text-sm">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-lg border border-border bg-background/50 p-3.5 text-xs">
              <p className="text-muted-foreground">Actual Architecture</p>
              <p className="mt-1 font-semibold text-foreground">YOLOv8n</p>
              <p className="mt-0.5 text-muted-foreground">Roboflow 3.0 Fast (ONNX FP32)</p>
            </div>
            <div className="rounded-lg border border-border bg-background/50 p-3.5 text-xs">
              <p className="text-muted-foreground">Model ID &amp; Provider</p>
              <p className="mt-1 truncate font-mono font-semibold text-foreground">
                road-damage-det-us3xf/1
              </p>
              <p className="mt-0.5 text-muted-foreground">Roboflow Serverless API</p>
            </div>
            <div className="rounded-lg border border-border bg-background/50 p-3.5 text-xs">
              <p className="text-muted-foreground">Measured Latency</p>
              <p className="mt-1 font-mono font-semibold text-foreground">1.45–3.02 s RTT</p>
              <p className="mt-0.5 text-muted-foreground">Compute: 6.3–63.4 ms server</p>
            </div>
            <div className="rounded-lg border border-border bg-background/50 p-3.5 text-xs">
              <p className="text-muted-foreground">License</p>
              <p className="mt-1 font-semibold text-success-text">CC BY 4.0</p>
              <p className="mt-0.5 text-muted-foreground">Verified via Roboflow metadata</p>
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <p className="text-xs font-medium text-foreground">
              Supported Original Cloud Classes (7 — never mapped to local D00–D40 or Repair):
            </p>
            <div className="flex flex-wrap gap-1.5">
              {cloudClasses.map((cls) => (
                <span
                  key={cls}
                  className="inline-block cursor-default rounded-sm bg-secondary/70 px-2 py-0.5 font-mono text-[11px] text-muted-foreground select-text"
                >
                  {cls}
                </span>
              ))}
            </div>
          </div>

          <div className="grid gap-3 md:grid-cols-2 text-xs">
            <div className="rounded-lg border border-border bg-background/50 p-3.5 text-muted-foreground">
              <p className="mb-1 font-medium text-foreground">
                Publisher-Reported v1 Metrics (NOT Our Benchmark)
              </p>
              <ul className="list-disc space-y-1 pl-4">
                <li>mAP@50: 86.95% · mAP@50-95: 68.79% (on 783 val images / 4,264 targets)</li>
                <li>Precision: 87.64% · Recall: 81.72%</li>
                <li>Dataset: 3,912 base images / 9,388 augmented (3× copies).</li>
                <li>Cannot be compared directly against RDD2022 YOLOv12s scores.</li>
              </ul>
            </div>
            <div className="rounded-lg border border-border bg-background/50 p-3.5 text-muted-foreground">
              <p className="mb-1 font-medium text-foreground">
                Our Actual Measured Observations (Phases 5A–5C)
              </p>
              <ul className="list-disc space-y-1 pl-4">
                <li>
                  Returned <strong>0 detections</strong> on all 4 RDD2022 dashcam photos (including
                  at conf=0.05 on India).
                </li>
                <li>
                  Detected central pothole on <strong>1 independent close-up example</strong>{" "}
                  (<code className="font-mono">pothole_kyiv_cc0.jpg</code>: 82.5% in 5A.2, 82.8% in 5C).
                </li>
                <li>
                  Produced a broad likely false-positive <code className="font-mono">patching</code>{" "}
                  box (~58%) over intact foreground asphalt.
                </li>
              </ul>
            </div>
          </div>

          <div className="flex items-start gap-2.5 rounded-lg border border-warning/25 bg-warning/8 p-3.5 text-xs text-muted-foreground">
            <HugeiconsIcon icon={AlertCircleIcon} size={16} className="mt-0.5 shrink-0 text-warning-text" />
            <div>
              <strong className="font-medium text-foreground">
                Privacy, Severity &amp; Generalization Notice:
              </strong>{" "}
              Images leave your computer only when you confirm upload in the consent dialog (zero
              automatic retries; credentials remain server-side in <code className="font-mono">.env</code>).
              Cloud predictions are <strong>not</strong> evaluated by the production severity engine
              and are <strong>not</strong> universally superior to local YOLOv12s — both models have
              complementary domain strengths.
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
