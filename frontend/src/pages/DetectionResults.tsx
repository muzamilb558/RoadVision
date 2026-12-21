import { Link } from "react-router-dom";
import { Target02Icon } from "@hugeicons/core-free-icons";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Table, TableBody, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export function DetectionResults() {
  return (
    <div className="flex flex-col gap-6">
      <div>
        <h2 className="text-xl font-semibold tracking-tight text-foreground">Detection Results</h2>
        <p className="mt-0.5 text-sm text-muted-foreground">
          Detailed bounding boxes, class codes, detector confidence, and prototype severity for the
          selected inspection.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Detected Defects</CardTitle>
          <CardDescription>
            Bounding box coordinates are reported in original-image pixels as [x1, y1, x2, y2].
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>#</TableHead>
                <TableHead>Damage Type</TableHead>
                <TableHead>Class Code</TableHead>
                <TableHead>Confidence</TableHead>
                <TableHead>Bounding Box</TableHead>
                <TableHead>Severity</TableHead>
                <TableHead>Priority Weight</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody />
          </Table>

          <EmptyState
            icon={Target02Icon}
            title="No detection records available"
            description="Run an inspection on the Road Inspection page to inspect real bounding boxes and confidence scores."
            action={
              <Button asChild size="sm">
                <Link to="/inspect">Analyze a Road Image</Link>
              </Button>
            }
          />
        </CardContent>
      </Card>
    </div>
  );
}
