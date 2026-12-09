import { EXPORT_MAX_SIDE } from "@vash/engine";

/**
 * The export scale that makes a page fill the screen at the display's pixel density without wasting pixels:
 * the largest scale at which the page still fits, never past the export size limit.
 */
export function presentScale(page: { width: number; height: number }, screen: { width: number; height: number }, dpr: number): number {
  const fit = Math.min((screen.width * dpr) / page.width, (screen.height * dpr) / page.height);
  const limit = EXPORT_MAX_SIDE / Math.max(page.width, page.height);
  return Math.max(0.05, Math.min(fit, limit));
}

/** The slide a key moves to, or null when the key is not a slide key. Stays within the first and last slide. */
export function slideForKey(key: string, index: number, count: number): number | null {
  const last = Math.max(0, count - 1);
  switch (key) {
    case "ArrowRight":
    case "ArrowDown":
    case "PageDown":
    case " ":
    case "Enter":
      return Math.min(last, index + 1);
    case "ArrowLeft":
    case "ArrowUp":
    case "PageUp":
    case "Backspace":
      return Math.max(0, index - 1);
    case "Home":
      return 0;
    case "End":
      return last;
    default:
      return null;
  }
}
