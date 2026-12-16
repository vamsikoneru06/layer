import {
  alignSelection,
  arrangeCircleSelection,
  booleanBlocker,
  combineSelection,
  checkPolicy,
  copiedStyleOf,
  copyStyleOfSelection,
  distributeSelection,
  duplicateSelection,
  flipSelection,
  groupSelection,
  handleKey,
  insertChart,
  insertTable,
  lockLabel,
  maskSelection,
  matchSizeSelection,
  offsetPathBlocker,
  outlineStrokeBlocker,
  planArrangeCircle,
  planMask,
  planMatchSize,
  planOutlineStroke,
  planRecognizeShape,
  planReleaseMask,
  planReversePath,
  planRoundCorners,
  planSimplifyPath,
  planSplitText,
  planTidyGrid,
  releaseMaskSelection,
  splitTextSelection,
  pasteStyleToSelection,
  planAlign,
  planDistribute,
  planDuplicate,
  planFlip,
  planGroup,
  planPasteStyle,
  planReorder,
  planToggleLock,
  planUngroup,
  reorderSelection,
  runPlan,
  selectByCondition,
  selectInvert,
  selectSame,
  selectSameIds,
  tidyGridSelection,
  toggleLockSelection,
  ungroupSelection,
  ZOOM_MAX,
  ZOOM_MIN,
  type AlignEdge,
  type Axis,
  type BooleanOp,
  type Command,
  type EditorCore,
  type EditorState,
  type Measure,
  type Plan,
  type ReorderTarget,
  type SplitBy,
} from "@vash/engine";
import type { MenuItem } from "@/frontend/components/ui/menu";
import type { ViewSettings } from "@/frontend/lib/guides";

export const ACTION_IDS = [
  "undo",
  "redo",
  "cut",
  "copy",
  "paste",
  "duplicate",
  "delete",
  "selectAll",
  "selectInvert",
  "selectLocked",
  "selectHidden",
  "selectOverlapping",
  "group",
  "ungroup",
  "copyStyle",
  "pasteStyle",
  "bringForward",
  "bringToFront",
  "sendBackward",
  "sendToBack",
  "alignLeft",
  "alignCenter",
  "alignRight",
  "alignTop",
  "alignMiddle",
  "alignBottom",
  "distributeHorizontal",
  "distributeVertical",
  "flipHorizontal",
  "flipVertical",
  "union",
  "subtract",
  "intersect",
  "exclude",
  "toggleLock",
  "mask",
  "releaseMask",
  "splitLetters",
  "splitWords",
  "splitLines",
  "stepRepeat",
  "findReplace",
  "replaceColor",
  "replaceFont",
  "auditDesign",
  "selectSameFill",
  "selectSameStroke",
  "selectSameFont",
  "selectSameType",
  "arrangeCircle",
  "tidyGrid",
  "matchWidth",
  "matchHeight",
  "matchBoth",
  "outlineStroke",
  "offsetPath",
  "roundCorners",
  "simplifyPath",
  "reversePath",
  "recognizeShape",
  "toggleLayoutGrid",
  "toggleWireframe",
  "insertChart",
  "insertTable",
  "insertBlob",
  "insertVector",
  "insertQr",
  "insertBarcode",
  "commandPalette",
  "newDesign",
  "open",
  "makeCopy",
  "rename",
  "moveToFolder",
  "designInfo",
  "versionHistory",
  "share",
  "resizeDesign",
  "save",
  "download",
  "exportJson",
  "importJson",
  "zoomIn",
  "zoomOut",
  "fit",
  "fitWidth",
  "actualSize",
  "fullscreen",
  "present",
  "togglePanels",
  "shortcuts",
  "preferences",
  "toggleRulers",
  "toggleGuides",
  "toggleGrid",
  "toggleSnapObjects",
  "toggleSnapGuides",
  "toggleSafeArea",
  "toggleMargins",
  "clearGuides",
] as const;

export type ActionId = (typeof ACTION_IDS)[number];

export interface Action {
  id: ActionId;
  label: string;
  /** A spec such as "mod+shift+g", shown next to the item. The key itself is handled elsewhere. */
  shortcut?: string;
  /** Why the action cannot run right now. Absent when it can. */
  disabled?: string;
  /** Not offered at all, for example Fullscreen in a browser without it. */
  hidden?: boolean;
  /** For a setting that is on or off. Shown as a check mark in menus. */
  checked?: boolean;
  run: () => void;
}

