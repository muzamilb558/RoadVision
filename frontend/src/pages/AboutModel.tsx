import { HugeiconsIcon } from "@hugeicons/react";
import {
  AiChipIcon,
  AlertCircleIcon,
  Database01Icon,
  LinkSquare02Icon,
  ServerStack01Icon,
  Shield01Icon,
  SlidersHorizontalIcon,
} from "@hugeicons/core-free-icons";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useInspection } from "@/context/InspectionContext";
import { API_BASE_URL } from "@/services/api";
import { DAMAGE_CLASSES, getSeverityBadgeVariant } from "@/utils/formatting";

const WORKFLOW_STEPS = [
  {
    step: "1",
    title: "Image Upload",
    detail: "JPG, JPEG, or PNG photo uploaded via multipart/form-data (max 15 MB).",
  },
  {
    step: "2",
    title: "Validation & Decode",
    detail: "Pillow verifies format, size, EXIF orientation, and converts to BGR.",
  },
  {
    step: "3",
    title: "YOLOv12s Inference",
    detail: "Local Ultralytics checkpoint predicts damage classes, confidences, and boxes.",
  },
  {
    step: "4",
    title: "Severity Scoring",
    detail: "Rule engine assigns category severities and prototype score (0–100).",
  },
  {
    step: "5",
    title: "Annotated Output",
    detail: "Ultralytics renders bounding boxes to a unique JPEG served at /outputs/.",
  },
];

