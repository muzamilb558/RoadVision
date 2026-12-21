import { Link, useNavigate } from "react-router-dom";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  Delete02Icon,
  Download04Icon,
  EyeIcon,
  File02Icon,
} from "@hugeicons/core-free-icons";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useInspection } from "@/context/InspectionContext";
import {
  downloadSessionReportCsv,
  downloadSingleInspectionCsv,
} from "@/utils/csv";
import { formatTimestamp, getPriorityBadgeVariant } from "@/utils/formatting";

export function InspectionReports() {
  const navigate = useNavigate();
  const { records, selectRecord, clearSession } = useInspection();

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-foreground">
            Inspection Reports
          </h2>
          <p className="mt-0.5 text-sm text-muted-foreground">
            Real inspection history from this browser session with downloadable CSV reports.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {records.length > 0 ? (
            <Button size="sm" variant="outline" onClick={clearSession}>
              <HugeiconsIcon icon={Delete02Icon} size={16} />
              Clear Session
            </Button>
          ) : null}
          <Button
            size="sm"
            disabled={records.length === 0}
            onClick={() => downloadSessionReportCsv(records)}
          >
            <HugeiconsIcon icon={Download04Icon} size={16} />
            Export Session CSV
          </Button>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Session Inspection History ({records.length})</CardTitle>
          <CardDescription>
            Records live in frontend memory only and are never persisted or fabricated.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {records.length === 0 ? (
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
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Inspection Timestamp</TableHead>
                  <TableHead>Image Filename</TableHead>
                  <TableHead>Detection Count</TableHead>
                  <TableHead>Priority Score</TableHead>
                  <TableHead>Severity Classification</TableHead>
                  <TableHead className="text-right">Report Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {records.map((rec) => (
                  <TableRow key={rec.id}>
                    <TableCell className="text-xs text-muted-foreground">
                      {formatTimestamp(rec.timestamp)}
                    </TableCell>
                    <TableCell className="max-w-[220px] truncate font-medium text-foreground">
                      {rec.prediction.image_name}
                    </TableCell>
                    <TableCell className="font-mono text-xs tabular-nums">
                      {rec.prediction.total_detections}
                    </TableCell>
                    <TableCell className="font-mono text-xs font-semibold tabular-nums">
                      {rec.prediction.priority_score} / 100
                    </TableCell>
                    <TableCell>
                      <Badge variant={getPriorityBadgeVariant(rec.prediction.overall_priority)}>
                        {rec.prediction.overall_priority}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => {
                            selectRecord(rec.id);
                            navigate("/detections");
                          }}
                        >
                          <HugeiconsIcon icon={EyeIcon} size={14} />
                          View
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => downloadSingleInspectionCsv(rec)}
                        >
                          <HugeiconsIcon icon={Download04Icon} size={14} />
                          CSV
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