/** What the editor screen provides: the actions that need the router, dialogs, the clipboard or the browser. */
export interface ActionHost {
  panelsHidden: boolean;
  canFullscreen: boolean;
  /** Text widths as the canvas measures them, for splitting text. */
  measure: Measure;
  /** A guest design kept in this browser: folders need an account. */
  local: boolean;
  /** Someone else's design this person was let in to edit: folders and share links stay the owner's. */
  editor?: boolean;
  copy(): void;
  cut(): void;
  paste(): void;
  newDesign(): void;
  open(): void;
  makeCopy(): void;
  rename(): void;
  moveToFolder(): void;
  designInfo(): void;
  /** Opens the version history panel in the side panel. */
  versionHistory(): void;
  share(): void;
  resizeDesign(): void;
  /** Opens the step and repeat dialog for the selected layer. */
  stepRepeat(): void;
  findReplace(): void;
  replaceColor(): void;
  replaceFont(): void;
  auditDesign(): void;
  offsetPath(): void;
  roundCorners(): void;
  insertBlob(): void;
  insertVector(): void;
  /** Asks for the link or text, then adds a QR code. */
  insertQr(): void;
  insertBarcode(): void;
  commandPalette(): void;
  save(): void;
  download(): void;
  exportJson(): void;
  importJson(): void;
  zoomIn(): void;
  zoomOut(): void;
  fit(): void;
  /** Zooms so the artboard fills the canvas width. */
  fitWidth(): void;
  actualSize(): void;
  fullscreen(): void;
  /** Shows the design's pages one at a time, full screen. */
  present(): void;
  togglePanels(): void;
  shortcuts(): void;
  preferences(): void;
  /** The canvas view switches (rulers, guides, grid, snapping, safe area, margins). */
  view: ViewSettings;
  /** How many guides the design has, so Clear guides can say there are none. */
  guideCount: number;
  toggleRulers(): void;
  toggleGuides(): void;
  toggleGrid(): void;
  toggleSnapObjects(): void;
  toggleSnapGuides(): void;
  toggleSafeArea(): void;
  toggleMargins(): void;
  clearGuides(): void;
}

const DELETE_KEY = { key: "Delete", mod: false, shift: false, alt: false } as const;
const reasonOf = (plan: Plan): string | undefined => (plan.ok ? undefined : plan.reason);

const ORDER = [
  ["bringForward", "Bring forward", "forward", "mod+]"],
  ["bringToFront", "Bring to front", "front", "mod+shift+]"],
  ["sendBackward", "Send backward", "backward", "mod+["],
  ["sendToBack", "Send to back", "back", "mod+shift+["],
] as const satisfies readonly (readonly [ActionId, string, ReorderTarget, string])[];
const ALIGN = [
  ["alignLeft", "Align left", "left"],
  ["alignCenter", "Align centre", "center"],
  ["alignRight", "Align right", "right"],
  ["alignTop", "Align top", "top"],
  ["alignMiddle", "Align middle", "middle"],
  ["alignBottom", "Align bottom", "bottom"],
] as const satisfies readonly (readonly [ActionId, string, AlignEdge])[];
const DISTRIBUTE = [
  ["distributeHorizontal", "Distribute horizontally", "horizontal"],
  ["distributeVertical", "Distribute vertically", "vertical"],
] as const satisfies readonly (readonly [ActionId, string, Axis])[];
const COMBINE = [
  ["union", "Union", "union", "mod+alt+u"],
  ["subtract", "Subtract", "subtract", "mod+alt+s"],
  ["intersect", "Intersect", "intersect", "mod+alt+i"],
  ["exclude", "Exclude", "exclude", "mod+alt+e"],
] as const satisfies readonly (readonly [ActionId, string, BooleanOp, string])[];
const SPLIT = [
  ["splitLetters", "Split into letters", "letters"],
  ["splitWords", "Split into words", "words"],
  ["splitLines", "Split into lines", "lines"],
] as const satisfies readonly (readonly [ActionId, string, SplitBy])[];
const FLIP = [
  ["flipHorizontal", "Flip horizontal", "horizontal"],
  ["flipVertical", "Flip vertical", "vertical"],
] as const satisfies readonly (readonly [ActionId, string, Axis])[];

