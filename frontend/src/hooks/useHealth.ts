import { useCallback, useEffect, useState } from "react";
import { checkHealth } from "@/services/api";
import type { HealthResponse } from "@/types/api";

export type ConnectionState = "checking" | "online" | "degraded" | "offline";

export interface UseHealthResult {
  health: HealthResponse | null;
  connectionState: ConnectionState;
  error: string | null;
  lastChecked: string | null;
  refresh: () => Promise<void>;
}

const POLL_INTERVAL_MS = 30_000;

export function useHealth(): UseHealthResult {
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [connectionState, setConnectionState] = useState<ConnectionState>("checking");
  const [error, setError] = useState<string | null>(null);
  const [lastChecked, setLastChecked] = useState<string | null>(null);

  const fetchStatus = useCallback(async (signal?: AbortSignal) => {
    try {
      const data = await checkHealth(signal);
      setHealth(data);
      setError(null);
      setConnectionState(data.status === "ok" && data.model_available ? "online" : "degraded");
      setLastChecked(new Date().toISOString());
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") return;
      setHealth(null);
      setConnectionState("offline");
      setError(err instanceof Error ? err.message : "Backend unreachable.");
      setLastChecked(new Date().toISOString());
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const initTimer = window.setTimeout(() => {
      void fetchStatus(controller.signal);
    }, 0);

    const timer = window.setInterval(() => {
      void fetchStatus();
    }, POLL_INTERVAL_MS);

    return () => {
      window.clearTimeout(initTimer);
      controller.abort();
      window.clearInterval(timer);
    };
  }, [fetchStatus]);

  const refresh = useCallback(async () => {
    setConnectionState("checking");
    await fetchStatus();
  }, [fetchStatus]);

  return { health, connectionState, error, lastChecked, refresh };
}
