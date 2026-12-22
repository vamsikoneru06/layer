import type { Fill } from "@vash/schema";

/** Every colour a fill paints with: a solid's colour, a gradient's stops, a pattern's two colours. A photo has none. */
export function fillColors(fill: Fill): string[] {
  switch (fill.type) {
    case "solid":
      return [fill.color];
    case "image":
      return [];
    case "pattern":
      return [fill.color, fill.background];
    default:
      return fill.stops.map((s) => s.color);
  }
}

/** The fill with each of its colours passed through `f`. A photo fill comes back unchanged. */
export function mapFillColors(fill: Fill, f: (color: string) => string): Fill {
  switch (fill.type) {
    case "solid":
      return { ...fill, color: f(fill.color) };
    case "image":
      return fill;
    case "pattern":
      return { ...fill, color: f(fill.color), background: f(fill.background) };
    default:
      return { ...fill, stops: fill.stops.map((s) => ({ ...s, color: f(s.color) })) };
  }
}