/** The parts of the editor state that decide what the actions offer. */
export type ActionState = Pick<EditorState, "doc" | "selection" | "mode" | "canUndo" | "canRedo"> & {
  viewport: Pick<EditorState["viewport"], "zoom">;
  wireframe?: boolean;
};

/** Every editor action with its current enabled state. Rebuilt when `state` or the clipboard style changes. */
export function buildActions(state: ActionState, core: EditorCore, host: ActionHost): Record<ActionId, Action> {
  const { doc, selection } = state;
  const needsSelection = selection.length === 0 ? "Select a layer first." : undefined;
  const deleteRefusal = (): string | undefined => {
    if (needsSelection) return needsSelection;
    const command: Command = { type: "batch", commands: selection.map((id): Command => ({ type: "delete", id })) };
    const verdict = checkPolicy(doc, command, state.mode);
    return verdict.ok ? undefined : verdict.reason;
  };

  const list: Action[] = [
    { id: "undo", label: "Undo", shortcut: "mod+z", disabled: state.canUndo ? undefined : "Nothing to undo.", run: () => core.undo() },
    { id: "redo", label: "Redo", shortcut: "mod+shift+z", disabled: state.canRedo ? undefined : "Nothing to redo.", run: () => core.redo() },
    { id: "cut", label: "Cut", shortcut: "mod+x", disabled: deleteRefusal(), run: host.cut },
    { id: "copy", label: "Copy", shortcut: "mod+c", disabled: needsSelection, run: host.copy },
    { id: "paste", label: "Paste", shortcut: "mod+v", run: host.paste },
    { id: "duplicate", label: "Duplicate", shortcut: "mod+d", disabled: reasonOf(planDuplicate(doc, selection, state.mode)), run: () => void duplicateSelection(core) },
    { id: "delete", label: "Delete", shortcut: "delete", disabled: deleteRefusal(), run: () => void handleKey(core, DELETE_KEY) },
    { id: "selectAll", label: "Select all", shortcut: "mod+a", disabled: doc.root.length === 0 ? "Nothing to select." : undefined, run: () => core.select(core.doc.root) },
    { id: "selectInvert", label: "Invert selection", shortcut: "mod+shift+i", disabled: doc.root.length === 0 ? "Nothing on this page." : undefined, run: () => selectInvert(core) },
    { id: "selectLocked", label: "Select locked layers", disabled: doc.root.length === 0 ? "Nothing on this page." : undefined, run: () => selectByCondition(core, "locked") },
    { id: "selectHidden", label: "Select hidden layers", disabled: doc.root.length === 0 ? "Nothing on this page." : undefined, run: () => selectByCondition(core, "hidden") },
    { id: "selectOverlapping", label: "Select overlapping layers", disabled: selection.length > 0 ? undefined : "Select a layer first.", run: () => selectByCondition(core, "overlapping") },
    { id: "group", label: "Group", shortcut: "mod+g", disabled: reasonOf(planGroup(doc, selection, state.mode)), run: () => void groupSelection(core) },
    { id: "ungroup", label: "Ungroup", shortcut: "mod+shift+g", disabled: reasonOf(planUngroup(doc, selection, state.mode)), run: () => void ungroupSelection(core) },
    { id: "copyStyle", label: "Copy style", shortcut: "mod+alt+c", disabled: selection.length === 1 ? undefined : "Select one layer to copy its style.", run: () => void copyStyleOfSelection(core) },
    { id: "pasteStyle", label: "Paste style", shortcut: "mod+alt+v", disabled: reasonOf(planPasteStyle(doc, selection, state.mode, copiedStyleOf(core))), run: () => void pasteStyleToSelection(core) },
    ...ORDER.map(([id, label, where, shortcut]): Action => ({ id, label, shortcut, disabled: reasonOf(planReorder(doc, selection, state.mode, where)), run: () => void reorderSelection(core, where) })),
    ...ALIGN.map(([id, label, edge]): Action => ({ id, label, disabled: reasonOf(planAlign(doc, selection, state.mode, edge)), run: () => void alignSelection(core, edge) })),
    ...DISTRIBUTE.map(([id, label, axis]): Action => ({ id, label, disabled: reasonOf(planDistribute(doc, selection, state.mode, axis)), run: () => void distributeSelection(core, axis) })),
    ...FLIP.map(([id, label, axis]): Action => ({ id, label, disabled: reasonOf(planFlip(doc, selection, state.mode, axis)), run: () => void flipSelection(core, axis) })),
    ...COMBINE.map(([id, label, op, shortcut]): Action => ({ id, label, shortcut, disabled: booleanBlocker(doc, selection) ?? undefined, run: () => void combineSelection(core, op) })),
    { id: "toggleLock", label: lockLabel(doc, selection), shortcut: "alt+shift+l", disabled: reasonOf(planToggleLock(doc, selection, state.mode)), run: () => void toggleLockSelection(core) },
    { id: "mask", label: "Mask with bottom layer", shortcut: "mod+alt+m", disabled: reasonOf(planMask(doc, selection, state.mode)), run: () => void maskSelection(core) },
    { id: "releaseMask", label: "Release mask", disabled: reasonOf(planReleaseMask(doc, selection, state.mode)), run: () => void releaseMaskSelection(core) },
    ...SPLIT.map(([id, label, by]): Action => ({ id, label, disabled: reasonOf(planSplitText(doc, selection, state.mode, by, host.measure)), run: () => void splitTextSelection(core, by, host.measure) })),
    { id: "stepRepeat", label: "Step and repeat…", disabled: selection.length === 1 ? undefined : "Select one layer to repeat.", run: host.stepRepeat },
    { id: "findReplace", label: "Find and replace…", shortcut: "mod+shift+f", run: host.findReplace },
    { id: "replaceColor", label: "Replace colour…", run: host.replaceColor },
    { id: "replaceFont", label: "Replace font…", run: host.replaceFont },
    { id: "auditDesign", label: "Design audit…", run: host.auditDesign },
    { id: "selectSameFill", label: "Select same fill", disabled: (() => { const r = selectSameIds(doc, selection, "fill"); return r.ok ? undefined : r.reason; })(), run: () => void selectSame(core, "fill") },
    { id: "selectSameStroke", label: "Select same stroke", disabled: (() => { const r = selectSameIds(doc, selection, "stroke"); return r.ok ? undefined : r.reason; })(), run: () => void selectSame(core, "stroke") },
    { id: "selectSameFont", label: "Select same font", disabled: (() => { const r = selectSameIds(doc, selection, "font"); return r.ok ? undefined : r.reason; })(), run: () => void selectSame(core, "font") },
    { id: "selectSameType", label: "Select same layer type", disabled: (() => { const r = selectSameIds(doc, selection, "type"); return r.ok ? undefined : r.reason; })(), run: () => void selectSame(core, "type") },
    { id: "arrangeCircle", label: "Arrange in a circle", disabled: reasonOf(planArrangeCircle(doc, selection, state.mode)), run: () => void arrangeCircleSelection(core) },
    { id: "tidyGrid", label: "Tidy up into a grid", disabled: reasonOf(planTidyGrid(doc, selection, state.mode)), run: () => void tidyGridSelection(core) },
    { id: "matchWidth", label: "Match width to key", disabled: reasonOf(planMatchSize(doc, selection, state.mode, "width")), run: () => void matchSizeSelection(core, "width") },
    { id: "matchHeight", label: "Match height to key", disabled: reasonOf(planMatchSize(doc, selection, state.mode, "height")), run: () => void matchSizeSelection(core, "height") },
    { id: "matchBoth", label: "Match size to key", disabled: reasonOf(planMatchSize(doc, selection, state.mode, "both")), run: () => void matchSizeSelection(core, "both") },
    { id: "outlineStroke", label: "Outline stroke", disabled: outlineStrokeBlocker(doc, selection) ?? undefined, run: () => void runPlan(core, planOutlineStroke(doc, selection, state.mode)) },
    { id: "offsetPath", label: "Offset path…", disabled: offsetPathBlocker(doc, selection) ?? undefined, run: host.offsetPath },
    { id: "roundCorners", label: "Round path corners…", disabled: reasonOf(planRoundCorners(doc, selection, state.mode, 12)), run: host.roundCorners },
    { id: "simplifyPath", label: "Simplify path", disabled: reasonOf(planSimplifyPath(doc, selection, state.mode)), run: () => void runPlan(core, planSimplifyPath(doc, selection, state.mode)) },
    { id: "reversePath", label: "Reverse path direction", disabled: reasonOf(planReversePath(doc, selection, state.mode)), run: () => void runPlan(core, planReversePath(doc, selection, state.mode)) },
    { id: "recognizeShape", label: "Recognise doodle shape", disabled: reasonOf(planRecognizeShape(doc, selection, state.mode)), run: () => void runPlan(core, planRecognizeShape(doc, selection, state.mode)) },
    { id: "toggleWireframe", label: "Wireframe outlines", shortcut: "mod+shift+y", checked: Boolean(state.wireframe), run: () => core.setChrome({ wireframe: !core.getState().wireframe }) },
    {
      id: "toggleLayoutGrid",
      label: "Layout grid",
      checked: Boolean(doc.artboard.layoutGrid?.visible),
      run: () => {
        const g = core.doc.artboard.layoutGrid;
        core.dispatch({
          type: "artboard",
          patch: { layoutGrid: g ? { ...g, visible: !g.visible } : { columns: 12, gutter: 20, margin: 40, rows: 0, rowGutter: 20, color: "#FF3EA5", opacity: 0.12, visible: true } },
        });
      },
    },
    { id: "insertChart", label: "Chart", run: () => void insertChart(core) },
    { id: "insertTable", label: "Table", run: () => void insertTable(core) },
    { id: "insertBlob", label: "Blob generator…", run: host.insertBlob },
    { id: "insertVector", label: "Star, spiral or wave…", run: host.insertVector },
    { id: "insertQr", label: "QR code…", run: host.insertQr },
    { id: "insertBarcode", label: "Barcode…", run: host.insertBarcode },
    { id: "commandPalette", label: "Search actions…", shortcut: "mod+k", run: host.commandPalette },
    { id: "newDesign", label: "New design", run: host.newDesign },
    { id: "open", label: "Open", run: host.open },
    { id: "makeCopy", label: "Make a copy", run: host.makeCopy },
    { id: "rename", label: "Rename", run: host.rename },
    {
      id: "moveToFolder",
      label: "Move to folder",
      disabled: host.local ? "Folders need an account. Use Save to account first." : host.editor ? "Only the design's owner can move it to a folder." : undefined,
      run: host.moveToFolder,
    },
    { id: "designInfo", label: "Design info", run: host.designInfo },
    { id: "versionHistory", label: "Version history", run: host.versionHistory },
    { id: "share", label: host.editor ? "People on this design" : "Share link", disabled: host.local ? "Share links need an account. Use Save to account first." : undefined, run: host.share },
    { id: "resizeDesign", label: "Resize design", run: host.resizeDesign },
    { id: "save", label: "Save", shortcut: "mod+s", run: host.save },
    { id: "download", label: "Download", run: host.download },
    { id: "exportJson", label: "Export JSON backup", run: host.exportJson },
    { id: "importJson", label: "Import JSON backup…", run: host.importJson },
    { id: "zoomIn", label: "Zoom in", shortcut: "mod+=", disabled: state.viewport.zoom >= ZOOM_MAX - 1e-9 ? "Already at the largest zoom." : undefined, run: host.zoomIn },
    { id: "zoomOut", label: "Zoom out", shortcut: "mod+-", disabled: state.viewport.zoom <= ZOOM_MIN + 1e-9 ? "Already at the smallest zoom." : undefined, run: host.zoomOut },
    { id: "fit", label: "Fit to screen", shortcut: "mod+0", run: host.fit },
    { id: "fitWidth", label: "Fit width", run: host.fitWidth },
    { id: "actualSize", label: "Actual size", shortcut: "mod+1", run: host.actualSize },
    { id: "fullscreen", label: "Fullscreen", hidden: !host.canFullscreen, run: host.fullscreen },
    { id: "present", label: "Present", run: host.present },
    { id: "togglePanels", label: host.panelsHidden ? "Show panels" : "Hide panels", run: host.togglePanels },
    { id: "shortcuts", label: "Keyboard shortcuts", run: host.shortcuts },
    { id: "preferences", label: "Editor preferences", run: host.preferences },
    { id: "toggleRulers", label: "Rulers", shortcut: "shift+r", checked: host.view.rulers, run: host.toggleRulers },
    { id: "toggleGuides", label: "Guides", checked: host.view.guides, run: host.toggleGuides },
    { id: "toggleGrid", label: "Grid", checked: host.view.grid, run: host.toggleGrid },
    { id: "toggleSnapObjects", label: "Snap to objects", checked: host.view.snapObjects, run: host.toggleSnapObjects },
    { id: "toggleSnapGuides", label: "Snap to guides", checked: host.view.snapGuides, run: host.toggleSnapGuides },
    { id: "toggleSafeArea", label: "Safe area", checked: host.view.safeArea, run: host.toggleSafeArea },
    { id: "toggleMargins", label: "Margins", checked: host.view.margins, run: host.toggleMargins },
    { id: "clearGuides", label: "Clear guides", disabled: host.guideCount === 0 ? "No guides to clear." : undefined, run: host.clearGuides },
  ];
  return Object.fromEntries(list.map((a) => [a.id, a])) as Record<ActionId, Action>;
}

