import { getClickEffect } from "../click-effect";
import { bloom } from "./bloom";
import { createRefraction, refractionSupported } from "./refraction";
import { drawGlass, glassAvailable, onGlassLost, type GlassVariant } from "./renderer";

/** Room around the button for its shadow, in CSS pixels. Matches `.glass-gl` in globals.css. */
const PAD = 12;
const RIPPLE_SECONDS = 0.9;

interface Surface {
  draw(now: number): void;
  /** Advances hover, press and ripple to `now`; true while there is still something to animate. */
  step(now: number): boolean;
}

const all = new Set<Surface>();
const animating = new Set<Surface>();
let raf = 0;
let watching = false;

function loop(now: number) {
  raf = 0;
  for (const s of animating) {
    if (!s.step(now)) animating.delete(s);
    s.draw(now);
  }
  if (animating.size) raf = requestAnimationFrame(loop);
}

function animate(s: Surface) {
  animating.add(s);
  if (!raf) raf = requestAnimationFrame(loop);
}

export function isDark(): boolean {
  const theme = document.documentElement.dataset.theme;
  if (theme === "dark" || theme === "light") return theme === "dark";
  return window.matchMedia("(prefers-color-scheme: dark)").matches;
}

/** Redraws every button when the theme changes, from Settings or from the device. */
function watchTheme() {
  if (watching) return;
  watching = true;
  const redraw = () => {
    const now = performance.now();
    for (const s of all) s.draw(now);
  };
  new MutationObserver(redraw).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", redraw);
}

/**
 * Draws a button's glass with WebGL into `canvas` and keeps it current: size, theme, hover, press, and a
 * ripple where it's pressed. Where the browser can, the button also bends the page behind it (refraction.ts). A click also plays the click effect chosen in Settings. Without WebGL it does
 * nothing, and the button keeps its CSS glass. Returns the cleanup.
 */
export function attachGlass(canvas: HTMLCanvasElement, host: HTMLElement, variant: GlassVariant): () => void {
  const ctx = canvas.getContext("2d");
  if (!ctx || !glassAvailable()) return () => {};
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)");
  const radius = parseFloat(getComputedStyle(host).borderTopLeftRadius) || 12;

  let width = 0;
  let height = 0;
  let dpr = 1;
  let hover = 0;
  let hoverTo = 0;
  let press = 0;
  let pressTo = 0;
  let last = performance.now();
  const pointer = { x: 0, y: 0 };
  let ripple: { x: number; y: number; start: number } | null = null;
  const refraction = refractionSupported() ? createRefraction(host) : null;

  const fallBack = () => {
    host.classList.remove("glass-webgl");
    refraction?.remove();
    all.delete(surface);
    animating.delete(surface);
  };

  const surface: Surface = {
    draw(now) {
      const age = ripple ? (now - ripple.start) / 1000 : 0;
      const drawn = drawGlass(ctx, {
        width,
        height,
        pad: PAD,
        dpr,
        radius,
        dark: isDark(),
        variant,
        pointer,
        hover,
        press,
        ripple: ripple && age < RIPPLE_SECONDS ? { x: ripple.x, y: ripple.y, age } : null,
      });
      if (!drawn) fallBack();
    },
    step(now) {
      const dt = Math.min(now - last, 64);
      last = now;
      // Eased toward their targets; reduced motion snaps straight there.
      hover = calm.matches ? hoverTo : hoverTo + (hover - hoverTo) * Math.exp(-dt / 70);
      press = calm.matches ? pressTo : pressTo + (press - pressTo) * Math.exp(-dt / 35);
      if (Math.abs(hover - hoverTo) < 0.005) hover = hoverTo;
      if (Math.abs(press - pressTo) < 0.005) press = pressTo;
      if (ripple && (now - ripple.start) / 1000 >= RIPPLE_SECONDS) ripple = null;
      return hover !== hoverTo || press !== pressTo || ripple !== null;
    },
  };

  function measure() {
    width = host.offsetWidth;
    height = host.offsetHeight;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.style.width = `${width + PAD * 2}px`;
    canvas.style.height = `${height + PAD * 2}px`;
    canvas.width = Math.round((width + PAD * 2) * dpr);
    canvas.height = Math.round((height + PAD * 2) * dpr);
    refraction?.apply(width, height, radius);
    surface.draw(performance.now());
  }

  const disabled = () => host.matches(':disabled, [aria-disabled="true"]');
  /** The pointer in button coordinates; the rectangle is scaled while pressed, the layout size isn't. */
  function locate(e: PointerEvent) {
    const r = host.getBoundingClientRect();
    pointer.x = ((e.clientX - r.left) * width) / (r.width || 1);
    pointer.y = ((e.clientY - r.top) * height) / (r.height || 1);
  }
  const kick = () => {
    last = performance.now();
    animate(surface);
  };

  const onEnter = (e: PointerEvent) => {
    if (e.pointerType !== "mouse" || disabled()) return;
    locate(e);
    hoverTo = 1;
    kick();
  };
  const onMove = (e: PointerEvent) => {
    if (e.pointerType !== "mouse" || hoverTo === 0) return;
    locate(e);
    animate(surface);
  };
  const onLeave = () => {
    hoverTo = 0;
    pressTo = 0;
    kick();
  };
  const onDown = (e: PointerEvent) => {
    if (disabled()) return;
    locate(e);
    pressTo = 1;
    if (!calm.matches) ripple = { x: pointer.x, y: pointer.y, start: performance.now() };
    kick();
  };
  const onUp = () => {
    pressTo = 0;
    kick();
  };
  const onClick = (e: MouseEvent) => {
    if (disabled()) return;
    const r = host.getBoundingClientRect();
    // detail is 0 for a click made with the keyboard: bloom from the middle of the button.
    const at = e.detail > 0 ? { x: e.clientX, y: e.clientY } : { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    bloom(getClickEffect(), at.x, at.y, r, radius);
  };

  host.classList.add("glass-webgl");
  all.add(surface);
  watchTheme();
  const resize = new ResizeObserver(measure);
  resize.observe(host);
  measure();
  const stopLost = onGlassLost(fallBack);
  host.addEventListener("pointerenter", onEnter);
  host.addEventListener("pointermove", onMove);
  host.addEventListener("pointerleave", onLeave);
  host.addEventListener("pointerdown", onDown);
  host.addEventListener("pointerup", onUp);
  host.addEventListener("pointercancel", onUp);
  host.addEventListener("click", onClick);

  return () => {
    resize.disconnect();
    stopLost();
    host.removeEventListener("pointerenter", onEnter);
    host.removeEventListener("pointermove", onMove);
    host.removeEventListener("pointerleave", onLeave);
    host.removeEventListener("pointerdown", onDown);
    host.removeEventListener("pointerup", onUp);
    host.removeEventListener("pointercancel", onUp);
    host.removeEventListener("click", onClick);
    fallBack();
  };
}
