import { useEffect, useRef, useState, type DragEvent } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  AiScanIcon,
  AlertCircleIcon,
  Cancel01Icon,
  CloudUploadIcon,
  FolderOpenIcon,
  Image01Icon,
  Loading03Icon,
} from "@hugeicons/core-free-icons";
import { SPRING_CRISP } from "@/components/motion/MotionPrimitives";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { formatBytes } from "@/utils/formatting";
import { ScanBeamOverlay } from "./ScanBeamOverlay";

const ACCEPTED_EXTENSIONS = [".jpg", ".jpeg", ".png"];
const MAX_UPLOAD_BYTES = 15 * 1024 * 1024;

export interface SelectedImageMeta {
  file: File;
  previewUrl: string;
  naturalWidth: number | null;
  naturalHeight: number | null;
}

interface ImageDropzoneProps {
  selected: SelectedImageMeta | null;
  isAnalyzing: boolean;
  onSelectFile: (file: File) => void;
  onClear: () => void;
  onAnalyze: () => void;
  onValidationError: (message: string) => void;
  dropzoneHint?: string;
  analyzeLabel?: string;
  analyzingLabel?: string;
  isCloudMode?: boolean;
  analyzeDisabled?: boolean;
}

export function validateClientImageFile(file: File): string | null {
  const lower = file.name.toLowerCase();
  const hasAllowedExt = ACCEPTED_EXTENSIONS.some((ext) => lower.endsWith(ext));
  if (!hasAllowedExt) {
    return "Unsupported file type. Please choose a JPG, JPEG, or PNG image.";
  }
  if (file.size === 0) {
    return "The selected file is empty. Please choose a valid road photograph.";
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    return "File exceeds the 15 MB upload limit. Please select a smaller image.";
  }
  return null;
}

export function ImageDropzone({
  selected,
  isAnalyzing,
  onSelectFile,
  onClear,
  onAnalyze,
  onValidationError,
  dropzoneHint = "JPG, JPEG, or PNG up to 15 MB. Forward-facing road views work best.",
  analyzeLabel = "Analyze road",
  analyzingLabel = "Analyzing road…",
  isCloudMode = false,
  analyzeDisabled = false,
}: ImageDropzoneProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [previewError, setPreviewError] = useState(false);
  const prefersReduced = useReducedMotion();

  useEffect(() => {
    setPreviewError(false);
  }, [selected?.previewUrl]);

  const handleCandidate = (file: File | undefined) => {
    if (!file) return;
    const error = validateClientImageFile(file);
    if (error) {
      onValidationError(error);
      return;
    }
    onSelectFile(file);
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.stopPropagation();
    setIsDragging(false);
    if (isAnalyzing) return;
    handleCandidate(event.dataTransfer.files?.[0]);
  };

  return (
    <div className="flex flex-col gap-4">
      <input
        ref={inputRef}
        type="file"
        accept=".jpg,.jpeg,.png,image/jpeg,image/png"
        className="sr-only"
        aria-label="Choose road image file"
        onChange={(event) => {
          handleCandidate(event.target.files?.[0]);
          // Reset input value so the same file can be re-selected after clearing.
          event.target.value = "";
        }}
      />

      {!selected ? (
        <motion.div
          animate={
            prefersReduced
              ? { scale: 1 }
              : isDragging
                ? { scale: 1.015 }
                : { scale: 1 }
          }
          transition={prefersReduced ? { duration: 0 } : SPRING_CRISP}
          onDragOver={(e) => {
            e.preventDefault();
            if (!isAnalyzing) setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
          className={cn(
            "rv-dot-surface flex flex-col items-center justify-center rounded-xl border border-dashed px-6 py-7 text-center transition-colors",
            isDragging
              ? "border-primary-text bg-primary/16 ring-2 ring-primary/35 shadow-lg"
              : "border-border hover:border-sage/70 hover:bg-secondary/25",
          )}
        >
          <div className="mb-2.5 flex size-11 items-center justify-center rounded-xl bg-primary/22 text-primary-text">
            <HugeiconsIcon icon={CloudUploadIcon} size={23} />
          </div>
          <p className="text-sm font-semibold text-foreground">
            Drag &amp; drop a road photo here
          </p>
          <p className="mt-1 max-w-md text-xs text-muted-foreground">{dropzoneHint}</p>
          <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
            <Button
              type="button"
              variant="default"
              onClick={() => inputRef.current?.click()}
            >
              <HugeiconsIcon icon={FolderOpenIcon} size={17} />
              Browse image
            </Button>
          </div>
        </motion.div>
      ) : (
        <div className="flex flex-col gap-4 rounded-xl border border-border bg-background/50 p-4 lg:flex-row lg:items-center">
          <div className="relative h-44 w-full shrink-0 overflow-hidden rounded-lg border border-border bg-secondary/40 lg:h-36 lg:w-56">
            {previewError ? (
              <div className="flex h-full w-full flex-col items-center justify-center gap-1.5 px-3 text-center text-xs text-muted-foreground">
                <HugeiconsIcon icon={AlertCircleIcon} size={20} className="text-warning-text" />
                <span>Preview unavailable</span>
              </div>
            ) : (
              <img
                src={selected.previewUrl}
                alt={`Selected road photo ${selected.file.name}`}
                onError={() => setPreviewError(true)}
                className="h-full w-full object-cover"
              />
            )}
            <ScanBeamOverlay active={isAnalyzing} isCloudMode={isCloudMode} />
          </div>

          <div className="flex min-w-0 flex-1 flex-col gap-3">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <HugeiconsIcon icon={Image01Icon} size={16} className="shrink-0 text-primary-text" />
                  <p className="truncate text-sm font-semibold text-foreground">
                    {selected.file.name}
                  </p>
                </div>
                <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                  <span>
                    Dimensions:{" "}
                    <strong className="font-mono text-foreground">
                      {selected.naturalWidth && selected.naturalHeight
                        ? `${selected.naturalWidth} × ${selected.naturalHeight} px`
                        : previewError
                          ? "Unreadable"
                          : "Reading…"}
                    </strong>
                  </span>
                  <span>
                    File size:{" "}
                    <strong className="font-mono text-foreground">
                      {formatBytes(selected.file.size)}
                    </strong>
                  </span>
                  <span>
                    Type:{" "}
                    <strong className="font-mono text-foreground">
                      {selected.file.type || selected.file.name.split(".").pop()?.toUpperCase()}
                    </strong>
                  </span>
                </div>
              </div>

              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="shrink-0"
                disabled={isAnalyzing}
                onClick={onClear}
                aria-label="Remove selected image"
              >
                <HugeiconsIcon icon={Cancel01Icon} size={17} />
              </Button>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <Button
                type="button"
                variant={isCloudMode ? "sage" : "default"}
                size="lg"
                disabled={isAnalyzing || analyzeDisabled}
                onClick={onAnalyze}
              >
                {isAnalyzing ? (
                  <>
                    <HugeiconsIcon icon={Loading03Icon} size={18} className="animate-spin" />
                    {analyzingLabel}
                  </>
                ) : (
                  <>
                    <HugeiconsIcon icon={isCloudMode ? CloudUploadIcon : AiScanIcon} size={18} />
                    {analyzeLabel}
                  </>
                )}
              </Button>
              <Button
                type="button"
                variant="outline"
                disabled={isAnalyzing}
                onClick={() => inputRef.current?.click()}
              >
                Choose another image
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