type Layout = readonly (ActionId | "separator")[];

export const MENUS = {
  file: ["newDesign", "open", "makeCopy", "separator", "rename", "moveToFolder", "designInfo", "versionHistory", "share", "resizeDesign", "separator", "save", "download", "exportJson", "importJson", "separator", "auditDesign"],
  edit: ["undo", "redo", "separator", "cut", "copy", "paste", "copyStyle", "pasteStyle", "duplicate", "stepRepeat", "delete", "separator", "selectAll", "selectInvert", "selectLocked", "selectHidden", "selectOverlapping", "selectSameFill", "selectSameStroke", "selectSameFont", "selectSameType", "group", "ungroup", "separator", "findReplace", "replaceColor", "replaceFont", "auditDesign", "commandPalette"],
  insert: ["insertChart", "insertTable", "insertBlob", "insertVector", "insertQr", "insertBarcode"],
  text: ["splitLetters", "splitWords", "splitLines"],
  arrange: [
    "bringForward",
    "bringToFront",
    "sendBackward",
    "sendToBack",
    "separator",
    "alignLeft",
    "alignCenter",
    "alignRight",
    "alignTop",
    "alignMiddle",
    "alignBottom",
    "separator",
    "distributeHorizontal",
    "distributeVertical",
    "arrangeCircle",
    "tidyGrid",
    "matchWidth",
    "matchHeight",
    "matchBoth",
    "separator",
    "flipHorizontal",
    "flipVertical",
    "separator",
    "union",
    "subtract",
    "intersect",
    "exclude",
    "outlineStroke",
    "offsetPath",
    "roundCorners",
    "simplifyPath",
    "reversePath",
    "recognizeShape",
    "separator",
    "mask",
    "releaseMask",
    "separator",
    "toggleLock",
  ],
  view: [
    "zoomIn",
    "zoomOut",
    "fit",
    "fitWidth",
    "actualSize",
    "separator",
    "toggleRulers",
    "toggleGuides",
    "toggleGrid",
    "toggleLayoutGrid",
    "toggleWireframe",
    "separator",
    "toggleSnapObjects",
    "toggleSnapGuides",
    "toggleSafeArea",
    "toggleMargins",
    "clearGuides",
    "separator",
    "fullscreen",
    "present",
    "togglePanels",
    "separator",
    "preferences",
  ],
  help: ["shortcuts"],
} as const satisfies Record<string, Layout>;

