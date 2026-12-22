import { LIMITS, type Doc, type NodeId } from "@vash/schema";
import type { Command } from "./commands";
import { History } from "./history";
import type { Box, Point } from "./math";
import type { AnchorPath } from "./pen";
import { checkPolicy, LOCKED, type EditMode } from "./policy";
import { isPlaced } from "./scene";
import { DEFAULT_SNAP, type Guide, type MeasureLine, type SnapOptions, type SpacingIndicator } from "./snapping";
import { limitText } from "./text";
import type { Viewport } from "./viewport";

/** Guide overlays drawn lightly over the canvas (view-only, not part of the document). */
export type GuideOverlayMode = "none" | "thirds" | "golden" | "diagonal" | "crosshair" | "spiral" | "polar" | "isometric" | "print-trim";

/** Ruler measurement unit (rendered via 96 DPI conversion). */
export type RulerUnit = "px" | "in" | "cm" | "mm";

/** Simulated colorblind vision modes for live accessibility checks. */
export type ColorVisionMode = "none" | "protanopia" | "deuteranopia" | "tritanopia" | "achromatopsia";

/** Live distance/angle HUD shown while measuring or dragging with Alt. */
export interface MeasureHud {
  dx: number;
  dy: number;
  dist: number;
  angle: number;
  at: Point;
}

/** Everything the UI reads. A new object is published on every change (for useSyncExternalStore). */
export interface EditorState {
  doc: Doc;
  mode: EditMode;
  selection: readonly NodeId[];
  hover: NodeId | null;
  viewport: Viewport;
  guides: readonly Guide[];
  /** Equal-spacing markers shown while a move snaps to an equal gap. Empty outside a move. */
  spacing: SpacingIndicator[];
  /** Distance lines shown while holding Alt over another layer or the artboard. */
  measureLines: readonly MeasureLine[];
  marquee: Box | null;
  dragging: boolean;
  /** Any selected layer is content-only (and we're not in Author Mode): no move/resize. */
  layoutLocked: boolean;
  canUndo: boolean;
  canRedo: boolean;
  /** Short message for the UI, e.g. why a change was refused. */
  notice: string | null;
  /** The text layer being typed into on the canvas, if any. */
  editing: NodeId | null;
  /** The frame whose photo is being moved and zoomed (after a double-click), if any. */
  cropping: NodeId | null;
  /** The eraser's outline under the pointer (artboard units) while the draw tool erases; null otherwise. */
  brush: { at: Point; radius: number } | null;
  /** The path the pen tool is drawing, in artboard units, or null. */
  penPath: AnchorPath | null;
  /** The path shape whose points are being edited (after a double-click), or null. */
  pointEditing: NodeId | null;
  /** View-only wireframe outline mode (renders hairlines without fills or images). */
  wireframe: boolean;
  /** Most recently sampled `#RRGGBB` hex from the eyedropper tool, if any. */
  pickedColor: string | null;
  /** View-only before/after filter compare toggle: temporarily shows photos unfiltered. */
  compareOriginal: boolean;
  /** Freehand/polygon lasso points while selecting in Lasso tool, or null. */
  lassoPoints: Point[] | null;
  /** Live cut segment while dragging in Knife tool, or null. */
  knifeSegment: [Point, Point] | null;
  /** Alt measurement distance & angle HUD badge, or null. */
  measureHud: MeasureHud | null;
  /** View-only 1px pixel grid overlay at >= 4x zoom. */
  pixelGrid: boolean;
  /** View-only composition overlay (thirds, golden ratio, diagonals, center crosshair). */
  guideOverlay: GuideOverlayMode;
  /** View-only transparency checkerboard drawn under the artboard. */
  transparencyGrid: boolean;
  /** View-only isolated solo layer id (dims siblings to 12% opacity). */
  soloLayerId: NodeId | null;
  /** View-only canvas colour vision simulation mode. */
  colorVision: ColorVisionMode;
  /** View-only split-view before/wireframe compare divider (null = off). */
  splitCompare: number | null;
  /** Ruler unit display mode. */
  rulerUnit: RulerUnit;
  prefs: EditorPrefs;
}