export function AboutModel() {
  const {
    healthState: { health, connectionState, error },
  } = useInspection();

  const liveClasses = health?.classes ? Object.entries(health.classes) : [];

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h2 className="text-xl font-semibold tracking-tight text-foreground">About the Model</h2>
        <p className="mt-0.5 text-sm text-muted-foreground">
          Verified technical profile of the local road-damage detector selected in Phase 1, paired
          with live runtime status from FastAPI.
        </p>
      </div>

      <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <Card>
          <CardContent className="p-5">
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <HugeiconsIcon icon={AiChipIcon} size={16} className="text-primary" />
              <span>Model</span>
            </div>
            <p className="mt-2 text-base font-semibold text-foreground">YOLOv12s RDD2022</p>
            <p className="mt-0.5 text-xs text-muted-foreground">A2C2f attention architecture</p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-5">
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <HugeiconsIcon icon={Database01Icon} size={16} className="text-info" />
              <span>Training Dataset</span>
            </div>
            <p className="mt-2 text-base font-semibold text-foreground">RDD2022</p>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Multi-national road damage corpus
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-5">
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <HugeiconsIcon icon={SlidersHorizontalIcon} size={16} className="text-warning" />
              <span>Verified Defaults</span>
            </div>
            <p className="mt-2 font-mono text-sm font-semibold text-foreground">
              conf 0.25 · iou 0.45 · 640px
            </p>
            <p className="mt-0.5 text-xs text-muted-foreground">No external API keys required</p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-5">
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <HugeiconsIcon icon={ServerStack01Icon} size={16} className="text-success" />
              <span>Live Runtime Device</span>
            </div>
            <div className="mt-2 flex items-center gap-2">
              <p className="font-mono text-base font-semibold text-foreground">
                {health?.device ?? "unavailable"}
              </p>
              <Badge
                variant={
                  connectionState === "online"
                    ? "success"
                    : connectionState === "degraded"
                      ? "warning"
                      : "danger"
                }
              >
                {connectionState === "online"
                  ? "Available"
                  : connectionState === "degraded"
                    ? "Degraded"
                    : connectionState === "checking"
                      ? "Checking"
                      : "Offline"}
              </Badge>
            </div>
            <p className="mt-0.5 truncate text-xs text-muted-foreground">
              {error ? "Backend unreachable" : `Endpoint: ${API_BASE_URL}`}
            </p>
          </CardContent>
        </Card>
      </section>

      <Card>
        <CardHeader>
          <CardTitle>Model Source, Architecture &amp; Live Class Metadata</CardTitle>
          <CardDescription>
            Local checkpoint reused directly from Phase 1 without hosted inference APIs.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-3 text-sm text-muted-foreground">
          <p>
            RoadVision runs{" "}
            <code className="font-mono text-xs text-foreground">
              rezzzq/yolo12s-road-damage-rdd2022
            </code>{" "}
            (<code className="font-mono text-xs text-foreground">yolo12s_RDD2022_best.pt</code>,
            18.97 MB, 9.26M parameters) natively via official Ultralytics (
            <code className="font-mono text-xs text-foreground">8.4.251</code>) on the local FastAPI
            server — no custom YOLOv12 git fork or cloud token is required.
          </p>
          {liveClasses.length > 0 ? (
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <span className="text-xs font-medium text-foreground">Live checkpoint classes:</span>
              {liveClasses.map(([idx, code]) => (
                <Badge key={idx} variant="secondary" className="font-mono text-xs">
                  {idx}: {code}
                </Badge>
              ))}
            </div>
          ) : null}
          <a
            href="https://huggingface.co/rezzzq/yolo12s-road-damage-rdd2022"
            target="_blank"
            rel="noreferrer"
            className="inline-flex w-fit items-center gap-1.5 text-sm font-medium text-primary hover:underline"
          >
            View model card on Hugging Face
            <HugeiconsIcon icon={LinkSquare02Icon} size={15} />
          </a>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Supported Damage Categories (5)</CardTitle>
          <CardDescription>
            Native class mapping read dynamically from checkpoint metadata.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Class Code</TableHead>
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
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Inference Pipeline Workflow</CardTitle>
          <CardDescription>End-to-end local processing path from upload to report.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-3 md:grid-cols-5">
          {WORKFLOW_STEPS.map((item) => (
            <div
              key={item.step}
              className="rounded-lg border border-border bg-background/50 p-4"
            >
              <div className="mb-2 flex size-7 items-center justify-center rounded-md bg-primary/14 font-mono text-xs font-semibold text-primary">
                {item.step}
              </div>
              <div className="text-sm font-medium text-foreground">{item.title}</div>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{item.detail}</p>
            </div>
          ))}
        </CardContent>
      </Card>

      <section className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <HugeiconsIcon icon={AlertCircleIcon} size={18} className="text-warning" />
              Known Evaluation Limitations
            </CardTitle>
            <CardDescription>Observed directly during Phase 1 real-image testing.</CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="flex list-disc flex-col gap-2 pl-5 text-sm text-muted-foreground">
              <li>
                <strong className="text-foreground">Perspective domain gap:</strong> Trained mainly
                on forward-facing dashcam views (RDD2022). Extreme close-up macro pothole photos may
                miss the central crater while still catching surrounding cracks.
              </li>
              <li>
                <strong className="text-foreground">Repair class untested on real photo:</strong>{" "}
                Class ID 4 (<code className="font-mono text-xs">Repair</code>) is supported and
                unit-tested in severity scoring, though none of the 7 Phase 1 sample photos
                triggered it.
              </li>
              <li>
                <strong className="text-foreground">No fabricated benchmark scores:</strong>{" "}
                Cross-dataset advertised mAP metrics are intentionally omitted because candidate
                models were trained on different splits and taxonomies.
              </li>
            </ul>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <HugeiconsIcon icon={Shield01Icon} size={18} className="text-destructive" />
              Licensing Disclosure (AGPL-3.0)
            </CardTitle>
            <CardDescription>
              Important discrepancy identified during Phase 1 verification.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-2.5 text-sm text-muted-foreground">
            <p>
              While the Hugging Face model card YAML for{" "}
              <code className="font-mono text-xs text-foreground">
                rezzzq/yolo12s-road-damage-rdd2022
              </code>{" "}
              declares <strong className="text-foreground">MIT</strong>, both the embedded PyTorch
              checkpoint metadata (
              <code className="font-mono text-xs text-foreground">ckpt[&apos;license&apos;]</code>)
              and the Ultralytics runtime framework declare{" "}
              <strong className="text-foreground">AGPL-3.0</strong>.
            </p>
            <p>
              For academic mini-project demonstrations this is suitable; any commercial or
              closed-source networked deployment would require reviewing AGPL-3.0 obligations or
              obtaining an Ultralytics enterprise license.
            </p>
          </CardContent>
        </Card>
      </section>
    </div>
  );
}
