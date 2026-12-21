import { Link } from "react-router-dom";
import { HugeiconsIcon, type IconSvgElement } from "@hugeicons/react";
import {
  Activity01Icon,
  Alert02Icon,
  AlertCircleIcon,
  Camera01Icon,
  CheckmarkCircle02Icon,
  Clock01Icon,
  DashboardSquare01Icon,
  ServerStack01Icon,
  Target02Icon,
} from "@hugeicons/core-free-icons";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";

interface KpiCardProps {
  label: string;
  value: string | number;
  note: string;
  icon: IconSvgElement;
  accent?: string;
}

function KpiCard({ label, value, note, icon, accent = "text-primary bg-primary/14" }: KpiCardProps) {
  return (
    <Card>
      <CardContent className="flex items-start justify-between gap-4 p-5">
        <div className="min-w-0">
          <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
            {label}
          </p>
          <p className="mt-2 text-2xl font-semibold tracking-tight text-foreground tabular-nums">
            {value}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">{note}</p>
        </div>
        <div className={`flex size-10 shrink-0 items-center justify-center rounded-lg ${accent}`}>
          <HugeiconsIcon icon={icon} size={20} />
        </div>
      </CardContent>
    </Card>
  );
}

export function Overview() {
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-foreground">
            Inspection Overview
          </h2>
          <p className="mt-0.5 text-sm text-muted-foreground">
            Session-based metrics derived exclusively from live YOLOv12s inspections in this browser
            tab.
          </p>
        </div>
        <Badge variant="muted">Session-based metrics</Badge>
      </div>

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <KpiCard
          label="Images Analyzed"
          value={0}
          note="Current session"
          icon={Camera01Icon}
        />
        <KpiCard
          label="Total Detections"
          value={0}
          note="Across all uploads"
          icon={Target02Icon}
          accent="text-info bg-info/14"
        />
        <KpiCard
          label="High Priority"
          value={0}
          note="Score 66–100"
          icon={Alert02Icon}
          accent="text-destructive bg-destructive/14"
        />
        <KpiCard
          label="Medium Priority"
          value={0}
          note="Score 31–65"
          icon={AlertCircleIcon}
          accent="text-warning bg-warning/14"
        />
        <KpiCard
          label="Low Priority"
          value={0}
          note="Score 0–30"
          icon={CheckmarkCircle02Icon}
          accent="text-success bg-success/14"
        />
      </section>

      <section className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Damage Category Distribution</CardTitle>
            <CardDescription>
              Breakdown by RDD2022 class code (D00, D10, D20, D40, Repair) for this session.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <EmptyState
              icon={DashboardSquare01Icon}
              title="No detections yet"
              description="Analyze a road photograph to populate live damage category counts."
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Severity Distribution</CardTitle>
            <CardDescription>
              Individual detection counts by prototype severity label for this session.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <EmptyState
              icon={Activity01Icon}
              title="No severity data yet"
              description="Severity distribution updates automatically after each inspection."
            />
          </CardContent>
        </Card>
      </section>

      <section className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Recent Inspection Activity</CardTitle>
            <CardDescription>Latest road photographs analyzed during this session.</CardDescription>
          </CardHeader>
          <CardContent>
            <EmptyState
              icon={Clock01Icon}
              title="No inspections recorded yet"
              description="Run your first road damage inspection to review results, bounding boxes, and priority scores here."
              action={
                <Button asChild size="sm">
                  <Link to="/inspect">Open Road Inspection</Link>
                </Button>
              }
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Backend &amp; Model Status</CardTitle>
            <CardDescription>Local FastAPI inference endpoint health.</CardDescription>
          </CardHeader>
          <CardContent>
            <EmptyState
              icon={ServerStack01Icon}
              title="Status check pending"
              description="Live health monitoring connects to GET /api/health."
              className="py-8"
            />
          </CardContent>
        </Card>
      </section>
    </div>
  );
}
