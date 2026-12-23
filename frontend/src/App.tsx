import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AppShell } from "@/components/layout/AppShell";
import { BackendStatusBadge } from "@/components/layout/BackendStatusBadge";
import { InspectionProvider } from "@/context/InspectionContext";
import { AboutModel } from "@/pages/AboutModel";
import { DetectionResults } from "@/pages/DetectionResults";
import { InspectionDetail } from "@/pages/InspectionDetail";
import { InspectionReports } from "@/pages/InspectionReports";
import { Overview } from "@/pages/Overview";
import { RoadInspection } from "@/pages/RoadInspection";
import { SeverityPrioritization } from "@/pages/SeverityPrioritization";

export function App() {
  return (
    <BrowserRouter>
      <InspectionProvider>
        <AppShell statusSlot={<BackendStatusBadge />}>
          <Routes>
            <Route path="/" element={<Overview />} />
            <Route path="/inspect" element={<RoadInspection />} />
            <Route path="/detections" element={<DetectionResults />} />
            <Route path="/severity" element={<SeverityPrioritization />} />
            <Route path="/reports" element={<InspectionReports />} />
            <Route path="/inspections/:id" element={<InspectionDetail />} />
            <Route path="/model" element={<AboutModel />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </AppShell>
      </InspectionProvider>
    </BrowserRouter>
  );
}
