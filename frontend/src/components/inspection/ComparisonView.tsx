import { useState } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  AlertCircleIcon,
  ArrowExpand01Icon,
  Cancel01Icon,
} from "@hugeicons/core-free-icons";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ModalDialog } from "@/components/ui/modal-dialog";

interface ComparisonViewProps {
  imageName: string;
  imageWidth: number;
  imageHeight: number;
  originalUrl: string;
  annotatedUrl: string;
  totalDetections: number;
  annotatedDescription?: string;
  annotatedAlt?: string;
}

export function ComparisonView({
  imageName,
  imageWidth,
  imageHeight,
  originalUrl,
  annotatedUrl,
  totalDetections,
  annotatedDescription = "Rendered directly from YOLOv12s predictions",
  annotatedAlt,
}: ComparisonViewProps) {
  const [annotatedError, setAnnotatedError] = useState(false);
  const [lightbox, setLightbox] = useState<{ src: string; label: string } | null>(null);

  return (
    <>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="overflow-hidden">
          <CardHeader className="flex-row items-center justify-between gap-2 pb-3">
            <div className="min-w-0">
              <CardTitle className="text-sm">Original Road Image</CardTitle>
              <CardDescription className="truncate text-xs">
                {imageName} · {imageWidth}×{imageHeight} px
              </CardDescription>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="shrink-0"
              onClick={() => setLightbox({ src: originalUrl, label: `Original — ${imageName}` })}
              aria-label="Expand original image"
            >
              <HugeiconsIcon icon={ArrowExpand01Icon} size={16} />
            </Button>
          </CardHeader>
          <CardContent>
            <div className="flex aspect-[4/3] items-center justify-center overflow-hidden rounded-lg border border-border bg-background/70">
              <img
                src={originalUrl}
                alt={`Original road photograph ${imageName}`}
                className="h-full w-full object-contain"
              />
            </div>
          </CardContent>
        </Card>

        <Card className="overflow-hidden">
          <CardHeader className="flex-row items-center justify-between gap-2 pb-3">
            <div className="min-w-0">
              <CardTitle className="flex items-center gap-2 text-sm">
                Annotated Detection Output
                <Badge variant={totalDetections > 0 ? "default" : "muted"}>
                  {totalDetections} {totalDetections === 1 ? "box" : "boxes"}
                </Badge>
              </CardTitle>
              <CardDescription className="truncate text-xs">
                {annotatedDescription}
              </CardDescription>
            </div>
            {!annotatedError ? (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="shrink-0"
                onClick={() =>
                  setLightbox({ src: annotatedUrl, label: `Annotated — ${imageName}` })
                }
                aria-label="Expand annotated image"
              >
                <HugeiconsIcon icon={ArrowExpand01Icon} size={16} />
              </Button>
            ) : null}
          </CardHeader>
          <CardContent>
            <div className="flex aspect-[4/3] items-center justify-center overflow-hidden rounded-lg border border-border bg-background/70">
              {annotatedError ? (
                <div className="flex flex-col items-center gap-2 p-6 text-center text-xs text-muted-foreground">
                  <HugeiconsIcon icon={AlertCircleIcon} size={22} className="text-warning-text" />
                  <p>Unable to load annotated output from the backend static endpoint.</p>
                </div>
              ) : (
                <img
                  src={annotatedUrl}
                  alt={annotatedAlt ?? `Annotated YOLOv12s detection output for ${imageName}`}
                  onError={() => setAnnotatedError(true)}
                  className="h-full w-full object-contain"
                />
              )}
            </div>
          </CardContent>
        </Card>
      </div>

      <ModalDialog
        open={Boolean(lightbox)}
        onClose={() => setLightbox(null)}
        ariaLabel={lightbox ? `Expanded image viewer: ${lightbox.label}` : "Expanded image viewer"}
        backdropClassName="bg-black/80"
        className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-xl border border-border bg-card shadow-2xl"
      >
        {lightbox ? (
          <>
            <div className="flex items-center justify-between gap-2 border-b border-border px-4 py-3">
              <p className="truncate text-sm font-medium text-foreground">{lightbox.label}</p>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="shrink-0"
                onClick={() => setLightbox(null)}
                aria-label="Close image viewer"
              >
                <HugeiconsIcon icon={Cancel01Icon} size={18} />
              </Button>
            </div>
            <div className="flex flex-1 items-center justify-center overflow-auto bg-background p-4">
              <img
                src={lightbox.src}
                alt={lightbox.label}
                className="max-h-[78vh] w-auto object-contain"
              />
            </div>
          </>
        ) : null}
      </ModalDialog>
    </>
  );
}
