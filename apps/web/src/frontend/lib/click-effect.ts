/** What a button does when it's pressed, chosen in Settings. Kept in this browser's local storage. */
export type ClickEffect = "ripples" | "flowers" | "none";

export const CLICK_EFFECT_KEY = "vash-click-effect";
const DEFAULT: ClickEffect = "ripples";

/** A stored value as a choice; anything unknown means the default. */
export function clickEffectFrom(value: string | null | undefined): ClickEffect {
  return value === "ripples" || value === "flowers" || value === "none" ? value : DEFAULT;
}

/** Browser only. Storage can be blocked (private windows, site settings), which reads as the default. */
export function getClickEffect(): ClickEffect {
  try {
    return clickEffectFrom(localStorage.getItem(CLICK_EFFECT_KEY));
  } catch {
    return DEFAULT;
  }
}

export function setClickEffect(effect: ClickEffect): void {
  try {
    if (effect === DEFAULT) localStorage.removeItem(CLICK_EFFECT_KEY);
    else localStorage.setItem(CLICK_EFFECT_KEY, effect);
  } catch {
    // Not saved; the choice still applies until the page is reloaded.
  }
}