export const CONTEXT_LAYOUTS = {
  node: [
    "cut",
    "copy",
    "paste",
    "duplicate",
    "delete",
    "separator",
    "group",
    "ungroup",
    "separator",
    "copyStyle",
    "pasteStyle",
    "separator",
    "bringForward",
    "bringToFront",
    "sendBackward",
    "sendToBack",
    "separator",
    "flipHorizontal",
    "flipVertical",
    "toggleLock",
    "separator",
    "union",
    "subtract",
    "intersect",
    "exclude",
    "outlineStroke",
    "offsetPath",
    "roundCorners",
    "simplifyPath",
    "reversePath",
    "recognizeShape",
    "separator",
    "arrangeCircle",
    "tidyGrid",
    "matchWidth",
    "matchHeight",
    "matchBoth",
    "selectSameFill",
    "separator",
    "mask",
    "releaseMask",
    "splitLetters",
    "splitWords",
    "stepRepeat",
  ],
  canvas: ["paste", "selectAll", "separator", "insertChart", "insertTable", "insertBlob", "insertVector", "insertQr", "insertBarcode"],
} as const satisfies Record<string, Layout>;

const KEY_NAMES: Record<string, string> = { arrows: "Arrow keys", escape: "Esc" };

/** "mod+shift+g" as "Ctrl+Shift+G", or "⌘⇧G" on a Mac. */
export function formatShortcut(spec: string, mac: boolean): string {
  const parts = spec.split("+");
  const key = parts.pop()!;
  const label = KEY_NAMES[key] ?? (key.length === 1 ? key.toUpperCase() : key[0]!.toUpperCase() + key.slice(1));
  const modifiers: Record<string, string> = mac ? { mod: "⌘", shift: "⇧", alt: "⌥" } : { mod: "Ctrl", shift: "Shift", alt: "Alt" };
  const lead = parts.map((p) => modifiers[p] ?? p);
  return mac ? [...lead, label].join("") : [...lead, label].join("+");
}

