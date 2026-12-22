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
  insertBentoGrid,
  insertCalendarGrid,
  insertChart,
  insertEditorialStack,
  insertIsometricCube,
  insertSparklineCard,
  planAutoNameLayers,
  planConsolidateSimilarColors,
  planIsolateSelection,
  planPixelPerfectSnap,
  planPushOverlaps,
  planRevealAllLayers,
  planSortRootLayers,
  planSwapFillStroke,
  planUnlockAllLayers,
  insertDiagramWidget,
  insertFlowchartNode,
  insertMeshBackground,
  insertMoodboardSwatches,
  insertPatternBackdrop,
  insertPosterComposition,
  insertSplitCollage,
  insertStatCard,
  insertStructuredTable,
  insertTable,
  insertTypographyScale,
  lockLabel,
  maskSelection,
  matchSizeSelection,
  offsetPathBlocker,
  outlineStrokeBlocker,
  planArrangeCircle,
  planConcentricRings,
  planConnector,
  planDistributeCenters,
  planDropCapStyle,
  planFitTextBox,
  planFitToArtboard,
  planFixAllContrastIssues,
  planFlipLightDarkTheme,
  planMask,
  planMasonryArrange,
  planMatchSize,
  planMirrorAcrossCanvas,
  planOutlineStroke,
  planPathToCalligraphyRibbon,
  planPurgeUnusedAssets,
  planRecognizeShape,
  planReleaseMask,
  planResetTransform,
  planReversePath,
  planRoughenPath,
  planRoundCorners,
  planSimplifyAnchors,
  planSimplifyPath,
  planSmoothAllAnchors,
  planSnapTypographyScale,
  planSplitText,
  planSplitTextColumns,
  planSubdividePath,
  planSuggestMissingAltText,
  planSwapContents,
  planSwapPositions,
  planSwapSizes,
  planSyncTextStyle,
  punchSelectionOut,
  planTidyGrid,
  releaseMaskSelection,
  shapeToSvgMarkup,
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
  guidesFromSelection,
  insertDraftWatermark,
  planCascadeTextLayers,
  planCloneLayerMotion,
  planDiagonalLineUp,
  planGoldenFocalSnap,
  planMatchProperty,
  planMotionGhostTrail,
  planParallaxDepthStagger,
  planResetAllFrameFilters,
  planScaleHierarchy,
  rotateFramePhotos,
  selectByLayerKind,
  setAnimationEaseAll,
  ZOOM_MAX,
  ZOOM_MIN,
  type AlignEdge,
  type Axis,
  type BooleanOp,
  type ColorVisionMode,
  type Command,
  type EditorCore,
  type EditorState,
  type GuideOverlayMode,
  type Measure,
  type Plan,
  type ReorderTarget,
  type RulerUnit,
  type SafeAreaPreset,
  type SplitBy,
} from "@vash/engine";
import type { Doc, Node, NodeId } from "@vash/schema";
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
  "roughenPath",
  "concentricRings",
  "smoothAnchors",
  "simplifyAnchors",
  "swapPositions",
  "swapSizes",
  "connectLayers",
  "resetTransform",
  "copyShapeSvg",
  "toggleLayoutGrid",
  "toggleWireframe",
  "toggleSplitCompare",
  "togglePixelGrid",
  "toggleTransparencyGrid",
  "cycleGuideOverlay",
  "cycleRulerUnit",
  "cycleColorVision",
  "safeAreaReels",
  "safeAreaShorts",
  "safeAreaBleed",
  "insertBackdropIso",
  "insertBackdropRadar",
  "insertBackdropHalftone",
  "insertBackdropStripes",
  "insertBackdropConfetti",
  "insertStatCard",
  "insertFlowchart",
  "insertProgressRing",
  "insertCalendar",
  "insertTypographyScale",
  "insertInvoiceTable",
  "insertWordCloud",
  "importSvg",
  "insertCollageSplit",
  "insertMeshBg",
  "insertMoodboard",
  "insertPosterSwiss",
  "purgeUnusedAssets",
  "flipThemeLightDark",
  "fixAllContrast",
  "fillMissingAltText",
  "distributeCentersX",
  "distributeCentersY",
  "swapLayerContents",
  "masonryArrange",
  "fitToArtboardContain",
  "mirrorAcrossX",
  "subdividePath",
  "calligraphyRibbon",
  "punchOut",
  "dropCap",
  "splitText2Cols",
  "fitTextBox",
  "syncTextStyle",
  "snapTypeScale",
  "dataMerge",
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
  "openStudioHub",
  "insertBentoGrid",
  "insertIsoCube",
  "insertEditorialStack",
  "insertSparklineCard",
  "autoNameLayers",
  "sortLayersY",
  "revealAllLayers",
  "unlockAllLayers",
  "isolateSelection",
  "pixelPerfectSnap",
  "pushOverlaps",
  "consolidateColors",
  "swapFillStroke",
  "flipLightDark",
  "openBeginnerGuide",
  "selectAllText",
  "selectAllPhotos",
  "selectAllShapes",
  "selectAllCharts",
  "selectAllTables",
  "matchRotation",
  "matchOpacity",
  "diagonalLineUp",
  "goldenTopLeft",
  "goldenTopRight",
  "goldenBottomLeft",
  "goldenBottomRight",
  "cascadeLines",
  "textHierarchy",
  "cyclePhotos",
  "resetPhotoFilters",
  "copyMotion",
  "depthStagger",
  "motionTrail",
  "easeAllSmooth",
  "easeAllSpring",
  "guidesAroundSelection",
  "insertWatermark",
] as const;

