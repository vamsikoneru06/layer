import type { Doc, NodeId } from "@vash/schema";
import type { Command } from "./commands";
import { drawCaptions } from "./captions";
import { EditorCore, type EditorPrefs, type EditorState } from "./editor-core";
import { exportImage, exportPng, exportSvg, type ImageFormat } from "./export";
import { createFilterRenderer, type FilterFn } from "./filters";
import { fontRequests } from "./fonts";
import type { DrawSettings } from "./draw";
import { createInteraction, type PointerInput, type Tool } from "./interaction";
import { renderOverlay } from "./overlay";
import type { EditMode } from "./policy";
import { apply, invert, type Mat } from "./math";
import { renderScene, type Ctx, type ImageState } from "./render";
import { hitTest } from "./hit-test";
import { frameAt } from "./photos";
import { anchorsInWorld, anchorsOf } from "./pen";
import { topLevelOf, worldMatrix } from "./scene";
import { handleKey, type KeyInput } from "./shortcuts";
import type { Measure } from "./text";
import { textEditBox, type TextEditBox } from "./text-edit";
import { customFontFamily } from "./font-assets";
import { renderFrame } from "./timeline";
import { fitViewport, pinchViewport, toWorld, zoomAt, type Viewport } from "./viewport";

export interface EditorOptions {
  /** Element the two canvases fill; its size drives the canvas size. */
  container: HTMLElement;
  scene: HTMLCanvasElement;
  overlay: HTMLCanvasElement;
  doc: Doc;
  mode?: EditMode;
  image?: (assetId: string) => ImageState;
  /** Resolves once the given photos have loaded (or failed), so export can wait for them. */
  imagesReady?: (assetIds: string[]) => Promise<void>;
  /** Display and editing options to start with (grid, snapping, nudge step, safe area). */
  prefs?: Partial<EditorPrefs>;
}

export interface Editor {
  core: EditorCore;
  getState(): EditorState;
  subscribe(listener: () => void): () => void;
  /** Fit the artboard to the view. */
  fit(): void;
  /** Set zoom about the view centre (1 = 100%). */
  zoomTo(zoom: number): void;
  /** The pointer tool: `select` (default) or `hand` (drag to pan). Not part of the document or the undo history. */
  tool(): Tool;
  setTool(tool: Tool): void;
  /** The draw tool's brush and eraser (see draw.ts). Not part of the document. */
  draw(): DrawSettings;
  setDraw(settings: DrawSettings): void;
  /** Redraw on the next frame (e.g. after fonts or images load). Changed options are read from `getState().prefs`. */
  invalidate(): void;
  /** Changes display and editing options (snapping, nudge step, grid, safe area); only the keys given change. */
  setPrefs(prefs: Partial<EditorPrefs>): void;
  /** The current document as a PNG at 1×/2×/3×. */
  exportPng(o: { scale: number; transparent: boolean; bleed?: number; cropMarks?: boolean }): Promise<Blob>;
  /** The current document as a PNG or JPEG. JPEG ignores `transparent` and always paints the background. */
  exportImage(o: { scale: number; transparent: boolean; format: ImageFormat; quality?: number; bleed?: number; cropMarks?: boolean }): Promise<Blob>;
  /** The current document as an SVG file (see exportSvg). */
  exportSvg(): Promise<Blob>;
  /** Text widths as the canvas measures them. */
  measure: Measure;
  /**
   * Paints a video design at time `t` (ms) with the editor's fonts, photos, clips and filters, for
   * playback and video export. `base` maps artboard units to device pixels.
   */
  renderFrame(ctx: Ctx, t: number, base: Mat, dpr: number): void;
  /**
   * Shows a video's captions on the canvas as they'd be at `t` (ms), or hides them (null, the default).
   * While editing, the canvas shows the scene, not a moment of the video; the captions panel turns this on.
   */
  showCaptionsAt(t: number | null): void;
  /** Placement of the on-canvas text box while a text layer is being edited. */
  textEditBox(): TextEditBox | null;
  /**
   * The frame a photo dropped at this point on screen would fill, outlined while dragging over it.
   * Pass null when the drag leaves or ends to clear the outline.
   */
  dropTarget(at: { clientX: number; clientY: number } | null): NodeId | null;
  destroy(): void;
}

