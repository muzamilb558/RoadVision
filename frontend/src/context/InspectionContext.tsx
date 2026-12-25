import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { useHealth, type UseHealthResult } from "@/hooks/useHealth";
import {
  checkCloudStatus,
  deleteInspection as apiDeleteInspection,
  fetchInspections,
  fetchOverviewSummary,
} from "@/services/api";
import type {
  CloudStatusResponse,
  OverviewSummaryResponse,
  UnifiedInspectionSummary,
} from "@/types/api";

interface InspectionContextValue {
  overviewSummary: OverviewSummaryResponse | null;
  inspections: UnifiedInspectionSummary[];
  loadingHistory: boolean;
  historyError: string | null;
  refreshAll: () => Promise<void>;
  removeInspection: (id: string) => Promise<void>;
  healthState: UseHealthResult;
  cloudStatus: CloudStatusResponse | null;
  cloudStatusLoading: boolean;
  cloudStatusError: string | null;
  refreshCloudStatus: () => Promise<void>;
  historyRevision: number;
}

const InspectionContext = createContext<InspectionContextValue | null>(null);

export function InspectionProvider({ children }: { children: ReactNode }) {
  const healthState = useHealth();
  const [overviewSummary, setOverviewSummary] = useState<OverviewSummaryResponse | null>(null);
  const [inspections, setInspections] = useState<UnifiedInspectionSummary[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(true);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [historyRevision, setHistoryRevision] = useState(0);

  const [cloudStatus, setCloudStatus] = useState<CloudStatusResponse | null>(null);
  const [cloudStatusLoading, setCloudStatusLoading] = useState(false);
  const [cloudStatusError, setCloudStatusError] = useState<string | null>(null);

  const loadHistory = useCallback(async (signal?: AbortSignal) => {
    setLoadingHistory(true);
    setHistoryError(null);
    try {
      const [summary, list] = await Promise.all([
        fetchOverviewSummary(signal),
        fetchInspections({ page: 1, page_size: 100, sort: "newest", signal }),
      ]);
      setOverviewSummary(summary);
      setInspections(list.items);
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        return;
      }
      setHistoryError(
        err instanceof Error ? err.message : "Failed to load persistent inspection history.",
      );
    } finally {
      setLoadingHistory(false);
    }
  }, []);

  const refreshCloudStatus = useCallback(async (signal?: AbortSignal) => {
    setCloudStatusLoading(true);
    setCloudStatusError(null);
    try {
      const status = await checkCloudStatus(signal);
      setCloudStatus(status);
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        return;
      }
      setCloudStatus(null);
      setCloudStatusError(
        err instanceof Error ? err.message : "Unable to check cloud configuration status.",
      );
    } finally {
      setCloudStatusLoading(false);
    }
  }, []);

  const refreshAll = useCallback(async () => {
    await loadHistory();
    setHistoryRevision((n) => n + 1);
  }, [loadHistory]);

  const removeInspection = useCallback(
    async (id: string) => {
      await apiDeleteInspection(id);
      await loadHistory();
      setHistoryRevision((n) => n + 1);
    },
    [loadHistory],
  );

  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      void loadHistory(controller.signal);
      void refreshCloudStatus(controller.signal);
    }, 0);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [loadHistory, refreshCloudStatus]);

  const value = useMemo<InspectionContextValue>(
    () => ({
      overviewSummary,
      inspections,
      loadingHistory,
      historyError,
      refreshAll,
      removeInspection,
      healthState,
      cloudStatus,
      cloudStatusLoading,
      cloudStatusError,
      refreshCloudStatus: () => refreshCloudStatus(),
      historyRevision,
    }),
    [
      overviewSummary,
      inspections,
      loadingHistory,
      historyError,
      refreshAll,
      removeInspection,
      healthState,
      cloudStatus,
      cloudStatusLoading,
      cloudStatusError,
      refreshCloudStatus,
      historyRevision,
    ],
  );

  return <InspectionContext.Provider value={value}>{children}</InspectionContext.Provider>;
}

export function useInspection(): InspectionContextValue {
  const ctx = useContext(InspectionContext);
  if (!ctx) {
    throw new Error("useInspection must be used within an InspectionProvider.");
  }
  return ctx;
}
