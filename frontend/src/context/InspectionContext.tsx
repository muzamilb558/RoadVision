import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useHealth, type UseHealthResult } from "@/hooks/useHealth";
import type { InspectionRecord } from "@/types/api";

interface InspectionContextValue {
  records: InspectionRecord[];
  activeRecord: InspectionRecord | null;
  selectedRecordId: string | null;
  addInspection: (record: InspectionRecord) => void;
  selectRecord: (id: string) => void;
  clearSession: () => void;
  healthState: UseHealthResult;
}

const InspectionContext = createContext<InspectionContextValue | null>(null);

export function InspectionProvider({ children }: { children: ReactNode }) {
  const [records, setRecords] = useState<InspectionRecord[]>([]);
  const [selectedRecordId, setSelectedRecordId] = useState<string | null>(null);
  const objectUrlsRef = useRef<Set<string>>(new Set());
  const healthState = useHealth();

  const addInspection = useCallback((record: InspectionRecord) => {
    if (record.originalPreviewUrl.startsWith("blob:")) {
      objectUrlsRef.current.add(record.originalPreviewUrl);
    }
    setRecords((prev) => [record, ...prev]);
    setSelectedRecordId(record.id);
  }, []);

  const selectRecord = useCallback((id: string) => {
    setSelectedRecordId(id);
  }, []);

  const clearSession = useCallback(() => {
    objectUrlsRef.current.forEach((url) => URL.revokeObjectURL(url));
    objectUrlsRef.current.clear();
    setRecords([]);
    setSelectedRecordId(null);
  }, []);

  useEffect(() => {
    const urls = objectUrlsRef.current;
    return () => {
      urls.forEach((url) => URL.revokeObjectURL(url));
      urls.clear();
    };
  }, []);

  const activeRecord = useMemo(() => {
    if (records.length === 0) return null;
    if (!selectedRecordId) return records[0];
    return records.find((item) => item.id === selectedRecordId) ?? records[0];
  }, [records, selectedRecordId]);

  const value = useMemo<InspectionContextValue>(
    () => ({
      records,
      activeRecord,
      selectedRecordId,
      addInspection,
      selectRecord,
      clearSession,
      healthState,
    }),
    [records, activeRecord, selectedRecordId, addInspection, selectRecord, clearSession, healthState],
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