/** Tooltip for an action's button: why it can't run, or its name and shortcut. */
export function actionTitle(a: Action, mac: boolean): string {
  return a.disabled ?? (a.shortcut ? `${a.label} (${formatShortcut(a.shortcut, mac)})` : a.label);
}

/** Menu rows for a layout. Hidden actions are left out, and no separator is left leading, trailing or doubled. */
export function toMenuItems(actions: Record<ActionId, Action>, layout: Layout, mac: boolean): MenuItem[] {
  const items: MenuItem[] = [];
  for (const entry of layout) {
    if (entry === "separator") {
      if (items.length > 0 && items.at(-1) !== "separator") items.push("separator");
      continue;
    }
    const a = actions[entry];
    if (a.hidden) continue;
    items.push({
      label: a.label,
      onSelect: a.run,
      shortcut: a.shortcut ? formatShortcut(a.shortcut, mac) : undefined,
      disabled: a.disabled,
      danger: entry === "delete" || undefined,
      checked: a.checked,
    });
  }
  if (items.at(-1) === "separator") items.pop();
  return items;
}

/** Actions listed in the shortcuts dialog, in order. */
export const SHORTCUT_ACTIONS: readonly ActionId[] = ["undo", "redo", "cut", "copy", "paste", "duplicate", "delete", "selectAll", "selectInvert", "group", "ungroup", "copyStyle", "pasteStyle", "bringForward", "bringToFront", "sendBackward", "sendToBack", "union", "subtract", "intersect", "exclude", "mask", "toggleLock", "findReplace", "commandPalette", "save", "toggleRulers", "toggleWireframe", "zoomIn", "zoomOut", "fit", "actualSize"];

