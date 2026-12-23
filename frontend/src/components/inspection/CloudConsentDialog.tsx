import { useEffect, useState } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  Alert02Icon,
  Cancel01Icon,
  CloudUploadIcon,
  LockIcon,
} from "@hugeicons/core-free-icons";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatBytes } from "@/utils/formatting";

interface CloudConsentDialogProps {
  open: boolean;
  fileName: string;
  fileSizeBytes: number;
  dimensionsLabel: string;
  modelId: string;
  providerName: string;
  onCancel: () => void;
  onConfirm: () => void;
}

export function CloudConsentDialog({
  open,
  fileName,
  fileSizeBytes,
  dimensionsLabel,
  modelId,
  providerName,
  onCancel,
  onConfirm,
}: CloudConsentDialogProps) {
  const [acknowledged, setAcknowledged] = useState(false);

  useEffect(() => {
    if (open) {
      setAcknowledged(false);
    }
  }, [open, fileName]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-xs"
      onClick={onCancel}
      role="dialog"
      aria-modal="true"
      aria-labelledby="cloud-consent-title"
    >
      <div
        className="w-full max-w-lg rounded-xl border border-border bg-card shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-border px-5 py-4">
          <div className="flex items-center gap-2.5">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-sage/15 text-sage-text">
              <HugeiconsIcon icon={CloudUploadIcon} size={18} />
            </span>
            <div>
              <h3 id="cloud-consent-title" className="text-base font-semibold text-foreground">
                Confirm External Cloud Upload
              </h3>
              <p className="text-xs text-muted-foreground">
                Explicit permission required before leaving local inference
              </p>
            </div>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={onCancel}
            aria-label="Cancel external upload"
          >
            <HugeiconsIcon icon={Cancel01Icon} size={18} />
          </Button>
        </div>

        <div className="flex flex-col gap-4 px-5 py-4 text-sm">
          <div className="rounded-lg border border-border bg-background/60 p-3.5 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="truncate font-medium text-foreground">{fileName}</span>
              <Badge variant="warning">1 Cloud Request</Badge>
            </div>
            <p className="mt-1 text-muted-foreground">
              {dimensionsLabel} · {formatBytes(fileSizeBytes)} →{" "}
              <span className="text-foreground">{providerName}</span> (
              <code className="font-mono text-[11px]">{modelId}</code>)
            </p>
          </div>

          <ul className="flex flex-col gap-2 text-xs leading-relaxed text-muted-foreground">
            <li className="flex items-start gap-2">
              <HugeiconsIcon icon={Alert02Icon} size={15} className="mt-0.5 shrink-0 text-warning-text" />
              <span>
                This image <strong className="text-foreground">leaves your local machine</strong>{" "}
                and is transmitted over HTTPS to an external cloud provider for inference. Do not
                upload private or sensitive photos.
              </span>
            </li>
            <li className="flex items-start gap-2">
              <HugeiconsIcon icon={LockIcon} size={15} className="mt-0.5 shrink-0 text-sage-text" />
              <span>
                Credentials stay strictly server-side in <code className="font-mono">.env</code>.
                Only <strong className="text-foreground">one request</strong> is sent with{" "}
                <strong className="text-foreground">no automatic retries</strong> to protect your
                API quota.
              </span>
            </li>
            <li className="flex items-start gap-2">
              <HugeiconsIcon icon={Alert02Icon} size={15} className="mt-0.5 shrink-0 text-warning-text" />
              <span>
                After completion, the image, detections, and metadata are{" "}
                <strong className="text-foreground">saved locally in SQLite history</strong> so the
                record appears across Overview, Detections, Severity (as{" "}
                <em>Not Assessed</em>), and Reports. You can delete any record anytime from Reports.
              </span>
            </li>
          </ul>

          <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-border bg-secondary/35 p-3 text-xs text-foreground">
            <input
              type="checkbox"
              checked={acknowledged}
              onChange={(e) => setAcknowledged(e.target.checked)}
              className="mt-0.5 size-4 accent-primary"
            />
            <span>
              I understand this image will be sent to {providerName} for one experimental inference
              request and may consume API credits.
            </span>
          </label>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-border px-5 py-3.5">
          <Button type="button" variant="outline" onClick={onCancel}>
            Cancel
          </Button>
          <Button
            type="button"
            variant="sage"
            disabled={!acknowledged}
            onClick={onConfirm}
          >
            <HugeiconsIcon icon={CloudUploadIcon} size={16} />
            Confirm &amp; Upload to Cloud
          </Button>
        </div>
      </div>
    </div>
  );
}
