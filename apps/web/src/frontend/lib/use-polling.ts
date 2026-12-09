"use client";

import { useEffect, useRef } from "react";

/**
 * Calls `load` straight away and then every `ms` while the tab is visible. It stops when the tab is hidden and resumes,
 * with an immediate load, when the tab is shown again. Used for comments: the server is polled, nothing is pushed.
 */
export function usePolling(load: () => void, ms = 15_000) {
  const latest = useRef(load);
  useEffect(() => {
    latest.current = load;
  });

  useEffect(() => {
    let timer: ReturnType<typeof setInterval> | undefined;
    const start = () => {
      if (timer !== undefined) return;
      latest.current();
      timer = setInterval(() => latest.current(), ms);
    };
    const stop = () => {
      if (timer !== undefined) clearInterval(timer);
      timer = undefined;
    };
    const onVisibility = () => (document.visibilityState === "visible" ? start() : stop());
    onVisibility();
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      stop();
    };
  }, [ms]);
}
