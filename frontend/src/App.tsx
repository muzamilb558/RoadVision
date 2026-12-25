import { MotionConfig } from "framer-motion";
import { BrowserRouter, Navigate, Route, Routes, useLocation } from "react-router-dom";
import { AppShell } from "@/components/layout/AppShell";
import { BackendStatusBadge } from "@/components/layout/BackendStatusBadge";
import { PageTransition } from "@/components/motion/MotionPrimitives";
import { ToastProvider } from "@/components/ui/ToastProvider";
import { InspectionProvider } from "@/context/InspectionContext";
import { AboutModel } from "@/pages/AboutModel";
import { DamageMap } from "@/pages/DamageMap";
import { DetectionResults } from "@/pages/DetectionResults";
import { InspectionDetail } from "@/pages/InspectionDetail";
import { InspectionReports } from "@/pages/InspectionReports";
import { Overview } from "@/pages/Overview";
import { RoadInspection } from "@/pages/RoadInspection";
import { SeverityPrioritization } from "@/pages/SeverityPrioritization";

function AnimatedRoutes() {
  const { pathname } = useLocation();
  return (
    <PageTransition routeKey={pathname}>
      <Routes>
        <Route path="/" element={<Overview />} />
        <Route path="/inspect" element={<RoadInspection />} />
        <Route path="/detections" element={<DetectionResults />} />
        <Route path="/severity" element={<SeverityPrioritization />} />
        <Route path="/reports" element={<InspectionReports />} />
        <Route path="/map" element={<DamageMap />} />
        <Route path="/inspections/:id" element={<InspectionDetail />} />
        <Route path="/model" element={<AboutModel />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </PageTransition>
  );
}

export function App() {
  return (
    <MotionConfig reducedMotion="user">
      <ToastProvider>
        <BrowserRouter>
          <InspectionProvider>
            <AppShell statusSlot={<BackendStatusBadge />}>
              <AnimatedRoutes />
            </AppShell>
          </InspectionProvider>
        </BrowserRouter>
      </ToastProvider>
    </MotionConfig>
  );
}
