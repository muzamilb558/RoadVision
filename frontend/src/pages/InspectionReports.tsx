import { Link } from "react-router-dom";
import { HugeiconsIcon } from "@hugeicons/react";
import { Download04Icon, File02Icon } from "@hugeicons/core-free-icons";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";

export function InspectionReports() {
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-foreground">
            Inspection Reports
          </h2>
          <p className="mt-0.5 text-sm text-muted-foreground">
            Session inspection log with real predictions and downloadable CSV reports.
          </p>
        </div>
        <Button size="sm" variant="outline" disabled>
          <HugeiconsIcon icon={Download04Icon} size={16} />
          Export CSV
        </Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Session Inspection History</CardTitle>
          <CardDescription>
            Records are stored in browser memory only and reset when the page is refreshed.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <EmptyState
            icon={File02Icon}
            title="No inspection reports yet"
            description="Complete a road damage inspection to generate a timestamped record and enable CSV export."
            action={
              <Button asChild size="sm">
                <Link to="/inspect">Start Inspection</Link>
              </Button>
            }
          />
        </CardContent>
      </Card>
    </div>
  );
}
