import { useRef, useState, type DragEvent } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  AiScanIcon,
  AlertCircleIcon,
  Cancel01Icon,
  CloudUploadIcon,
  FolderOpenIcon,
  GitCompareIcon,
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
export const MAX_BATCH_FILES = 20;

export interface SelectedImageMeta {
  file: File;
  previewUrl: string;
  naturalWidth: number | null;
  naturalHeight: number | null;
}

interface ImageDropzoneProps {
  selected: SelectedImageMeta | null;
  isAnalyzing: boolean;
  allowMultiple?: boolean;
  onSelectFile: (file: File) => void;
  onSelectMultiple?: (files: File[]) => void;
  onClear: () => void;
  onAnalyze: () => void;
  onValidationError: (message: string) => void;
  dropzoneHint?: string;
  analyzeLabel?: string;
  analyzingLabel?: string;
  isCloudMode?: boolean;
  scanVariant?: "v1_dashcam" | "v2_closeup" | "compare" | "experimental_cloud";
  analyzeDisabled?: boolean;
  hasBatchQueue?: boolean;
}

export function validateClientImageFile(file: File): string | null {
  const lower = file.name.toLowerCase();
  const hasAllowedExt = ACCEPTED_EXTENSIONS.some((ext) => lower.endsWith(ext));
  if (!hasAllowedExt) {
    return `Unsupported file type (${file.name}). Please choose JPG, JPEG, or PNG images.`;
  }
  if (file.size === 0) {
    return `The selected file (${file.name}) is empty. Please choose a valid road photograph.`;
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    return `${file.name} exceeds the 15 MB upload limit. Please select a smaller image.`;
  }
  return null;
}

export function ImageDropzone({
  selected,
  isAnalyzing,
  allowMultiple = false,
  onSelectFile,
  onSelectMultiple,
  onClear,
  onAnalyze,
  onValidationError,
  dropzoneHint = "JPG, JPEG, or PNG up to 15 MB. Forward-facing road views work best.",
  analyzeLabel = "Analyze road",
  analyzingLabel = "Analyzing road…",
  isCloudMode = false,
  scanVariant,
  analyzeDisabled = false,
  hasBatchQueue = false,
}: ImageDropzoneProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [errorUrl, setErrorUrl] = useState<string | null>(null);
  const previewError = Boolean(selected?.previewUrl && errorUrl === selected.previewUrl);
  const prefersReduced = useReducedMotion();

  const handleCandidateList = (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const rawFiles = Array.from(fileList);

    if (!allowMultiple || rawFiles.length === 1 || !onSelectMultiple) {
      const first = rawFiles[0];
      const err = validateClientImageFile(first);
      if (err) {
        onValidationError(err);
        return;
      }
      onSelectFile(first);
      return;
    }

    const capped = rawFiles.slice(0, MAX_BATCH_FILES);
    const valid: File[] = [];
    const errors: string[] = [];
    for (const file of capped) {
      const err = validateClientImageFile(file);
      if (err) {
        errors.push(err);
      } else {
        valid.push(file);
      }
    }
    if (rawFiles.length > MAX_BATCH_FILES) {
      errors.push(`Maximum ${MAX_BATCH_FILES} photos per batch survey; extra files were skipped.`);
    }
    if (errors.length > 0) {
      onValidationError(errors[0]);
    }
    if (valid.length === 1) {
      onSelectFile(valid[0]);
    } else if (valid.length > 1) {
      onSelectMultiple(valid);
    }
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.stopPropagation();
    setIsDragging(false);
    if (isAnalyzing) return;
    handleCandidateList(event.dataTransfer.files);
  };

  const actionIcon = isCloudMode
    ? CloudUploadIcon
    : scanVariant === "compare"
      ? GitCompareIcon
      : AiScanIcon;

  return (
    <div className="flex flex-col gap-3">
      <input
        ref={inputRef}
        type="file"
        multiple={allowMultiple}
        accept=".jpg,.jpeg,.png,image/jpeg,image/png"
        className="sr-only"
        aria-label={allowMultiple ? "Choose road image files" : "Choose road image file"}
        onChange={(event) => {
          handleCandidateList(event.target.files);
          event.target.value = "";
        }}
      />

      {!selected && !hasBatchQueue ? (
        <motion.div
          animate={
            prefersReduced
              ? { scale: 1 }
              : isDragging
                ? { scale: 1.012 }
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
            "rv-dot-surface flex flex-col items-center justify-center rounded-xl border border-dashed px-6 py-5 text-center transition-colors",
            isDragging
              ? "border-primary-text bg-primary/16 ring-2 ring-primary/35 shadow-lg"
              : "border-border hover:border-sage/70 hover:bg-secondary/25",
          )}
        >
          <div className="mb-2 flex size-10 items-center justify-center rounded-xl bg-primary/22 text-primary-text">
            <HugeiconsIcon icon={CloudUploadIcon} size={22} />
          </div>
          <p className="text-sm font-semibold text-foreground">
            {allowMultiple
              ? "Drag & drop road photo(s) here"
              : "Drag & drop a road photo here"}
          </p>
          <p className="mt-1 max-w-lg text-xs text-muted-foreground">{dropzoneHint}</p>
          <div className="mt-3.5 flex flex-wrap items-center justify-center gap-2.5">
            <Button
              type="button"
              variant="default"
              onClick={() => inputRef.current?.click()}
            >
              <HugeiconsIcon icon={FolderOpenIcon} size={17} />
              {allowMultiple ? "Browse image(s)" : "Browse image"}
            </Button>
          </div>
        </motion.div>
      ) : selected ? (
        <div className="flex flex-col gap-4 rounded-xl border border-border bg-background/50 p-4 lg:flex-row lg:items-center">
          <div className="relative h-40 w-full shrink-0 overflow-hidden rounded-lg border border-border bg-secondary/40 lg:h-32 lg:w-52">
            {previewError ? (
              <div className="flex h-full w-full flex-col items-center justify-center gap-1.5 px-3 text-center text-xs text-muted-foreground">
                <HugeiconsIcon icon={AlertCircleIcon} size={20} className="text-warning-text" />
                <span>Preview unavailable</span>
              </div>
            ) : (
              <img
                src={selected.previewUrl}
                alt={`Selected road photo ${selected.file.name}`}
                onError={() => setErrorUrl(selected.previewUrl)}
                className="h-full w-full object-cover"
              />
            )}
            <ScanBeamOverlay
              active={isAnalyzing}
              isCloudMode={isCloudMode}
              modeVariant={scanVariant}
            />
          </div>

          <div className="flex min-w-0 flex-1 flex-col gap-2.5">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <HugeiconsIcon icon={Image01Icon} size={16} className="shrink-0 text-primary-text" />
                  <p className="truncate text-sm font-semibold text-foreground">
                    {selected.file.name}
                  </p>
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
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

            <div className="flex flex-wrap items-center gap-2.5 pt-0.5">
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
                    <HugeiconsIcon icon={actionIcon} size={18} />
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
                {allowMultiple ? "Choose image(s)" : "Choose another image"}
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