export type ActionId = (typeof ACTION_IDS)[number];

export type ActionCategory = "All" | "Edit" | "Insert" | "Vector" | "Type" | "Color" | "Layout" | "View" | "File";

export function categoryOfAction(id: ActionId): Exclude<ActionCategory, "All"> {
  if (/^(newDesign|open|makeCopy|rename|moveToFolder|designInfo|versionHistory|share|resizeDesign|save|download|exportJson|importJson|auditDesign|purgeUnusedAssets|openStudioHub|openBeginnerGuide)$/.test(id)) return "File";
  if (/^(cascadeLines|textHierarchy)$/.test(id)) return "Type";
  if (/^(diagonalLineUp|golden|guidesAroundSelection)/.test(id)) return "Layout";
  if (/^(insert|importSvg)/.test(id)) return "Insert";
  if (/^(union|subtract|intersect|exclude|outlineStroke|offsetPath|roundCorners|simplifyPath|reversePath|roughenPath|subdividePath|calligraphyRibbon|punchOut|recognizeShape|smoothCorner|blob)$/.test(id)) return "Vector";
  if (/^(split|dropCap|fitText|syncText|snapType|dataMerge|findReplace|replaceFont|text)/.test(id)) return "Type";
  if (/^(replaceColor|copyStyle|pasteStyle|consolidateColors|swapFillStroke|flipLightDark)/.test(id)) return "Color";
  if (/^(zoom|fit|actualSize|fullscreen|present|togglePanels|shortcuts|preferences|toggleRulers|toggleGuides|toggleGrid|toggleSnap|toggleSafe|toggleMargins|clearGuides|toggleWireframe|togglePixelGrid|toggleTransparencyGrid|toggleLayoutGrid|toggleSplitCompare|rulerUnit|cvd|safeArea)/.test(id)) return "View";
  if (/^(align|distribute|bring|send|flip|group|ungroup|arrange|tidy|masonry|match|mirror|swap|connect|resetTransform|pixelPerfectSnap|pushOverlaps|autoNameLayers|sortLayersY|revealAllLayers|unlockAllLayers|isolateSelection)/.test(id)) return "Layout";
  return "Edit";
}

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

/** An action whose `disabled` may be worked out only when something asks for it. */
type DraftAction = Omit<Action, "disabled"> & { disabled?: string | (() => string | undefined) };

