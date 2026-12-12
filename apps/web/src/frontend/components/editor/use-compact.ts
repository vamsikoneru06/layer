import { useSyncExternalStore } from "react";

/** Phones and small tablets: the editor swaps its side panels for a dock and sheets. */
const QUERY = "(max-width: 1023px)";

const subscribe = (cb: () => void) => {
  const m = window.matchMedia(QUERY);
  m.addEventListener("change", cb);
  return () => m.removeEventListener("change", cb);
};

export function useCompact(): boolean {
  return useSyncExternalStore(subscribe, () => window.matchMedia(QUERY).matches, () => false);
}
