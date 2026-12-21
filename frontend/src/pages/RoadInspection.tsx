import { HugeiconsIcon } from "@hugeicons/react";
import { CloudUploadIcon, Image01Icon } from "@hugeicons/core-free-icons";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";

export function RoadInspection() {
  return (
    <div className="flex flex-col gap-6">
      <div>
        <h2 className="text-xl font-semibold tracking-tight text-foreground">
          Road Inspection Workspace
        </h2>
        <p className="mt-0.5 text-sm text-muted-foreground">
          Upload a JPG, JPEG, or PNG road photograph to detect cracks, potholes, and repaired areas
          with the local YOLOv12s model.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Upload Road Photograph</CardTitle>
          <CardDescription>
            Supported formats: JPG, JPEG, PNG (max 15 MB). Forward-facing street/dashcam images
            produce the most reliable results.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="rv-dot-surface flex flex-col items-center justify-center rounded-xl border border-dashed border-border px-6 py-14 text-center">
            <div className="mb-3 flex size-12 items-center justify-center rounded-xl bg-primary/14 text-primary">
              <HugeiconsIcon icon={CloudUploadIcon} size={24} />
            </div>
            <p className="text-sm font-medium text-foreground">
              Drag and drop a road image here, or browse from your device
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              Live upload and FastAPI inference controls are connected in the integration step.
            </p>
          </div>
        </CardContent>
      </Card>

      <EmptyState
        icon={Image01Icon}
        title="No active inspection image"
        description="Once you upload and analyze a road photo, original vs. annotated previews and the detection summary will appear here."
      />
    </div>
  );
}