type Chrome = Pick<
  EditorState,
  | "hover"
  | "guides"
  | "spacing"
  | "measureLines"
  | "marquee"
  | "dragging"
  | "viewport"
  | "notice"
  | "editing"
  | "cropping"
  | "brush"
  | "penPath"
  | "pointEditing"
  | "wireframe"
  | "pickedColor"
  | "compareOriginal"
  | "lassoPoints"
  | "knifeSegment"
  | "measureHud"
  | "pixelGrid"
  | "guideOverlay"
  | "transparencyGrid"
  | "soloLayerId"
  | "colorVision"
  | "splitCompare"
  | "rulerUnit"
>;

/** Editor display and editing options the app sets (from its preferences). Not part of the document. */
export interface EditorPrefs {
  /** Snap moves and resizes to other layers and the artboard edges and centre. */
  snapping: boolean;
  /** Arrow-key nudge in artboard units; Shift multiplies it by 10. */
  nudgeStep: number;
  /** Light grid over the artboard. */
  showGrid: boolean;
  /** Grid spacing in artboard units. */
  gridSize: number;
  /** A 5% inset guide on the artboard, for video and social crops. */
  showSafeArea: boolean;
}

export const DEFAULT_EDITOR_PREFS: EditorPrefs = { snapping: true, nudgeStep: 1, showGrid: false, gridSize: 40, showSafeArea: false };

/** The editor's state and its only write path: every document change passes the lock policy and the history. */
export class EditorCore {
  readonly history: History;
  readonly mode: EditMode;
  #selection: readonly NodeId[] = [];
  #chrome: Chrome = { hover: null, guides: [], spacing: [], measureLines: [], marquee: null, dragging: false, viewport: { zoom: 1, panX: 0, panY: 0 }, notice: null, editing: null, cropping: null, brush: null, penPath: null, pointEditing: null, wireframe: false, pickedColor: null, compareOriginal: false, lassoPoints: null, knifeSegment: null, measureHud: null, pixelGrid: false, guideOverlay: "none", transparencyGrid: false, soloLayerId: null, colorVision: "none", splitCompare: null, rulerUnit: "px" };
  #prefs: EditorPrefs;
  #state: EditorState;
  #listeners = new Set<() => void>();
  #txRefused = false;
  /** View setting, not document state: not in the undo history, read when a drag starts. */
  #snapOptions: SnapOptions = DEFAULT_SNAP;