/** Working out why an action can't run often means planning the whole edit, so it waits until a menu or button shows the action. */
function lazily({ disabled, ...rest }: DraftAction): Action {
  if (typeof disabled !== "function") return { ...rest, disabled };
  let reason: { value: string | undefined } | null = null;
  return {
    ...rest,
    get disabled() {
      return (reason ??= { value: disabled() }).value;
    },
  };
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
  applyGuidePreset?: (preset: SafeAreaPreset) => void;
  addGuides?: (lines: { axis: "x" | "y"; at: number }[]) => void;
  importSvg?: () => void;
  wordCloud?: () => void;
  dataMerge?: () => void;
  splitCompare?: boolean;
  toggleSplitCompare?: () => void;
  openStudioHub?: () => void;
  openBeginnerGuide?: () => void;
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

const SELECT_KIND = [
  ["selectAllText", "Select all text layers", "text"],
  ["selectAllPhotos", "Select all photo frames", "frame"],
  ["selectAllShapes", "Select all shapes", "shape"],
  ["selectAllCharts", "Select all charts", "chart"],
  ["selectAllTables", "Select all tables", "table"],
] as const satisfies readonly (readonly [ActionId, string, Node["type"]])[];
/** Edits that need nothing but the document and the selection: the same plan decides whether they can run and runs them. */
const PLANS = [
  ["matchRotation", "Match rotation to first selected", (d, s, m) => planMatchProperty(d, s, "rotation", m)],
  ["matchOpacity", "Match opacity to first selected", (d, s, m) => planMatchProperty(d, s, "opacity", m)],
  ["diagonalLineUp", "Line up along a diagonal", (d, s, m) => planDiagonalLineUp(d, s, 96, m)],
  ["goldenTopLeft", "Move to golden point, top left", (d, s, m) => planGoldenFocalSnap(d, s, "tl", m)],
  ["goldenTopRight", "Move to golden point, top right", (d, s, m) => planGoldenFocalSnap(d, s, "tr", m)],
  ["goldenBottomLeft", "Move to golden point, bottom left", (d, s, m) => planGoldenFocalSnap(d, s, "bl", m)],
  ["goldenBottomRight", "Move to golden point, bottom right", (d, s, m) => planGoldenFocalSnap(d, s, "br", m)],
  ["cascadeLines", "Split lines into a diagonal cascade", (d, s, m) => planCascadeTextLayers(d, s, 48, 72, m)],
  ["textHierarchy", "Scale text layers into a hierarchy", (d, s, m) => planScaleHierarchy(d, s, 18, m)],
  ["cyclePhotos", "Move photos to the next frame", (d, s, m) => rotateFramePhotos(d, s, m)],
  ["resetPhotoFilters", "Reset every photo filter on this page", (d, s, m) => planResetAllFrameFilters(d, m)],
  ["copyMotion", "Copy motion from first selected layer", (d, s, m) => planCloneLayerMotion(d, s, m)],
  ["depthStagger", "Stagger entrances by layer size", (d, s, m) => planParallaxDepthStagger(d, s, 110, m)],
  ["motionTrail", "Add a motion trail behind layer", (d, s, m) => planMotionGhostTrail(d, s, m)],
  ["easeAllSmooth", "Use smooth easing on every animation", (d, s, m) => setAnimationEaseAll(d, "ease-in-out", m)],
  ["easeAllSpring", "Use spring easing on every animation", (d, s, m) => setAnimationEaseAll(d, "spring", m)],
] as const satisfies readonly (readonly [ActionId, string, (doc: Doc, selection: readonly NodeId[], mode: EditorState["mode"]) => Plan])[];

/** The parts of the editor state that decide what the actions offer. */
export type ActionState = Pick<EditorState, "doc" | "selection" | "mode" | "canUndo" | "canRedo"> & {
  viewport: Pick<EditorState["viewport"], "zoom">;
  wireframe?: boolean;
  pixelGrid?: boolean;
  transparencyGrid?: boolean;
  guideOverlay?: GuideOverlayMode;
  rulerUnit?: RulerUnit;
  colorVision?: ColorVisionMode;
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

  const list: DraftAction[] = [
    { id: "undo", label: "Undo", shortcut: "mod+z", disabled: state.canUndo ? undefined : "Nothing to undo.", run: () => core.undo() },
    { id: "redo", label: "Redo", shortcut: "mod+shift+z", disabled: state.canRedo ? undefined : "Nothing to redo.", run: () => core.redo() },
    { id: "cut", label: "Cut", shortcut: "mod+x", disabled: deleteRefusal, run: host.cut },
    { id: "copy", label: "Copy", shortcut: "mod+c", disabled: needsSelection, run: host.copy },
    { id: "paste", label: "Paste", shortcut: "mod+v", run: host.paste },
    { id: "duplicate", label: "Duplicate", shortcut: "mod+d", disabled: () => reasonOf(planDuplicate(doc, selection, state.mode)), run: () => void duplicateSelection(core) },
    { id: "delete", label: "Delete", shortcut: "delete", disabled: deleteRefusal, run: () => void handleKey(core, DELETE_KEY) },
    { id: "selectAll", label: "Select all", shortcut: "mod+a", disabled: doc.root.length === 0 ? "Nothing to select." : undefined, run: () => core.select(core.doc.root) },
    { id: "selectInvert", label: "Invert selection", shortcut: "mod+shift+i", disabled: doc.root.length === 0 ? "Nothing on this page." : undefined, run: () => selectInvert(core) },
    { id: "selectLocked", label: "Select locked layers", disabled: doc.root.length === 0 ? "Nothing on this page." : undefined, run: () => selectByCondition(core, "locked") },
    { id: "selectHidden", label: "Select hidden layers", disabled: doc.root.length === 0 ? "Nothing on this page." : undefined, run: () => selectByCondition(core, "hidden") },
    { id: "selectOverlapping", label: "Select overlapping layers", disabled: selection.length > 0 ? undefined : "Select a layer first.", run: () => selectByCondition(core, "overlapping") },
    { id: "group", label: "Group", shortcut: "mod+g", disabled: () => reasonOf(planGroup(doc, selection, state.mode)), run: () => void groupSelection(core) },
    { id: "ungroup", label: "Ungroup", shortcut: "mod+shift+g", disabled: () => reasonOf(planUngroup(doc, selection, state.mode)), run: () => void ungroupSelection(core) },
    { id: "copyStyle", label: "Copy style", shortcut: "mod+alt+c", disabled: selection.length === 1 ? undefined : "Select one layer to copy its style.", run: () => void copyStyleOfSelection(core) },
    { id: "pasteStyle", label: "Paste style", shortcut: "mod+alt+v", disabled: () => reasonOf(planPasteStyle(doc, selection, state.mode, copiedStyleOf(core))), run: () => void pasteStyleToSelection(core) },
    ...ORDER.map(([id, label, where, shortcut]): DraftAction => ({ id, label, shortcut, disabled: () => reasonOf(planReorder(doc, selection, state.mode, where)), run: () => void reorderSelection(core, where) })),
    ...ALIGN.map(([id, label, edge]): DraftAction => ({ id, label, disabled: () => reasonOf(planAlign(doc, selection, state.mode, edge)), run: () => void alignSelection(core, edge) })),
    ...DISTRIBUTE.map(([id, label, axis]): DraftAction => ({ id, label, disabled: () => reasonOf(planDistribute(doc, selection, state.mode, axis)), run: () => void distributeSelection(core, axis) })),
    ...FLIP.map(([id, label, axis]): DraftAction => ({ id, label, disabled: () => reasonOf(planFlip(doc, selection, state.mode, axis)), run: () => void flipSelection(core, axis) })),
    ...COMBINE.map(([id, label, op, shortcut]): DraftAction => ({ id, label, shortcut, disabled: () => booleanBlocker(doc, selection) ?? undefined, run: () => void combineSelection(core, op) })),
    { id: "toggleLock", label: lockLabel(doc, selection), shortcut: "alt+shift+l", disabled: () => reasonOf(planToggleLock(doc, selection, state.mode)), run: () => void toggleLockSelection(core) },
    { id: "mask", label: "Mask with bottom layer", shortcut: "mod+alt+m", disabled: () => reasonOf(planMask(doc, selection, state.mode)), run: () => void maskSelection(core) },
    { id: "releaseMask", label: "Release mask", disabled: () => reasonOf(planReleaseMask(doc, selection, state.mode)), run: () => void releaseMaskSelection(core) },
    ...SPLIT.map(([id, label, by]): DraftAction => ({ id, label, disabled: () => reasonOf(planSplitText(doc, selection, state.mode, by, host.measure)), run: () => void splitTextSelection(core, by, host.measure) })),
    { id: "stepRepeat", label: "Step and repeat…", disabled: selection.length === 1 ? undefined : "Select one layer to repeat.", run: host.stepRepeat },
    { id: "findReplace", label: "Find and replace…", shortcut: "mod+shift+f", run: host.findReplace },
    { id: "replaceColor", label: "Replace colour…", run: host.replaceColor },
    { id: "replaceFont", label: "Replace font…", run: host.replaceFont },
    { id: "auditDesign", label: "Design audit…", run: host.auditDesign },
    { id: "selectSameFill", label: "Select same fill", disabled: (() => { const r = selectSameIds(doc, selection, "fill"); return r.ok ? undefined : r.reason; }), run: () => void selectSame(core, "fill") },
    { id: "selectSameStroke", label: "Select same stroke", disabled: (() => { const r = selectSameIds(doc, selection, "stroke"); return r.ok ? undefined : r.reason; }), run: () => void selectSame(core, "stroke") },
    { id: "selectSameFont", label: "Select same font", disabled: (() => { const r = selectSameIds(doc, selection, "font"); return r.ok ? undefined : r.reason; }), run: () => void selectSame(core, "font") },
    { id: "selectSameType", label: "Select same layer type", disabled: (() => { const r = selectSameIds(doc, selection, "type"); return r.ok ? undefined : r.reason; }), run: () => void selectSame(core, "type") },
    { id: "arrangeCircle", label: "Arrange in a circle", disabled: () => reasonOf(planArrangeCircle(doc, selection, state.mode)), run: () => void arrangeCircleSelection(core) },
    { id: "tidyGrid", label: "Tidy up into a grid", disabled: () => reasonOf(planTidyGrid(doc, selection, state.mode)), run: () => void tidyGridSelection(core) },
    { id: "matchWidth", label: "Match width to key", disabled: () => reasonOf(planMatchSize(doc, selection, state.mode, "width")), run: () => void matchSizeSelection(core, "width") },
    { id: "matchHeight", label: "Match height to key", disabled: () => reasonOf(planMatchSize(doc, selection, state.mode, "height")), run: () => void matchSizeSelection(core, "height") },
    { id: "matchBoth", label: "Match size to key", disabled: () => reasonOf(planMatchSize(doc, selection, state.mode, "both")), run: () => void matchSizeSelection(core, "both") },
    { id: "outlineStroke", label: "Outline stroke", disabled: () => outlineStrokeBlocker(doc, selection) ?? undefined, run: () => void runPlan(core, planOutlineStroke(doc, selection, state.mode)) },
    { id: "offsetPath", label: "Offset path…", disabled: () => offsetPathBlocker(doc, selection) ?? undefined, run: host.offsetPath },
    { id: "roundCorners", label: "Round path corners…", disabled: () => reasonOf(planRoundCorners(doc, selection, state.mode, 12)), run: host.roundCorners },
    { id: "simplifyPath", label: "Simplify path", disabled: () => reasonOf(planSimplifyPath(doc, selection, state.mode)), run: () => void runPlan(core, planSimplifyPath(doc, selection, state.mode)) },
    { id: "reversePath", label: "Reverse path direction", disabled: () => reasonOf(planReversePath(doc, selection, state.mode)), run: () => void runPlan(core, planReversePath(doc, selection, state.mode)) },
    { id: "recognizeShape", label: "Recognise doodle shape", disabled: () => reasonOf(planRecognizeShape(doc, selection, state.mode)), run: () => void runPlan(core, planRecognizeShape(doc, selection, state.mode)) },
    { id: "roughenPath", label: "Roughen shape edges", disabled: () => reasonOf(planRoughenPath(doc, selection, state.mode)), run: () => void runPlan(core, planRoughenPath(doc, selection, state.mode)) },
    { id: "concentricRings", label: "Add concentric rings", disabled: () => reasonOf(planConcentricRings(doc, selection, state.mode)), run: () => void runPlan(core, planConcentricRings(doc, selection, state.mode)) },
    { id: "smoothAnchors", label: "Smooth path curves", disabled: () => reasonOf(planSmoothAllAnchors(doc, selection.length === 1 ? selection[0] : null, state.mode)), run: () => void runPlan(core, planSmoothAllAnchors(doc, selection.length === 1 ? selection[0] : null, state.mode)) },
    { id: "simplifyAnchors", label: "Simplify path anchors", disabled: () => reasonOf(planSimplifyAnchors(doc, selection.length === 1 ? selection[0] : null, state.mode)), run: () => void runPlan(core, planSimplifyAnchors(doc, selection.length === 1 ? selection[0] : null, state.mode)) },
    { id: "swapPositions", label: "Swap positions", disabled: () => reasonOf(planSwapPositions(doc, selection, state.mode)), run: () => void runPlan(core, planSwapPositions(doc, selection, state.mode)) },
    { id: "swapSizes", label: "Swap sizes", disabled: () => reasonOf(planSwapSizes(doc, selection, state.mode)), run: () => void runPlan(core, planSwapSizes(doc, selection, state.mode)) },
    { id: "connectLayers", label: "Connect with curved arrow", disabled: () => reasonOf(planConnector(doc, selection, "curved", state.mode)), run: () => void runPlan(core, planConnector(doc, selection, "curved", state.mode)) },
    { id: "resetTransform", label: "Reset rotation, scale and skew", disabled: () => reasonOf(planResetTransform(doc, selection, state.mode)), run: () => void runPlan(core, planResetTransform(doc, selection, state.mode)) },
    {
      id: "copyShapeSvg",
      label: "Copy shape as SVG",
      disabled: selection.length === 1 && doc.nodes[selection[0]!]?.type === "shape" ? undefined : "Select one shape first.",
      run: () => {
        const node = core.doc.nodes[core.getState().selection[0]!];
        if (node?.type !== "shape") return;
        const markup = shapeToSvgMarkup(node);
        if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) void navigator.clipboard.writeText(markup).catch(() => {});
        core.setChrome({ notice: "Copied SVG markup to clipboard." });
      },
    },
    { id: "toggleWireframe", label: "Wireframe outlines", shortcut: "mod+shift+y", checked: Boolean(state.wireframe), run: () => core.setChrome({ wireframe: !core.getState().wireframe }) },
    { id: "togglePixelGrid", label: "Pixel grid (400%+ zoom)", checked: Boolean(state.pixelGrid), run: () => core.setChrome({ pixelGrid: !core.getState().pixelGrid }) },
    { id: "toggleTransparencyGrid", label: "Transparency checkerboard", checked: Boolean(state.transparencyGrid), run: () => core.setChrome({ transparencyGrid: !core.getState().transparencyGrid }) },
    {
      id: "cycleGuideOverlay",
      label: `Composition overlay (${state.guideOverlay ?? "none"})`,
      run: () => {
        const modes: GuideOverlayMode[] = ["none", "thirds", "golden", "diagonal", "crosshair", "spiral", "polar", "isometric", "print-trim"];
        const cur = core.getState().guideOverlay;
        const next = modes[(modes.indexOf(cur) + 1) % modes.length]!;
        core.setChrome({ guideOverlay: next, notice: next === "none" ? "Composition overlay off." : `Composition overlay: ${next}.` });
      },
    },
    {
      id: "cycleRulerUnit",
      label: `Ruler unit (${state.rulerUnit ?? "px"})`,
      run: () => {
        const units: RulerUnit[] = ["px", "in", "cm", "mm"];
        const cur = core.getState().rulerUnit;
        const next = units[(units.indexOf(cur) + 1) % units.length]!;
        core.setChrome({ rulerUnit: next, notice: `Ruler unit: ${next}` });
      },
    },
    {
      id: "cycleColorVision",
      label: `Colour vision preview (${state.colorVision ?? "none"})`,
      run: () => {
        const modes: ColorVisionMode[] = ["none", "protanopia", "deuteranopia", "tritanopia", "achromatopsia"];
        const cur = core.getState().colorVision;
        const next = modes[(modes.indexOf(cur) + 1) % modes.length]!;
        core.setChrome({ colorVision: next, notice: next === "none" ? "Normal colour vision restored." : `Simulating ${next}.` });
      },
    },
    { id: "safeAreaReels", label: "Add Reels / TikTok safe guides", run: () => host.applyGuidePreset?.("reels") },
    { id: "safeAreaShorts", label: "Add YouTube Shorts safe guides", run: () => host.applyGuidePreset?.("shorts") },
    { id: "safeAreaBleed", label: "Add 3 mm print bleed guides", run: () => host.applyGuidePreset?.("bleed-3mm") },
    { id: "insertBackdropIso", label: "Isometric mesh backdrop", run: () => void insertPatternBackdrop(core, "isometric") },
    { id: "insertBackdropRadar", label: "Polar radar backdrop", run: () => void insertPatternBackdrop(core, "radar") },
    { id: "insertBackdropHalftone", label: "Halftone dots backdrop", run: () => void insertPatternBackdrop(core, "halftone-dots") },
    { id: "insertBackdropStripes", label: "Bauhaus stripes backdrop", run: () => void insertPatternBackdrop(core, "bauhaus-stripes") },
    { id: "insertBackdropConfetti", label: "Vector confetti backdrop", run: () => void insertPatternBackdrop(core, "confetti") },
    { id: "insertStatCard", label: "KPI stat card", run: () => void insertStatCard(core) },
    { id: "insertFlowchart", label: "Flowchart step card", run: () => void insertFlowchartNode(core, "process") },
    { id: "insertProgressRing", label: "Progress ring widget", run: () => void insertDiagramWidget(core, "progress-ring", 72) },
    { id: "insertCalendar", label: "Calendar month table", run: () => { const d = new Date(); void insertCalendarGrid(core, d.getFullYear(), d.getMonth() + 1); } },
    { id: "insertTypographyScale", label: "Typography scale stack", run: () => void insertTypographyScale(core, 1.333, 24) },
    { id: "insertInvoiceTable", label: "Invoice preset table", run: () => void insertStructuredTable(core, "invoice") },
    { id: "insertWordCloud", label: "Word cloud…", run: () => host.wordCloud?.() },
    { id: "importSvg", label: "Import SVG path…", run: () => host.importSvg?.() },
    { id: "insertCollageSplit", label: "5-panel collage grid", run: () => void insertSplitCollage(core, "5-mosaic") },
    { id: "insertMeshBg", label: "Radial mesh backdrop", run: () => void insertMeshBackground(core) },
    { id: "insertMoodboard", label: "Moodboard swatch strip", run: () => void insertMoodboardSwatches(core, ["#1D1D1F", "#12A594", "#F59E0B", "#E5484D", "#0071E3"]) },
    { id: "insertPosterSwiss", label: "Insert Swiss poster starter", run: () => void insertPosterComposition(core, "swiss-grid") },
    { id: "purgeUnusedAssets", label: "Purge unused assets", disabled: () => reasonOf(planPurgeUnusedAssets(doc, state.mode)), run: () => void runPlan(core, planPurgeUnusedAssets(core.doc, core.mode)) },
    { id: "flipThemeLightDark", label: "Flip light / dark palette", disabled: () => reasonOf(planFlipLightDarkTheme(doc, state.mode)), run: () => void runPlan(core, planFlipLightDarkTheme(core.doc, core.mode)) },
    { id: "fixAllContrast", label: "Fix all text contrast", disabled: () => reasonOf(planFixAllContrastIssues(doc, state.mode)), run: () => void runPlan(core, planFixAllContrastIssues(core.doc, core.mode)) },
    { id: "fillMissingAltText", label: "Suggest missing alt text", disabled: () => reasonOf(planSuggestMissingAltText(doc, state.mode)), run: () => void runPlan(core, planSuggestMissingAltText(core.doc, core.mode)) },
    { id: "distributeCentersX", label: "Distribute centers horizontally", disabled: () => reasonOf(planDistributeCenters(doc, selection, "x", state.mode)), run: () => void runPlan(core, planDistributeCenters(core.doc, core.getState().selection, "x", core.mode)) },
    { id: "distributeCentersY", label: "Distribute centers vertically", disabled: () => reasonOf(planDistributeCenters(doc, selection, "y", state.mode)), run: () => void runPlan(core, planDistributeCenters(core.doc, core.getState().selection, "y", core.mode)) },
    { id: "swapLayerContents", label: "Swap layer contents", disabled: () => reasonOf(planSwapContents(doc, selection, state.mode)), run: () => void runPlan(core, planSwapContents(core.doc, core.getState().selection, core.mode)) },
    { id: "masonryArrange", label: "Arrange into masonry columns", disabled: () => reasonOf(planMasonryArrange(doc, selection, 2, 16, state.mode)), run: () => void runPlan(core, planMasonryArrange(core.doc, core.getState().selection, 2, 16, core.mode)) },
    { id: "fitToArtboardContain", label: "Fit selection to page", disabled: () => reasonOf(planFitToArtboard(doc, selection, "contain", state.mode)), run: () => void runPlan(core, planFitToArtboard(core.doc, core.getState().selection, "contain", core.mode)) },
    { id: "mirrorAcrossX", label: "Mirror across canvas center", disabled: () => reasonOf(planMirrorAcrossCanvas(doc, selection, "x", state.mode)), run: () => void runPlan(core, planMirrorAcrossCanvas(core.doc, core.getState().selection, "x", core.mode)) },
    { id: "subdividePath", label: "Subdivide vector path segments", disabled: () => reasonOf(planSubdividePath(doc, selection, state.mode)), run: () => void runPlan(core, planSubdividePath(core.doc, core.getState().selection, core.mode)) },
    { id: "calligraphyRibbon", label: "Convert path to calligraphy ribbon", disabled: () => reasonOf(planPathToCalligraphyRibbon(doc, selection, state.mode, 12)), run: () => void runPlan(core, planPathToCalligraphyRibbon(core.doc, core.getState().selection, core.mode, 12)) },
    { id: "punchOut", label: "Punch shape out of stack", disabled: selection.length >= 2 ? undefined : "Select at least 2 shapes.", run: () => void punchSelectionOut(core) },
    { id: "dropCap", label: "Create editorial drop cap", disabled: () => reasonOf(planDropCapStyle(doc, selection, state.mode)), run: () => void runPlan(core, planDropCapStyle(core.doc, core.getState().selection, core.mode)) },
    { id: "splitText2Cols", label: "Split text into 2 columns", disabled: () => reasonOf(planSplitTextColumns(doc, selection, 2, 24, state.mode)), run: () => void runPlan(core, planSplitTextColumns(core.doc, core.getState().selection, 2, 24, core.mode)) },
    { id: "toggleSplitCompare", label: "Split compare (Before / After)", checked: Boolean(host.splitCompare), run: () => host.toggleSplitCompare?.() },
    { id: "fitTextBox", label: "Fit box to text", disabled: () => reasonOf(planFitTextBox(doc, selection.length === 1 ? selection[0] : undefined, host.measure, state.mode)), run: () => void runPlan(core, planFitTextBox(core.doc, core.getState().selection[0], host.measure, core.mode)) },
    { id: "syncTextStyle", label: "Sync text role across page", disabled: () => reasonOf(planSyncTextStyle(doc, selection.length === 1 ? selection[0] : undefined, "role", state.mode)), run: () => void runPlan(core, planSyncTextStyle(core.doc, core.getState().selection[0], "role", core.mode)) },
    { id: "snapTypeScale", label: "Snap fonts to modular scale", disabled: () => reasonOf(planSnapTypographyScale(doc, 16, 1.25, state.mode)), run: () => void runPlan(core, planSnapTypographyScale(core.doc, 16, 1.25, core.mode)) },
    { id: "dataMerge", label: "Data merge ({{tokens}})…", run: () => host.dataMerge?.() },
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
    { id: "openStudioHub", label: "Studio Hub and 25 Starter Kits…", run: () => host.openStudioHub?.() },
    { id: "insertBentoGrid", label: "Bento grid layout", run: () => void insertBentoGrid(core, "editorial") },
    { id: "insertIsoCube", label: "Isometric vector cube", run: () => void insertIsometricCube(core) },
    { id: "insertEditorialStack", label: "Editorial headline stack", run: () => void insertEditorialStack(core) },
    { id: "insertSparklineCard", label: "KPI sparkline card", run: () => void insertSparklineCard(core) },
    { id: "autoNameLayers", label: "Auto-name generic layers", disabled: () => reasonOf(planAutoNameLayers(doc, state.mode)), run: () => void runPlan(core, planAutoNameLayers(core.doc, core.mode)) },
    { id: "sortLayersY", label: "Sort layers top to bottom", disabled: () => reasonOf(planSortRootLayers(doc, "y", state.mode)), run: () => void runPlan(core, planSortRootLayers(core.doc, "y", core.mode)) },
    { id: "revealAllLayers", label: "Reveal all hidden layers", disabled: () => reasonOf(planRevealAllLayers(doc, state.mode)), run: () => void runPlan(core, planRevealAllLayers(core.doc, core.mode)) },
    { id: "unlockAllLayers", label: "Unlock all layers", disabled: () => reasonOf(planUnlockAllLayers(doc, state.mode)), run: () => void runPlan(core, planUnlockAllLayers(core.doc, core.mode)) },
    { id: "isolateSelection", label: "Isolate selected layers", disabled: () => reasonOf(planIsolateSelection(doc, selection, state.mode)), run: () => void runPlan(core, planIsolateSelection(core.doc, core.getState().selection, core.mode)) },
    { id: "pixelPerfectSnap", label: "Snap selection to whole pixels", disabled: () => reasonOf(planPixelPerfectSnap(doc, selection, state.mode)), run: () => void runPlan(core, planPixelPerfectSnap(core.doc, core.getState().selection, core.mode)) },
    { id: "pushOverlaps", label: "Push overlapping layers apart", disabled: () => reasonOf(planPushOverlaps(doc, selection, 16, state.mode)), run: () => void runPlan(core, planPushOverlaps(core.doc, core.getState().selection, 16, core.mode)) },
    { id: "consolidateColors", label: "Consolidate near-identical colours", disabled: () => reasonOf(planConsolidateSimilarColors(doc, 10, state.mode)), run: () => void runPlan(core, planConsolidateSimilarColors(core.doc, 10, core.mode)) },
    { id: "swapFillStroke", label: "Swap fill and stroke colours", disabled: () => reasonOf(planSwapFillStroke(doc, selection, state.mode)), run: () => void runPlan(core, planSwapFillStroke(core.doc, core.getState().selection, core.mode)) },
    { id: "flipLightDark", label: "Flip canvas light / dark palette", disabled: () => reasonOf(planFlipLightDarkTheme(doc, state.mode)), run: () => void runPlan(core, planFlipLightDarkTheme(core.doc, core.mode)) },
    ...SELECT_KIND.map(([id, label, kind]): DraftAction => ({
      id,
      label,
      disabled: () => (selectByLayerKind(doc, kind).length === 0 ? "This page has none." : undefined),
      run: () => core.select(selectByLayerKind(core.doc, kind)),
    })),
    ...PLANS.map(([id, label, plan]): DraftAction => ({
      id,
      label,
      disabled: () => reasonOf(plan(doc, selection, state.mode)),
      run: () => void runPlan(core, plan(core.doc, core.getState().selection, core.mode)),
    })),
    { id: "guidesAroundSelection", label: "Add guides around selection", disabled: needsSelection, run: () => host.addGuides?.(guidesFromSelection(core.doc, core.getState().selection)) },
    { id: "insertWatermark", label: "Draft watermark", run: () => void insertDraftWatermark(core) },
    { id: "openBeginnerGuide", label: "Beginner guide: What, why & how…", run: () => host.openBeginnerGuide?.() },
  ];
  return Object.fromEntries(list.map((a) => [a.id, lazily(a)])) as Record<ActionId, Action>;
}