/** Names for the shortcuts dialog where an action's own label changes with the selection and would mislead there. */
export const SHORTCUT_NAMES: Partial<Record<ActionId, string>> = { toggleLock: "Lock or unlock" };

/** Keys and gestures the canvas handles itself, so they are not actions. */
export const OTHER_SHORTCUTS: readonly { spec: string; does: string }[] = [
  { spec: "arrows", does: "Move the selection 1 px" },
  { spec: "v", does: "Select tool" },
  { spec: "h", does: "Hand tool (drag to move around)" },
  { spec: "b", does: "Draw tool (pen, marker, highlighter, eraser, photo eraser)" },
  { spec: "p", does: "Pen tool (click for corners, drag for curves, Enter to finish)" },
  { spec: "i", does: "Eyedropper tool (pick colour from canvas)" },
  { spec: "shift+arrows", does: "Move the selection 10 px" },
  { spec: "enter", does: "Edit the selected text" },
  { spec: "escape", does: "Deselect, or show the panels again" },
  { spec: "space", does: "Hold and drag to move around" },
  { spec: "mod+scroll", does: "Zoom in and out" },
  { spec: "k", does: "Video: play or pause" },
  { spec: "j", does: "Video: back 1 second" },
  { spec: "l", does: "Video: forward 1 second" },
  { spec: "s", does: "Video: split the scene at the playhead" },
  { spec: "q", does: "Video: trim the scene's start to the playhead" },
  { spec: "w", does: "Video: trim the scene's end to the playhead" },
  { spec: "shift+arrows", does: "Video, nothing selected: previous or next scene" },
];
