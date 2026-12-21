import { Link } from "react-router-dom";
import { HugeiconsIcon } from "@hugeicons/react";
import { BalanceScaleIcon, InformationCircleIcon } from "@hugeicons/core-free-icons";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { DAMAGE_CLASSES, getSeverityBadgeVariant } from "@/utils/formatting";

export function SeverityPrioritization() {
  return (
    <div className="flex flex-col gap-6">
      <div>
        <h2 className="text-xl font-semibold tracking-tight text-foreground">
          Severity Prioritization
        </h2>
        <p className="mt-0.5 text-sm text-muted-foreground">
          Transparent prototype scoring rules returned verbatim from the RoadVision backend.
        </p>
      </div>

      <Card className="border-warning/30 bg-warning/5">
        <CardContent className="flex items-start gap-3 p-4">
          <HugeiconsIcon
            icon={InformationCircleIcon}
            size={20}
            className="mt-0.5 shrink-0 text-warning"
          />
          <div className="text-xs leading-relaxed text-foreground/90">
            <strong className="font-semibold">Preliminary Visual-Risk Disclaimer:</strong> The
            priority score is a prototype heuristic for demonstration and triage ranking — it is{" "}
            <strong className="font-semibold">not</strong> a certified structural or civil
            engineering assessment. Detector <em>confidence</em> measures prediction certainty, not
            physical crack depth or pothole severity.
          </div>
        </CardContent>
      </Card>

      <EmptyState
        icon={BalanceScaleIcon}
        title="No inspection scored yet"
        description="Analyze a road image to view its backend-calculated priority score, category breakdown, and maintenance recommendations."
        action={
          <Button asChild size="sm">
            <Link to="/inspect">Run Road Inspection</Link>
          </Button>
        }
      />

      <Card>
        <CardHeader>
          <CardTitle>Damage Category Weights &amp; Scoring Methodology</CardTitle>
          <CardDescription>
            Mirror of the backend rule engine in <code className="font-mono text-xs">severity.py</code>.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-5">
          <div className="rounded-lg border border-border bg-background/60 p-4 font-mono text-xs text-foreground">
            score = min(100, round(sum(weight × confidence) × 25))
            <div className="mt-2 font-sans text-muted-foreground">
              Active damage bands: <strong>0–30</strong> Low · <strong>31–65</strong> Medium ·{" "}
              <strong>66–100</strong> High · Zero detections: <strong>None</strong> · Repair only:{" "}
              <strong>Informational</strong>
            </div>
          </div>

          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Class Code</TableHead>
                <TableHead>Damage Category</TableHead>
                <TableHead>Category Severity</TableHead>
                <TableHead>Risk Weight</TableHead>
                <TableHead>Description</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {DAMAGE_CLASSES.map((item) => (
                <TableRow key={item.code}>
                  <TableCell className="font-mono text-xs text-foreground">{item.code}</TableCell>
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
    </div>
  );
}