function canvasMeasure(): Measure {
  const ctx = document.createElement("canvas").getContext("2d")!;
  return (text, font, size) => {
    const family = font.assetId ? customFontFamily(font.assetId) : font.family;
    ctx.font = `${font.style} ${font.weight} ${size}px "${family}", system-ui, sans-serif`;
    return ctx.measureText(text).width;
  };
}

/** The few element members the key guards read, so they run on plain objects in tests. */
export interface KeyTarget {
  isContentEditable?: boolean;
  tagName?: string;
  closest?: (selector: string) => unknown;
}

/** The members of a keydown event that make up a shortcut. */
export interface KeyEventLike {
  key: string;
  code: string;
  metaKey: boolean;
  ctrlKey: boolean;
  shiftKey: boolean;
  altKey: boolean;
}

/**
 * A key press as `handleKey` takes it. With Option held, macOS reports the character it types ("ç" for C),
 * so there a letter comes from the physical key (`code`) to let Option shortcuts match. Other platforms
 * keep `key`: on Windows and Linux Ctrl+Alt is AltGr, which types characters, and the physical key would
 * also be wrong on Dvorak or Colemak layouts.
 */
export function keyInputOf(e: KeyEventLike, mac: boolean): KeyInput {
  const letter = mac && e.altKey && !/^[a-z]$/i.test(e.key) ? /^Key([A-Z])$/.exec(e.code) : null;
  return { key: letter ? letter[1]!.toLowerCase() : e.key, mod: mac ? e.metaKey : e.ctrlKey, shift: e.shiftKey, alt: e.altKey };
}

/** The element a mouse press last focused; anything inside it still counts as mouse-focused. */
export interface PointerFocus {
  contains(other: unknown): boolean;
}

const CONTROL = "button, a[href], [role=button], summary";

/** Keys typed into a field, or pressed inside an open menu or dialog, belong to that field, menu or dialog. */
export const isTyping = (t: KeyTarget | null) => {
  if (!t || typeof t.closest !== "function") return false;
  return !!t.isContentEditable || t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.closest("dialog") !== null || t.closest("[role=menu]") !== null;
};

/**
 * Enter and Space on a button, link or summary that has keyboard focus activate it, so the canvas must
 * not take them (Enter to edit text, Space to pan). Only for keyboard focus: after a mouse click focus
 * stays on the clicked button, and the canvas shortcuts must keep working then. The editor tracks the
 * mouse press itself (`pointerFocused`) because `:focus-visible` already reads true inside the first
 * keydown after a click in Chromium.
 */
export function activatesFocusedControl(t: KeyTarget | null, key: string, pointerFocused: PointerFocus | null = null): boolean {
  if ((key !== "Enter" && key !== " ") || !t || typeof t.closest !== "function") return false;
  if (t.closest(CONTROL) === null) return false;
  return !(pointerFocused && pointerFocused.contains(t));
}

/** Tab hands focus to the keyboard, so the mouse press no longer explains where focus is. */
export const pointerFocusAfterKey = (p: PointerFocus | null, key: string): PointerFocus | null => (key === "Tab" ? null : p);

/** Focus moving outside the pressed element is not the mouse press's doing either. */
export const pointerFocusAfterFocusIn = (p: PointerFocus | null, target: unknown): PointerFocus | null => (p && p.contains(target) ? p : null);

/**
 * Binds the engine to two stacked canvases: the design below, selection chrome above (which also
 * receives pointer input). Redraws at most once per animation frame, and only when state changed.
 */
