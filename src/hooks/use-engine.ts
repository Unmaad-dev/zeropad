import { useEffect, useState, useCallback } from "react";
import { getSnapshot } from "@/lib/bridge";
import type { Snapshot } from "@/lib/types";
export function useEngine() {
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [revision, setRevision] = useState(0);
  const refresh = useCallback(() => setRevision((value) => value + 1), []);
  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout>;
    async function poll() {
      try {
        const next = await getSnapshot();
        if (!cancelled) {
          setSnapshot(next);
          setError(null);
        }
      } catch (cause) {
        if (!cancelled) setError(String(cause));
      }
      if (!cancelled) timer = setTimeout(poll, 50);
    }
    void poll();
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [revision]);
  return { snapshot, error, refresh };
}
