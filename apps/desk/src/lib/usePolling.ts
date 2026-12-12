'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Polls `load` every `intervalMs` while the tab is visible; pauses when hidden and refreshes on
 * return. Results replace data in place, so inputs, selections and scroll positions survive.
 */
export function usePolling<T>(load: (signal: AbortSignal) => Promise<T>, intervalMs: number, key: string) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<unknown>(null);
  const loadRef = useRef(load);
  const inFlight = useRef<AbortController | null>(null);
  useEffect(() => {
    loadRef.current = load;
  });

  const refresh = useCallback(async () => {
    inFlight.current?.abort();
    const controller = new AbortController();
    inFlight.current = controller;
    try {
      const next = await loadRef.current(controller.signal);
      if (!controller.signal.aborted) {
        setData(next);
        setError(null);
      }
    } catch (err) {
      if (!controller.signal.aborted) setError(err);
    }
  }, []);

  useEffect(() => {
    let timer: ReturnType<typeof setInterval> | undefined;
    const start = () => {
      if (timer) return;
      void refresh();
      timer = setInterval(() => void refresh(), intervalMs);
    };
    const stop = () => {
      if (timer) clearInterval(timer);
      timer = undefined;
      inFlight.current?.abort();
    };
    const onVisibility = () => (document.visibilityState === 'visible' ? start() : stop());
    onVisibility();
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      stop();
    };
  }, [intervalMs, key, refresh]);

  return { data, error, refresh, setData };
}
