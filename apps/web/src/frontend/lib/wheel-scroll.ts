/**
 * Custom scroll for horizontal strips (pages, scenes, panel tabs): a plain mouse wheel only scrolls up and down, so
 * in a strip that can only scroll sideways the vertical turn is passed on as a sideways one.
 */
export interface StripMetrics {
  scrollLeft: number;
  scrollWidth: number;
  clientWidth: number;
}

/**
 * How far to scroll the strip sideways for a wheel turn, or 0 to leave the event alone: a trackpad's own sideways
 * swipe, a strip that doesn't overflow, or a turn the strip is already scrolled all the way for.
 */
export function wheelToSideways(strip: StripMetrics, deltaX: number, deltaY: number): number {
  if (Math.abs(deltaX) >= Math.abs(deltaY) || deltaY === 0) return 0;
  const max = strip.scrollWidth - strip.clientWidth;
  if (max <= 0) return 0;
  if (deltaY < 0 && strip.scrollLeft <= 0) return 0;
  if (deltaY > 0 && strip.scrollLeft >= max - 0.5) return 0;
  return deltaY;
}