export function createEditor(o: EditorOptions): Editor {
  const core = new EditorCore(o.doc, { mode: o.mode ?? "design", prefs: o.prefs });
  const sceneCtx = o.scene.getContext("2d")!;
  const overlayCtx = o.overlay.getContext("2d")!;
  let dpr = window.devicePixelRatio || 1;
  const onEyedrop = (pt: { x: number; y: number }) => {
    const px = Math.max(0, Math.min(o.scene.width - 1, Math.round(pt.x * dpr)));
    const py = Math.max(0, Math.min(o.scene.height - 1, Math.round(pt.y * dpr)));
    const data = sceneCtx.getImageData(px, py, 1, 1).data;
    const hex = `#${[data[0] ?? 0, data[1] ?? 0, data[2] ?? 0].map((v) => v.toString(16).padStart(2, "0")).join("").toUpperCase()}`;
    const s = core.getState();
    const sel = s.selection;
    const cmds: Command[] = sel.flatMap((id): Command[] => {
      const n = s.doc.nodes[id];
      if (!n) return [];
      if (n.type === "shape") return [{ type: "update", id, patch: { fill: { type: "solid", color: hex } } }];
      if (n.type === "text") return [{ type: "update", id, patch: { color: hex } }];
      return [];
    });
    if (cmds.length > 0 && core.dispatch({ type: "batch", commands: cmds })) {
      core.setChrome({ pickedColor: hex, notice: `Applied ${hex}` });
    } else {
      core.setChrome({ pickedColor: hex, notice: `Picked ${hex}` });
    }
    if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(hex).catch(() => {});
    }
  };
  const ui = createInteraction(core, { onEyedrop });
  const image = o.image ?? (() => "loading" as const);
  let measure = canvasMeasure();
  let size = { width: 0, height: 0 };
  let frame = 0;
  let fitted = false;
  let captionTime: number | null = null;

  // The WebGL2 filter pipeline starts on first use, so designs without filtered photos never create a context.
  let filters: ReturnType<typeof createFilterRenderer> | null = null;
  let warned = false;
  const filter: FilterFn = (source, width, height, f) => {
    filters ??= createFilterRenderer({ onRestored: () => invalidate() });
    const out = filters.apply(source, width, height, f);
    if (!out && !filters.available && !warned) {
      warned = true;
      queueMicrotask(() => core.setChrome({ notice: "Photo filters aren't available in this browser, so photos show without them." }));
    }
    return out;
  };

  const draw = () => {
    frame = 0;
    const s = core.getState();
    renderScene(sceneCtx, s.doc, s.viewport, {
      measure,
      image,
      filter: s.compareOriginal ? undefined : filter,
      dpr,
      hidden: s.editing,
      wireframe: s.wireframe,
      transparencyGrid: s.transparencyGrid,
      soloLayerId: s.soloLayerId,
      layerFx: s.doc.video?.fx ? (id) => s.doc.video?.fx?.[id] ?? null : undefined,
      fxTimeMs: 600,
    });
    const captions = s.doc.video?.captions;
    if (captionTime !== null && captions) {
      const k = dpr * s.viewport.zoom;
      const { width, height } = s.doc.artboard;
      sceneCtx.save();
      sceneCtx.setTransform(k, 0, 0, k, dpr * s.viewport.panX, dpr * s.viewport.panY);
      sceneCtx.beginPath();
      sceneCtx.rect(0, 0, width, height);
      sceneCtx.clip();
      drawCaptions(sceneCtx, captions, captionTime, width, height);
      sceneCtx.restore();
    }
    // While typing, the text box is the chrome: outline only, no handles.
    const grid = s.prefs.showGrid ? s.prefs.gridSize : null;
    // Point editing shows the anchors of the selected path; the pen shows the path it is drawing.
    const editingPoints = s.pointEditing && s.selection.length === 1 && s.selection[0] === s.pointEditing ? s.pointEditing : null;
    const points = editingPoints && anchorsOf(s.doc, editingPoints);
    const anchors = s.penPath ?? (points ? anchorsInWorld(points, worldMatrix(s.doc, editingPoints!)) : null);
    renderOverlay(overlayCtx, s.doc, s.viewport, dpr, { ...s, dragging: s.dragging || s.editing !== null, grid, safeArea: s.prefs.showSafeArea, anchors });
    o.overlay.style.cursor = ui.cursor();
  };
  const invalidate = () => {
    if (!frame) frame = requestAnimationFrame(draw);
  };

  const fit = () => core.setChrome({ viewport: fitViewport(size, core.doc.artboard) });

  // Ask for every font the document uses once; when one arrives, text is measured again.
  const requested = new Set<string>();
  const loadFonts = () => {
    for (const font of fontRequests(core.doc)) {
      if (requested.has(font) || !document.fonts) continue;
      requested.add(font);
      document.fonts.load(font).then(onFonts, () => {});
    }
  };

  const resize = () => {
    const r = o.container.getBoundingClientRect();
    // A hidden or collapsing container reads 0 × 0. Remembering that would turn the next real size into one
    // huge jump and push the design off-centre, so the last real size is kept.
    if (r.width <= 0 || r.height <= 0) return;
    dpr = window.devicePixelRatio || 1;
    // Once fitted, a panel opening or closing keeps the same point of the design in the middle.
    if (fitted && (r.width !== size.width || r.height !== size.height)) {
      const v = core.getState().viewport;
      core.setChrome({ viewport: { ...v, panX: v.panX + (r.width - size.width) / 2, panY: v.panY + (r.height - size.height) / 2 } });
    }
    size = { width: r.width, height: r.height };
    for (const c of [o.scene, o.overlay]) {
      c.width = Math.max(1, Math.round(r.width * dpr));
      c.height = Math.max(1, Math.round(r.height * dpr));
      c.style.width = `${r.width}px`;
      c.style.height = `${r.height}px`;
    }
    if (!fitted) {
      fitted = true;
      fit();
    }
    invalidate();
  };
  const observer = new ResizeObserver(resize);
  observer.observe(o.container);
  resize();

  const input = (e: PointerEvent | MouseEvent): PointerInput => {
    const r = o.overlay.getBoundingClientRect();
    const touch = "pointerType" in e && e.pointerType === "touch";
    return { x: e.clientX - r.left, y: e.clientY - r.top, button: e.button, shift: e.shiftKey, alt: e.altKey, touch };
  };
  // Fingers on the canvas. One finger works like a mouse. A second one turns the gesture into a pinch that
  // zooms and pans the view, and nothing else happens until every finger is lifted.
  const fingers = new Map<number, { x: number; y: number }>();
  let pinch: { start: Viewport; a: { x: number; y: number }; b: { x: number; y: number } } | null = null;
  // The selection before the first finger landed: that finger may have changed it, which a pinch undoes.
  let selectionBefore: readonly NodeId[] = [];
  let pinched = false;
  // Touch screens don't reliably send dblclick, so a second tap in the same place counts as a double-click.
  let lastTap: { x: number; y: number; at: number } | null = null;
  let tapStart: { x: number; y: number } | null = null;
  let lastWasTouch = false;
  const pinchPoints = () => {
    const [a, b] = [...fingers.values()];
    return a && b ? { a, b } : null;
  };
  const onDown = (e: PointerEvent) => {
    // A press anywhere on the canvas ends typing before it does anything else.
    core.endTextEdit(true);
    o.overlay.setPointerCapture(e.pointerId);
    const at = input(e);
    lastWasTouch = !!at.touch;
    if (at.touch) {
      fingers.set(e.pointerId, { x: at.x, y: at.y });
      if (fingers.size === 1) selectionBefore = core.getState().selection;
      if (fingers.size === 2) {
        // The first finger may have started a move or a selection box, or changed the selection: undo it, then pinch.
        ui.cancel();
        core.select(selectionBefore);
        const p = pinchPoints()!;
        pinch = { start: core.getState().viewport, ...p };
        pinched = true;
        lastTap = null;
        invalidate();
        return;
      }
      if (fingers.size > 2 || pinched) return;
      tapStart = { x: at.x, y: at.y };
    }
    ui.pointerDown(at);
    invalidate();
  };
  const onMove = (e: PointerEvent) => {
    const at = input(e);
    if (at.touch && fingers.has(e.pointerId)) {
      fingers.set(e.pointerId, { x: at.x, y: at.y });
      if (pinch) {
        const p = pinchPoints();
        if (p) core.setChrome({ viewport: pinchViewport(pinch.start, pinch.a, pinch.b, p.a, p.b) });
        return;
      }
      if (pinched) return;
    }
    ui.pointerMove(at);
    invalidate();
  };
  const onUp = (e: PointerEvent) => {
    const at = input(e);
    if (at.touch) {
      fingers.delete(e.pointerId);
      if (pinched) {
        pinch = null;
        if (fingers.size === 0) pinched = false;
        return;
      }
    }
    ui.pointerUp(at);
    invalidate();
    if (at.touch && tapStart && Math.hypot(at.x - tapStart.x, at.y - tapStart.y) < 10) {
      const now = performance.now();
      if (lastTap && now - lastTap.at < 350 && Math.hypot(at.x - lastTap.x, at.y - lastTap.y) < 24) {
        lastTap = null;
        openAt(at);
      } else lastTap = { x: at.x, y: at.y, at: now };
    }
    tapStart = null;
  };
  const onCancel = (e: PointerEvent) => {
    fingers.delete(e.pointerId);
    if (fingers.size === 0) {
      pinch = null;
      pinched = false;
    }
    ui.cancel();
  };
  // Double-clicking text (even inside a group) starts typing into it.
  const openAt = (at: PointerInput) => {
    if (ui.tool() === "hand") return; // With the hand, clicks do not reach layers.
    const s = core.getState();
    const p = toWorld(s.viewport, at);
    // An unfilled line or drawn shape is only hit on its stroke, so a double-click inside its box also opens it.
    const hit = hitTest(core.doc, p) ?? [...s.doc.root].reverse().find((id) => insidePath(id, p)) ?? null;
    const type = hit ? core.doc.nodes[hit]?.type : undefined;
    if (type === "text") core.startTextEdit(hit!);
    // Double-clicking a line or drawn shape shows its points, to drag them and their curve handles.
    else if (type === "shape" && anchorsOf(core.doc, hit!)) {
      const top = topLevelOf(core.doc, hit!);
      if (top === hit) {
        core.select([hit!]);
        core.setChrome({ pointEditing: hit! });
      }
    }
    // Double-clicking a photo lets you move and zoom it inside its frame.
    else if (type === "frame") core.startCrop(hit!);
  };
  const insidePath = (id: NodeId, p: { x: number; y: number }): boolean => {
    const node = core.doc.nodes[id];
    const toLocal = anchorsOf(core.doc, id) && invert(worldMatrix(core.doc, id));
    if (!node || !node.visible || !toLocal) return false;
    const q = apply(toLocal, p);
    return Math.abs(q.x) <= node.width / 2 && Math.abs(q.y) <= node.height / 2;
  };
  const onDoubleClick = (e: MouseEvent) => {
    // Taps are handled in onUp; some browsers also send a dblclick for a double tap.
    if (lastWasTouch) return;
    openAt(input(e));
  };
  const onWheel = (e: WheelEvent) => {
    e.preventDefault();
    const r = o.overlay.getBoundingClientRect();
    ui.wheel({ x: e.clientX - r.left, y: e.clientY - r.top, deltaX: e.deltaX, deltaY: e.deltaY, zoom: e.ctrlKey || e.metaKey });
  };
  // A press on a button focuses it without keyboard focus; remember it so Space and Enter still reach the canvas.
  let pointerFocused: PointerFocus | null = null;
  const onPointerDownCapture = (e: PointerEvent) => {
    const t = e.target as (KeyTarget & Partial<PointerFocus>) | null;
    pointerFocused = t && typeof t.contains === "function" ? (((t.closest?.(CONTROL) as PointerFocus | null | undefined) ?? t) as PointerFocus) : null;
  };
  const onFocusIn = (e: FocusEvent) => {
    pointerFocused = pointerFocusAfterFocusIn(pointerFocused, e.target);
  };
  const onKeyDown = (e: KeyboardEvent) => {
    pointerFocused = pointerFocusAfterKey(pointerFocused, e.key);
    const target = e.target as KeyTarget | null;
    if (isTyping(target) || activatesFocusedControl(target, e.key, pointerFocused)) return;
    if (e.key === " ") {
      ui.setSpace(true);
      invalidate();
      e.preventDefault();
      return;
    }
    if (e.key === "Alt") {
      ui.setAlt(true);
      invalidate();
    }
    if (core.getState().cropping && (e.key === "Enter" || e.key === "Escape")) {
      core.endCrop();
      e.preventDefault();
      return;
    }
    if ((e.key === "Enter" || e.key === "Escape") && ui.tool() === "pen" && ui.finishPen()) {
      e.preventDefault();
      return;
    }
    if (e.key === "Escape" && core.getState().pointEditing) {
      core.setChrome({ pointEditing: null, penPath: null });
      e.preventDefault();
      return;
    }
    if (e.key === "Escape" && (ui.tool() === "draw" || ui.tool() === "pen" || ui.tool() === "eyedropper")) {
      ui.setTool("select");
      e.preventDefault();
      return;
    }
    if (e.getModifierState?.("AltGraph")) return; // AltGr types a character, it is not a shortcut
    if (handleKey(core, keyInputOf(e, navigator.platform.startsWith("Mac")), ui.setTool)) e.preventDefault();
  };
  const onKeyUp = (e: KeyboardEvent) => {
    if (e.key === " ") {
      ui.setSpace(false);
      invalidate();
    } else if (e.key === "Alt") {
      ui.setAlt(false);
      invalidate();
    }
  };
  // Text laid out with a fallback font must be measured again once the real font arrives.
  const onFonts = () => {
    measure = canvasMeasure();
    invalidate();
  };

  o.overlay.addEventListener("pointerdown", onDown);
  o.overlay.addEventListener("pointermove", onMove);
  o.overlay.addEventListener("pointerup", onUp);
  o.overlay.addEventListener("pointercancel", onCancel);
  o.overlay.addEventListener("dblclick", onDoubleClick);
  o.overlay.addEventListener("wheel", onWheel, { passive: false });
  window.addEventListener("pointerdown", onPointerDownCapture, true);
  window.addEventListener("focusin", onFocusIn);
  window.addEventListener("keydown", onKeyDown);
  window.addEventListener("keyup", onKeyUp);
  document.fonts?.addEventListener("loadingdone", onFonts);
  const unsubscribe = core.subscribe(() => {
    loadFonts();
    invalidate();
  });
  loadFonts();

  return {
    core,
    getState: core.getState,
    subscribe: core.subscribe,
    setPrefs: (prefs) => core.setPrefs(prefs),
    fit,
    zoomTo: (zoom) => core.setChrome({ viewport: zoomAt(core.getState().viewport, { x: size.width / 2, y: size.height / 2 }, zoom) }),
    tool: () => ui.tool(),
    setTool: (tool) => ui.setTool(tool),
    draw: () => ui.draw(),
    setDraw: (settings) => ui.setDraw(settings),
    invalidate,
    exportPng: (e) => exportPng(core.doc, { ...e, measure, image, imagesReady: o.imagesReady, filter }),
    renderFrame: (ctx, t, base, frameDpr) => renderFrame(ctx, core.doc, t, base, { measure, image, filter, dpr: frameDpr }),
    showCaptionsAt: (t) => {
      if (t === captionTime) return;
      captionTime = t;
      invalidate();
    },
    exportImage: (e) => exportImage(core.doc, { ...e, measure, image, imagesReady: o.imagesReady, filter }),
    exportSvg: () => exportSvg(core.doc, { measure, image, imagesReady: o.imagesReady, filter }),
    measure: (text, font, size) => measure(text, font, size),
    dropTarget: (at) => {
      let id: NodeId | null = null;
      if (at) {
        const r = o.overlay.getBoundingClientRect();
        id = frameAt(core.doc, toWorld(core.getState().viewport, { x: at.clientX - r.left, y: at.clientY - r.top }));
      }
      if (core.getState().hover !== id) core.setChrome({ hover: id });
      return id;
    },
    textEditBox: () => {
      const s = core.getState();
      return s.editing ? textEditBox(s.doc, s.editing, s.viewport, measure) : null;
    },
    destroy() {
      unsubscribe();
      observer.disconnect();
      filters?.destroy();
      if (frame) cancelAnimationFrame(frame);
      o.overlay.removeEventListener("pointerdown", onDown);
      o.overlay.removeEventListener("pointermove", onMove);
      o.overlay.removeEventListener("pointerup", onUp);
      o.overlay.removeEventListener("pointercancel", onCancel);
      o.overlay.removeEventListener("dblclick", onDoubleClick);
      o.overlay.removeEventListener("wheel", onWheel);
      window.removeEventListener("pointerdown", onPointerDownCapture, true);
      window.removeEventListener("focusin", onFocusIn);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      document.fonts?.removeEventListener("loadingdone", onFonts);
    },
  };
}