  constructor(doc: Doc, o: { mode?: EditMode; prefs?: Partial<EditorPrefs> } = {}) {
    this.mode = o.mode ?? "design";
    this.#prefs = { ...DEFAULT_EDITOR_PREFS, ...o.prefs };
    this.history = new History(doc);
    this.#state = this.#snapshot();
    this.history.subscribe(() => this.#publish());
  }

  /** Changes display and editing options. Only the keys given are changed; listeners are told once. */
  setPrefs(patch: Partial<EditorPrefs>): void {
    const next = { ...this.#prefs, ...patch };
    if (Object.keys(next).every((k) => next[k as keyof EditorPrefs] === this.#prefs[k as keyof EditorPrefs])) return;
    this.#prefs = next;
    this.#publish();
  }

  /**
   * Moves the selection one nudge step (`nudgeStep`, ×10 when `big`) in direction `dir`, as one undo step.
   * Returns false when nothing is selected.
   */
  nudgeSelection(dir: readonly [number, number], big: boolean): boolean {
    const step = this.#prefs.nudgeStep * (big ? 10 : 1);
    const commands = this.#selection.flatMap((id): Command[] => {
      const t = this.doc.nodes[id]?.transform;
      return t ? [{ type: "update", id, patch: { transform: { ...t, x: t.x + dir[0] * step, y: t.y + dir[1] * step } } }] : [];
    });
    if (commands.length === 0) return false;
    return this.dispatch({ type: "batch", commands });
  }

  getState = (): EditorState => this.#state;

  subscribe = (listener: () => void): (() => void) => {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  };

  get doc(): Doc {
    return this.history.doc;
  }

  get snapOptions(): SnapOptions {
    return this.#snapOptions;
  }

  /** Takes effect the next time a drag starts; does not publish a state change. */
  setSnapOptions(next: SnapOptions): void {
    this.#snapOptions = next;
  }

  /** Applies one command as one undo step. Returns false (and sets a notice) when a lock refuses it. */
  dispatch(cmd: Command): boolean {
    const verdict = checkPolicy(this.doc, cmd, this.mode);
    if (!verdict.ok) {
      this.setChrome({ notice: verdict.reason });
      return false;
    }
    this.history.execute(cmd);
    return true;
  }

  /** Starts a drag-style edit; previews replace each other and commit as one step. */
  beginTransaction(): void {
    this.#txRefused = false;
    this.history.begin();
  }

  preview(cmd: Command): boolean {
    if (this.#txRefused) return false;
    const base = this.history.baseDoc ?? this.doc;
    const verdict = checkPolicy(base, cmd, this.mode);
    if (!verdict.ok) {
      this.#txRefused = true;
      this.history.cancel();
      this.setChrome({ notice: verdict.reason });
      return false;
    }
    this.history.update(cmd);
    return true;
  }

  commitTransaction(): void {
    this.history.commit();
  }

  cancelTransaction(): void {
    this.history.cancel();
  }

  /**
   * Starts typing into a text layer. The whole edit is one transaction, so it becomes one undo step.
   * Content-only layers can be edited; locked ones can't (outside Author Mode).
   */
  startTextEdit(id: NodeId): boolean {
    const node = this.doc.nodes[id];
    if (node?.type !== "text" || this.#chrome.editing) return false;
    if (this.mode === "design" && node.lock === "locked") {
      this.setChrome({ notice: LOCKED });
      return false;
    }
    this.select([id]);
    this.beginTransaction();
    this.setChrome({ editing: id, hover: null, notice: null });
    return true;
  }

  /** Replaces the edited layer's text, cut to its `maxChars` visible characters. */
  editText(content: string): boolean {
    const id = this.#chrome.editing;
    const node = id ? (this.history.baseDoc ?? this.doc).nodes[id] : undefined;
    if (!id || node?.type !== "text") return false;
    return this.preview({ type: "update", id, patch: { content: limitText(content, node.maxChars ?? LIMITS.textChars, LIMITS.textChars) } });
  }

  /** Ends typing: keeps the text as one undo step, or restores it (Escape). */
  endTextEdit(commit: boolean): void {
    if (!this.#chrome.editing) return;
    if (commit) this.commitTransaction();
    else this.cancelTransaction();
    this.setChrome({ editing: null });
  }

  undo(): void {
    this.history.undo();
  }

  redo(): void {
    this.history.redo();
  }

  /** Starts moving and zooming a frame's photo on the canvas. False if it has no photo or is locked. */
  startCrop(id: NodeId): boolean {
    const node = this.doc.nodes[id];
    if (node?.type !== "frame" || !node.content) return false;
    if (this.mode === "design" && node.lock === "locked") {
      this.setChrome({ notice: "This layer is locked by the template." });
      return false;
    }
    this.select([id]);
    this.setChrome({ cropping: id, hover: null, notice: "Drag to move the photo, scroll to zoom. Drop it on another frame to swap. Press Enter when done." });
    return true;
  }

  endCrop(): void {
    if (this.#chrome.cropping) this.setChrome({ cropping: null });
  }

  select(ids: readonly NodeId[]): void {
    const next = [...new Set(ids)].filter((id) => isPlaced(this.doc, id));
    if (next.length === this.#selection.length && next.every((id, i) => id === this.#selection[i])) return;
    this.#selection = next;
    this.#publish();
  }

  setChrome(patch: Partial<Chrome>): void {
    this.#chrome = { ...this.#chrome, ...patch };
    this.#publish();
  }

  #snapshot(): EditorState {
    const doc = this.history.doc;
    // A video's other scenes keep their layers in `nodes` too; only the edited scene's can be selected.
    const present = this.#selection.filter((id) => isPlaced(doc, id));
    // Keep the same array while nothing was dropped, so a view can tell the selection did not change.
    const selection = present.length === this.#selection.length ? this.#selection : present;
    this.#selection = selection;
    const layoutLocked = this.mode === "design" && selection.some((id) => doc.nodes[id]?.lock !== "free");
    // Crop mode ends by itself when its frame is deselected, deleted or emptied (including by undo).
    const c = this.#chrome.cropping;
    const frame = c ? doc.nodes[c] : undefined;
    if (c && !(selection.length === 1 && selection[0] === c && frame?.type === "frame" && frame.content)) this.#chrome = { ...this.#chrome, cropping: null };
    return { ...this.#chrome, doc, mode: this.mode, selection, layoutLocked, canUndo: this.history.canUndo, canRedo: this.history.canRedo, prefs: this.#prefs };
  }

  #publish(): void {
    this.#state = this.#snapshot();
    for (const listener of this.#listeners) listener();
  }
}