type Layout = readonly (ActionId | "separator")[];

export const MENUS = {
  file: ["newDesign", "open", "makeCopy", "separator", "rename", "moveToFolder", "designInfo", "versionHistory", "share", "resizeDesign", "separator", "save", "download", "exportJson", "importJson", "separator", "auditDesign", "purgeUnusedAssets"],
  edit: ["undo", "redo", "separator", "cut", "copy", "paste", "copyStyle", "pasteStyle", "duplicate", "stepRepeat", "delete", "separator", "selectAll", "selectInvert", "selectLocked", "selectHidden", "selectOverlapping", "selectSameFill", "selectSameStroke", "selectSameFont", "selectSameType", "group", "ungroup", "separator", "findReplace", "replaceColor", "replaceFont", "auditDesign", "commandPalette"],
  insert: ["openStudioHub", "separator", "insertChart", "insertTable", "insertInvoiceTable", "insertBlob", "insertVector", "insertIsoCube", "insertQr", "insertBarcode", "importSvg", "separator", "insertBentoGrid", "insertSparklineCard", "insertEditorialStack", "insertStatCard", "insertFlowchart", "insertProgressRing", "insertCalendar", "insertTypographyScale", "insertWordCloud", "separator", "insertCollageSplit", "insertMeshBg", "insertMoodboard", "insertBackdropIso", "insertBackdropRadar", "insertBackdropHalftone", "insertBackdropStripes", "insertBackdropConfetti"],
  text: ["insertEditorialStack", "separator", "splitLetters", "splitWords", "splitLines", "separator", "dropCap", "splitText2Cols", "fitTextBox", "syncTextStyle", "snapTypeScale", "dataMerge"],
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
    "distributeCentersX",
    "distributeCentersY",
    "arrangeCircle",
    "tidyGrid",
    "masonryArrange",
    "matchWidth",
    "matchHeight",
    "matchBoth",
    "separator",
    "flipHorizontal",
    "flipVertical",
    "mirrorAcrossX",
    "fitToArtboardContain",
    "swapPositions",
    "swapSizes",
    "swapLayerContents",
    "connectLayers",
    "resetTransform",
    "separator",
    "union",
    "subtract",
    "punchOut",
    "intersect",
    "exclude",
    "outlineStroke",
    "offsetPath",
    "roundCorners",
    "simplifyPath",
    "reversePath",
    "roughenPath",
    "subdividePath",
    "calligraphyRibbon",
    "concentricRings",
    "smoothAnchors",
    "simplifyAnchors",
    "copyShapeSvg",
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
    "cycleRulerUnit",
    "toggleGuides",
    "toggleGrid",
    "togglePixelGrid",
    "toggleTransparencyGrid",
    "toggleLayoutGrid",
    "cycleGuideOverlay",
    "cycleColorVision",
    "toggleWireframe",
    "toggleSplitCompare",
    "separator",
    "toggleSnapObjects",
    "toggleSnapGuides",
    "toggleSafeArea",
    "toggleMargins",
    "safeAreaReels",
    "safeAreaShorts",
    "safeAreaBleed",
    "clearGuides",
    "separator",
    "fullscreen",
    "present",
    "togglePanels",
    "separator",
    "preferences",
  ],
  help: ["openBeginnerGuide", "shortcuts", "openStudioHub"],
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
  canvas: ["paste", "selectAll", "separator", "insertChart", "insertTable", "insertBlob", "insertVector", "insertQr", "insertBarcode", "separator", "insertPosterSwiss"],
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
