"use client";

import {
  alignSelection,
  apply,
  applyCommand,
  applyFontPairing,
  ARTBOARD_PRESET_GROUPS,
  balanceTextLines,
  beautifyFractions,
  beginnerGuideForSelection,
  checkPolicy,
  cleanTypographyPunctuation,
  computeSubjectFocusCrop,
  computeTopAlignedCrop,
  computeVisualBalance,
  contrastRatio,
  ELEVATION_LEVELS,
  FONT_PAIRINGS,
  FX_PRESETS,
  fxPresetMeta,
  generateHarmony,
  generateHookHeadlines,
  insertBentoGrid,
  insertEditorialStack,
  insertMoodboardSwatches,
  insertPageScaffold,
  insertPhotoGalleryStrip,
  insertPosterComposition,
  insertSparklineCard,
  METALLIC_CONIC_PRESETS,
  newNodeId,
  nextSampleCopy,
  nodeCssSnippet,
  pathMetrics,
  placePhoto,
  planAutoClipFrame,
  planConcentricRings,
  planCreateReflection,
  planDirectionalStagger,
  planDistributeCenters,
  planDominoCascade,
  planDropCapStyle,
  planFitTextBox,
  planFitToArtboard,
  planFlattenGradientFill,
  planFlipLightDarkTheme,
  planFlowWrapSelection,
  planFrameAspect,
  planFrameMaskPreset,
  planHandDrawnJitter,
  planIsometricTransform,
  planMasonryArrange,
  planMatrixDuplicate,
  planMergeTextNodes,
  planMirrorPath,
  planPixelPerfectSnap,
  planPushOverlaps,
  planQuantizeGradientAngles,
  planReflectiveClone,
  planSlicePhotoGrid,
  planSnapSelectionTo12ColGrid,
  planSplitParagraphs,
  planSwapFillStroke,
  planSyncFiltersFromKey,
  planTightenDisplayTracking,
  planVerticalStacker,
  planWrapWithPaddingBox,
  textReadabilityReport,
  transformDevCase,
  planOffsetArray,
  planPathToCalligraphyRibbon,
  planReplacePhoto,
  planResetAllStyles,
  planResetFilters,
  planResetTransform,
  planRoughenPath,
  planScallopBorder,
  planSetGroupLayout,
  planSetSpacing,
  planSimplifyAnchors,
  planSliceImageCarousel,
  planSmoothAllAnchors,
  planSplitTextColumns,
  planStaggerAnimation,
  planStaircaseArrange,
  planSubdividePath,
  planSwapContents,
  planSwapPositions,
  planSwapSizes,
  planSyncTextStyle,
  planTrimTextHeight,
  planWrapPolaroid,
  removePhoto,
  rotation,
  runPlan,
  suggestContrastColor,
  swapArtboardOrientation,
  textStatistics,
  traceRasterToSvgPath,
  updateFx,
  wcagGrade,
  zoomPhoto,
  type AlignEdge,
  type Command,
  type EditorCore,
  type EditorState,
  type FrameMaskPreset,
  type HarmonyKind,
  type ImageState,
  type PosterStarterKind,
  type SampleCategory,
} from "@vash/engine";
import { defaultLayerFx, FONT_FAMILIES, LIMITS, type AutoLayout, type BlendMode, type FrameNode, type FxKind, type GroupNode, type Node, type NodeId, type ShapeNode, type StrokeArrow, type StrokeDash, type StrokeJoin, type TextCase, type TextDecoration, type TextList, type TextNode, type TextureKind } from "@vash/schema";
import {
  AlignCenter,
  AlignCenterHorizontal,
  AlignCenterVertical,
  AlignEndHorizontal,
  AlignEndVertical,
  AlignHorizontalSpaceBetween,
  AlignJustify,
  AlignLeft,
  AlignRight,
  AlignStartHorizontal,
  AlignStartVertical,
  AlignVerticalSpaceBetween,
  ArrowDown,
  ArrowLeftRight,
  ArrowUpDown,
  ArrowUp,
  BringToFront,
  FlipHorizontal2,
  FlipVertical2,
  Lock,
  RotateCw,
  SendToBack,
  SquareRoundCorner,
  SquaresExclude,
  SquaresIntersect,
  SquaresSubtract,
  SquaresUnite,
  Strikethrough,
  Underline,
} from "lucide-react";
import { useMemo, useRef, useState, type ReactNode } from "react";
import { Button } from "@/frontend/components/ui/button";
import { UPLOAD_TYPES } from "@/frontend/lib/api";
import { backgroundCommand, imageFill } from "@/frontend/lib/background-image";
import { designColors } from "@/frontend/lib/design-colors";
import { fitNote, textLayout } from "@/frontend/lib/text-fit";
import { ApplyBrandKit } from "./apply-brand-kit";
import { DocColorsContext } from "./color-picker";
import { ColorField, NumberField, Row, Section, Segmented, SelectField, Slider, Switch } from "./fields";
import { FiltersSection } from "./filters-section";
import { actionTitle, type Action, type ActionId } from "./editor-actions";
import { uploadAll } from "./photo-actions";
import { AnimationSection } from "./animation-section";
import { RotateRow } from "./arrange-section";
import { CameraSection } from "./camera-section";
import { ClipSection } from "./clip-section";
import { CutoutBox } from "./cutout-box";
import { SceneSection } from "./scene-section";
import { FillField } from "./fill-field";
import { FONT_FACES } from "./font-faces";
import { IconButton } from "./icon-button";
import { AltTextSection } from "./alt-text-section";
import { CustomFontControls } from "./custom-font-section";
import { ShadowSection } from "./shadow-section";
import { EffectsSection, TextFillSection } from "./effects-section";
import { ChartSection, MaskSection } from "./chart-section";
import { LayoutGridSection } from "./layout-grid-section";
import { SavedComponentsSection, SavedStylesSection } from "./saved-styles-section";
import { TableSection } from "./table-section";
import { changeCase, presetPatch, TEXT_PRESETS, type Case } from "./text-tools";
import { ChevronDown, ChevronRight, HelpCircle, Lightbulb, X } from "lucide-react";
import { setBeginnerHints, useBeginnerHints } from "@/frontend/lib/beginner-hints";
import { TextEffectsSection } from "./text-effects-section";

const TYPE_LABEL: Record<Node["type"], string> = { frame: "Photo frame", text: "Text", shape: "Shape", sticker: "Sticker", group: "Group", chart: "Chart", table: "Table" };

/**
 * Applies a change as one undo step. Colour pickers send a stream of previews (`final` false) then one
 * final value; those run as a single transaction, like a drag on the canvas.
 */
export function changer(core: EditorCore) {
  return (cmd: Command, final = true) => {
    if (final && !core.history.inTransaction) return void core.dispatch(cmd);
    if (!core.history.inTransaction) core.beginTransaction();
    core.preview(cmd);
    if (final) core.commitTransaction();
  };
}

/** Nearest weight a family ships, so switching fonts never asks for a face that doesn't exist. */
function nearestWeight(family: string, weight: number): number {
  const weights = FONT_FACES[family]?.weights ?? [400];
  return weights.reduce((best, w) => (Math.abs(w - weight) < Math.abs(best - weight) ? w : best), weights[0]!);
}

const WEIGHT_NAMES: Record<number, string> = { 100: "Thin", 200: "Extra light", 300: "Light", 400: "Regular", 500: "Medium", 600: "Semibold", 700: "Bold", 800: "Extra bold", 900: "Black" };

type Actions = Record<ActionId, Action>;

/** Icon buttons for the arrange actions, in rows by kind. Each one shows why it is off, or its name and shortcut, as its tooltip. */
export const ARRANGE_ROWS: readonly { name: string; buttons: readonly { id: ActionId; icon: ReactNode }[] }[] = [
  {
    name: "Align",
    buttons: [
      { id: "alignLeft", icon: <AlignStartVertical aria-hidden /> },
      { id: "alignCenter", icon: <AlignCenterVertical aria-hidden /> },
      { id: "alignRight", icon: <AlignEndVertical aria-hidden /> },
      { id: "alignTop", icon: <AlignStartHorizontal aria-hidden /> },
      { id: "alignMiddle", icon: <AlignCenterHorizontal aria-hidden /> },
      { id: "alignBottom", icon: <AlignEndHorizontal aria-hidden /> },
    ],
  },
  {
    name: "Distribute and flip",
    buttons: [
      { id: "distributeHorizontal", icon: <AlignHorizontalSpaceBetween aria-hidden /> },
      { id: "distributeVertical", icon: <AlignVerticalSpaceBetween aria-hidden /> },
      { id: "flipHorizontal", icon: <FlipHorizontal2 aria-hidden /> },
      { id: "flipVertical", icon: <FlipVertical2 aria-hidden /> },
    ],
  },
  {
    name: "Combine shapes",
    buttons: [
      { id: "union", icon: <SquaresUnite aria-hidden /> },
      { id: "subtract", icon: <SquaresSubtract aria-hidden /> },
      { id: "intersect", icon: <SquaresIntersect aria-hidden /> },
      { id: "exclude", icon: <SquaresExclude aria-hidden /> },
    ],
  },
  {
    name: "Order",
    buttons: [
      { id: "bringForward", icon: <ArrowUp aria-hidden /> },
      { id: "bringToFront", icon: <BringToFront aria-hidden /> },
      { id: "sendBackward", icon: <ArrowDown aria-hidden /> },
      { id: "sendToBack", icon: <SendToBack aria-hidden /> },
    ],
  },
];

const ALIGN_EDGE_BY_ACTION: Partial<Record<ActionId, AlignEdge>> = {
  alignLeft: "left",
  alignCenter: "center",
  alignRight: "right",
  alignTop: "top",
  alignMiddle: "middle",
  alignBottom: "bottom",
};

function ArrangeSection({ actions, mac, state, core }: { actions: Actions; mac: boolean; state: EditorState; core: EditorCore }) {
  const [alignKey, setAlignKey] = useState(false);
  const [gapPx, setGapPx] = useState(16);
  return (
    <Section title="Arrange">
      <div className="flex flex-col gap-1">
        {/* Combining needs two or more shapes, so its row only shows for a multiple selection. */}
        {ARRANGE_ROWS.filter((row) => row.name !== "Combine shapes" || state.selection.length > 1).map((row) => (
          <div key={row.name} role="group" aria-label={row.name} className="flex gap-1">
            {row.buttons.map(({ id, icon }) => {
              const a = actions[id];
              const edge = ALIGN_EDGE_BY_ACTION[id];
              const useKey = alignKey && state.selection.length > 1 && edge !== undefined;
              return (
                <IconButton
                  key={id}
                  label={useKey ? `${a.label} to key object` : a.label}
                  title={useKey ? `${a.label} to first selected layer` : actionTitle(a, mac)}
                  onClick={useKey ? () => void alignSelection(core, edge, "key") : a.run}
                  unavailable={a.disabled}
                >
                  {icon}
                </IconButton>
              );
            })}
          </div>
        ))}
        {state.selection.length > 1 && (
          <Row label="Align to key object">
            <Switch label="Align to first selected layer" checked={alignKey} onChange={setAlignKey} />
          </Row>
        )}
        {state.selection.length === 2 && (
          <div className="grid grid-cols-2 gap-1.5 pt-1">
            <Button variant="secondary" size="sm" onClick={() => runPlan(core, planSwapPositions(core.doc, state.selection, core.mode))}>
              Swap positions
            </Button>
            <Button variant="secondary" size="sm" onClick={() => runPlan(core, planSwapSizes(core.doc, state.selection, core.mode))}>
              Swap sizes
            </Button>
          </div>
        )}
        {state.selection.length >= 2 && (
          <div className="grid grid-cols-[1fr_auto_auto] items-center gap-1.5 pt-1">
            <NumberField label="Gap" name="Spacing gap in pixels" value={gapPx} min={-100} max={500} onCommit={setGapPx} />
            <Button variant="secondary" size="sm" onClick={() => runPlan(core, planSetSpacing(core.doc, state.selection, core.mode, "x", gapPx))}>
              Space H
            </Button>
            <Button variant="secondary" size="sm" onClick={() => runPlan(core, planSetSpacing(core.doc, state.selection, core.mode, "y", gapPx))}>
              Space V
            </Button>
          </div>
        )}
        {state.selection.length >= 2 && (
          <div className="grid grid-cols-3 gap-1.5 pt-1">
            <Button variant="secondary" size="sm" onClick={() => runPlan(core, planDistributeCenters(core.doc, state.selection, "x", core.mode))}>
              Centers H
            </Button>
            <Button variant="secondary" size="sm" onClick={() => runPlan(core, planDistributeCenters(core.doc, state.selection, "y", core.mode))}>
              Centers V
            </Button>
            <Button variant="secondary" size="sm" disabled={state.selection.length !== 2} onClick={() => runPlan(core, planSwapContents(core.doc, state.selection, core.mode))}>
              Swap data
            </Button>
            <Button variant="secondary" size="sm" onClick={() => runPlan(core, planMasonryArrange(core.doc, state.selection, 2, 16, core.mode))}>
              Masonry
            </Button>
            <Button variant="secondary" size="sm" onClick={() => runPlan(core, planStaircaseArrange(core.doc, state.selection, 24, 24, core.mode))}>
              Staircase
            </Button>
            <Button variant="secondary" size="sm" onClick={() => runPlan(core, planAutoClipFrame(core.doc, state.selection, core.mode))}>
              Clip mask
            </Button>
          </div>
        )}
        <div className="flex flex-wrap items-center justify-between gap-1 pt-0.5">
          <RotateRow state={state} core={core} />
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => runPlan(core, planResetAllStyles(core.doc, state.selection, core.mode))}
              className="h-7 rounded-lg px-2 text-[11px] font-medium text-muted hover:bg-field hover:text-text"
            >
              Clear FX
            </button>
            <button
              type="button"
              onClick={() => runPlan(core, planResetTransform(core.doc, state.selection, core.mode))}
              className="h-7 rounded-lg px-2 text-[11px] font-medium text-muted hover:bg-field hover:text-text"
            >
              Reset all
            </button>
          </div>
        </div>
      </div>
    </Section>
  );
}

/**
 * `actions` feeds the Arrange buttons; a host without them (the filters lab) shows the panel without that section.
 * `image` reads a loaded photo, for Auto enhance and Remove background.
 */
export function PropertiesPanel({
  state,
  core,
  actions,
  mac = false,
  image,
  getPlayheadMs,
}: {
  state: EditorState;
  core: EditorCore;
  actions?: Actions;
  mac?: boolean;
  image?: (assetId: string) => ImageState;
  getPlayheadMs?: () => number;
}) {
  const colors = useMemo(() => designColors(state.doc, 16), [state.doc]);
  return (
    <DocColorsContext value={colors}>
      <div className="flex flex-col gap-4">
        <BeginnerHintCard doc={state.doc} selection={state.selection} onOpenGuide={() => actions?.openBeginnerGuide?.run()} />
        <PanelBody state={state} core={core} actions={actions} mac={mac} image={image} getPlayheadMs={getPlayheadMs} />
      </div>
    </DocColorsContext>
  );
}

function BeginnerHintCard({ doc, selection, onOpenGuide }: { doc: EditorState["doc"]; selection: readonly NodeId[]; onOpenGuide: () => void }) {
  const hintsOn = useBeginnerHints();
  const [stepsOpen, setStepsOpen] = useState(false);
  if (!hintsOn) {
    return (
      <div className="flex items-center justify-between gap-2 rounded-xl bg-field px-2.5 py-1.5 text-[11px]">
        <button type="button" onClick={() => setBeginnerHints(true)} className="flex items-center gap-1.5 font-medium text-muted hover:text-text">
          <Lightbulb aria-hidden className="size-3.5" />
          Show beginner hints
        </button>
        <button type="button" onClick={onOpenGuide} className="font-medium text-text underline">
          Full guide
        </button>
      </div>
    );
  }
  const topic = beginnerGuideForSelection(doc, selection);
  return (
    <div className="flex flex-col gap-1.5 rounded-xl border-[.5px] border-line bg-bg2 p-2.5 text-[11px]">
      <div className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-1 font-semibold text-text">
          <Lightbulb aria-hidden className="size-3.5 text-muted" />
          {topic.title}
        </span>
        <div className="flex items-center gap-1">
          <button type="button" onClick={onOpenGuide} className="flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[10px] font-medium text-muted hover:bg-field hover:text-text">
            <HelpCircle aria-hidden className="size-3" />
            Guide
          </button>
          <button
            type="button"
            aria-label="Hide beginner hints"
            onClick={() => setBeginnerHints(false)}
            className="grid size-5 place-items-center rounded text-muted hover:bg-field hover:text-text"
          >
            <X aria-hidden className="size-3" />
          </button>
        </div>
      </div>
      <p className="leading-snug text-text"><strong className="font-semibold">What:</strong> {topic.what}</p>
      <p className="leading-snug text-muted"><strong className="font-semibold text-text">Why:</strong> {topic.why}</p>
      <button
        type="button"
        onClick={() => setStepsOpen((s) => !s)}
        aria-expanded={stepsOpen}
        className="flex items-center gap-1 self-start text-[11px] font-medium text-text hover:underline"
      >
        {stepsOpen ? <ChevronDown aria-hidden className="size-3" /> : <ChevronRight aria-hidden className="size-3" />}
        How to edit (3 easy steps)
      </button>
      {stepsOpen && (
        <ol className="flex flex-col gap-1 border-t-[.5px] border-line pt-1.5 text-[11px] text-muted">
          {topic.how.map((step, i) => (
            <li key={i}>{i + 1}. {step}</li>
          ))}
        </ol>
      )}
    </div>
  );
}

function PanelBody({
  state,
  core,
  actions,
  mac,
  image,
  getPlayheadMs,
}: {
  state: EditorState;
  core: EditorCore;
  actions?: Actions;
  mac: boolean;
  image?: (assetId: string) => ImageState;
  getPlayheadMs?: () => number;
}) {
  const { doc, selection, mode } = state;
  const change = changer(core);
  const allowed = (cmd: Command) => checkPolicy(doc, cmd, mode).ok;

  if (selection.length > 1) {
    const selectedNodes = selection.map((sid) => doc.nodes[sid]).filter((x): x is Node => Boolean(x));
    const avgOpacity = selectedNodes.length > 0 ? selectedNodes.reduce((s, n) => s + n.opacity, 0) / selectedNodes.length : 1;
    const sharedBlend = selectedNodes[0]?.blend ?? "normal";
    return (
      <div className="flex flex-col gap-3.5">
        <p className="text-muted">{selection.length} layers selected. Edit shared appearance below, or select one layer for full options.</p>
        <Section title="Shared appearance">
          <Slider
            label="Opacity"
            value={avgOpacity}
            min={0}
            max={1}
            step={0.01}
            onChange={(opacity, final) =>
              change(
                {
                  type: "batch",
                  commands: selection.map((sid) => ({ type: "update", id: sid, patch: { opacity } })),
                },
                final,
              )
            }
          />
          <Row label="Blend">
            <div className="w-[144px]">
              <SelectField
                name="Batch blend mode"
                value={sharedBlend}
                onChange={(blend) =>
                  change({
                    type: "batch",
                    commands: selection.map((sid) => ({ type: "update", id: sid, patch: { blend: blend as BlendMode } })),
                  })
                }
              >
                {BLEND_GROUPS.flatMap((g) =>
                  g.options.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  )),
                )}
              </SelectField>
            </div>
          </Row>
        </Section>
        {doc.video && (
          <Section title="Stagger animation">
            <p className="text-[12px] text-muted">Cascade entrance delays across the selected layers.</p>
            <div className="flex flex-wrap gap-1.5">
              {[100, 150, 250].map((ms) => (
                <Button
                  key={ms}
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    const cmd = planStaggerAnimation(doc, selection, ms);
                    if (cmd) core.dispatch(cmd);
                  }}
                >
                  Stagger {ms} ms
                </Button>
              ))}
              {(["forward", "reverse", "center-out"] as const).map((dir) => (
                <Button
                  key={dir}
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    const cmd = planDirectionalStagger(doc, selection, dir, 120);
                    if (cmd) core.dispatch(cmd);
                  }}
                >
                  {dir}
                </Button>
              ))}
            </div>
          </Section>
        )}
        {actions && <ArrangeSection actions={actions} mac={mac} state={state} core={core} />}
        <Section title="Studio batch tools" collapsible defaultOpen={false}>
          <div className="grid grid-cols-2 gap-1.5">
            <Button variant="secondary" size="sm" onClick={() => runPlan(core, planPushOverlaps(doc, selection, 16, mode))}>
              Push overlaps
            </Button>
            <Button variant="secondary" size="sm" onClick={() => runPlan(core, planFlowWrapSelection(doc, selection, doc.artboard.width * 0.85, 16, 16, mode))}>
              Flow wrap
            </Button>
            <Button variant="secondary" size="sm" onClick={() => runPlan(core, planVerticalStacker(doc, selection, 16, "center", mode))}>
              Stack center
            </Button>
            <Button variant="secondary" size="sm" onClick={() => runPlan(core, planSnapSelectionTo12ColGrid(doc, selection, 20, 48, mode))}>
              12-col snap
            </Button>
            <Button variant="secondary" size="sm" onClick={() => runPlan(core, planReflectiveClone(doc, selection, "x", mode))}>
              Mirror clone
            </Button>
            <Button variant="secondary" size="sm" onClick={() => runPlan(core, planPixelPerfectSnap(doc, selection, mode))}>
              Pixel snap
            </Button>
            <Button variant="secondary" size="sm" onClick={() => runPlan(core, planMergeTextNodes(doc, selection, mode))}>
              Merge text
            </Button>
            <Button variant="secondary" size="sm" onClick={() => runPlan(core, planSyncFiltersFromKey(doc, selection, mode))}>
              Sync filters
            </Button>
            {doc.video && (
              <Button variant="secondary" size="sm" onClick={() => runPlan(core, planDominoCascade(doc, selection, 90, "slide-up", mode))}>
                Domino stagger
              </Button>
            )}
          </div>
        </Section>
      </div>
    );
  }

  const node = selection.length === 1 ? doc.nodes[selection[0]!] : undefined;
  if (!node) {
    const art = doc.artboard;
    const resizable = allowed({ type: "artboard", patch: { width: art.width } });
    if (doc.video) {
      return (
        <div className="flex flex-col gap-3.5">
          <SceneSection doc={doc} core={core} />
          {doc.video.scenes[doc.video.current] && (
            <OpticalFxSection doc={doc} targetId={doc.video.scenes[doc.video.current]!.id} label="Scene effect" core={core} />
          )}
          <Section title="Scene background">
            <FillField name="Scene background" value={art.background} onChange={(background, final) => change({ type: "artboard", patch: { background } }, final)} />
          </Section>
          <LayoutGridSection doc={doc} disabled={mode === "design" && !allowed({ type: "artboard", patch: { layoutGrid: art.layoutGrid ?? null } })} change={(patch, final) => change({ type: "artboard", patch }, final)} />
          <Section title="Video">
            <p className="text-muted tabular-nums">
              {art.width} × {art.height} pixels
            </p>
          </Section>
        </div>
      );
    }
    return (
      <div className="flex flex-col gap-3.5">
        <Section title="Design">
          <div className="grid grid-cols-2 gap-2">
            <NumberField label="W" name="Design width" value={art.width} min={LIMITS.artboardMin} max={LIMITS.artboardMax} disabled={!resizable} onCommit={(width) => change({ type: "artboard", patch: { width } })} />
            <NumberField label="H" name="Design height" value={art.height} min={LIMITS.artboardMin} max={LIMITS.artboardMax} disabled={!resizable} onCommit={(height) => change({ type: "artboard", patch: { height } })} />
          </div>
          {resizable && (
            <div className="grid grid-cols-2 gap-1.5">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  const flipped = swapArtboardOrientation(doc);
                  core.history.reset(flipped);
                  core.dispatch({ type: "meta", patch: { ...flipped.meta } });
                }}
              >
                Flip W / H
              </Button>
              <Button variant="secondary" size="sm" onClick={() => runPlan(core, planFlipLightDarkTheme(doc, mode))}>
                Flip theme
              </Button>
            </div>
          )}
          {resizable && (
            <SelectField
              name="Canvas size preset"
              value=""
              onChange={(val) => {
                const [w, h] = val.split("x").map(Number);
                if (w && h) change({ type: "artboard", patch: { width: w, height: h } });
              }}
            >
              <option value="">Size presets...</option>
              {ARTBOARD_PRESET_GROUPS.flatMap((g) =>
                g.items.map((it) => (
                  <option key={it.label} value={`${it.width}x${it.height}`}>
                    {g.group}: {it.label} ({it.width}x{it.height})
                  </option>
                )),
              )}
            </SelectField>
          )}
          {!resizable && <p className="text-[12px] text-muted">The template sets this design&apos;s size.</p>}
        </Section>
        <BackgroundSection core={core} doc={doc} change={change} />
        <ColorHarmonySection core={core} doc={doc} change={change} />
        <LayoutGridSection doc={doc} disabled={!allowed({ type: "artboard", patch: { layoutGrid: art.layoutGrid ?? null } })} change={(patch, final) => change({ type: "artboard", patch }, final)} />
        <Section title="Font pairings" collapsible defaultOpen={false}>
          <div className="grid grid-cols-2 gap-1.5">
            {FONT_PAIRINGS.map((p) => (
              <Button key={p.id} variant="secondary" size="sm" onClick={() => runPlan(core, applyFontPairing(doc, p.id, mode))}>
                {p.label}
              </Button>
            ))}
          </div>
        </Section>
        <Section title="Poster starters" collapsible defaultOpen={false}>
          <div className="grid grid-cols-2 gap-1.5">
            {(
              [
                ["swiss-grid", "Swiss grid"],
                ["bauhaus-blocks", "Bauhaus"],
                ["concentric-orbit", "Orbit rings"],
                ["editorial-split", "Editorial"],
              ] as const
            ).map(([kind, label]) => (
              <Button key={kind} variant="secondary" size="sm" onClick={() => insertPosterComposition(core, kind as PosterStarterKind)}>
                {label}
              </Button>
            ))}
          </div>
        </Section>
        <Section title="Bento & canvas studio" collapsible defaultOpen={false}>
          <div className="rounded-lg bg-field px-2.5 py-1.5 text-[11px] text-muted">
            Visual balance score: {computeVisualBalance(doc).score}/100
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            <Button variant="secondary" size="sm" onClick={() => insertBentoGrid(core, "editorial")}>
              Bento editorial
            </Button>
            <Button variant="secondary" size="sm" onClick={() => insertBentoGrid(core, "metrics")}>
              Bento metrics
            </Button>
            <Button variant="secondary" size="sm" onClick={() => insertPageScaffold(core, "two-col")}>
              2-col scaffold
            </Button>
            <Button variant="secondary" size="sm" onClick={() => insertEditorialStack(core)}>
              Editorial stack
            </Button>
            <Button variant="secondary" size="sm" onClick={() => insertSparklineCard(core)}>
              Sparkline KPI
            </Button>
            <Button variant="secondary" size="sm" onClick={() => actions?.openStudioHub?.run()}>
              Studio Hub...
            </Button>
          </div>
        </Section>
        <ApplyBrandKit core={core} mode={mode} />
      </div>
    );
  }

  const id = node.id;
  const update = (patch: Record<string, unknown>, final = true) => change({ type: "update", id, patch } as Command, final);
  const locked = mode === "design" && node.lock === "locked";
  const layoutLocked = mode === "design" && node.lock !== "free";
  const t = node.transform;
  const reset = planResetFilters(doc, [id], mode);

  // X/Y are the top-left of the layer's unrotated box, as in most design tools; the document stores its centre.
  const w = node.width * t.scaleX;
  const h = node.height * t.scaleY;
  const resize = (dim: "width" | "height", size: number) => {
    // Keep the top-left corner in place: move the centre by half the change, along the layer's rotation.
    const dw = dim === "width" ? (size - node.width) * t.scaleX : 0;
    const dh = dim === "height" ? (size - node.height) * t.scaleY : 0;
    const shift = apply(rotation(t.rotation), { x: dw / 2, y: dh / 2 });
    update({ [dim]: size, transform: { ...t, x: t.x + shift.x, y: t.y + shift.y } });
  };

  return (
    <div className="flex flex-col gap-3.5">
      <div className="flex items-center justify-between gap-2">
        <span className="truncate text-[14px] font-semibold">{TYPE_LABEL[node.type]}</span>
        {node.lock !== "free" && (
          <span className="flex flex-none items-center gap-1 rounded-md bg-field px-2 py-0.5 text-[12px] text-muted">
            <Lock aria-hidden className="size-3" />
            {node.lock === "locked" ? "Locked" : "Content only"}
          </span>
        )}
      </div>

      {locked && (
        <div className="flex flex-col gap-2 rounded-lg bg-bg2 p-3 text-[12px] text-muted">
          This layer is locked, so it can&apos;t be changed. Unlock it to edit.
          <Button variant="secondary" size="sm" onClick={() => update({ lock: "free" })}>
            Unlock layer
          </Button>
        </div>
      )}

      {node.type === "text" && (
        <TextSection
          node={node}
          core={core}
          disabled={locked}
          update={update}
          artboard={doc.artboard}
          pageBg={doc.artboard.background.type === "solid" ? doc.artboard.background.color : doc.artboard.background.type === "linear" ? (doc.artboard.background.stops[0]?.color ?? "#FFFFFF") : "#FFFFFF"}
          authoring={mode === "template"}
        />
      )}
      {node.type === "text" && (
        <TextEffectsSection
          node={node}
          page={doc.artboard.background.type === "linear" ? (doc.artboard.background.stops[0]?.color ?? null) : doc.artboard.background.type === "solid" ? doc.artboard.background.color : null}
          disabled={locked}
          update={update}
        />
      )}
      {node.type === "text" && <TextFillSection node={node} disabled={locked} update={update} />}
      {node.type === "chart" && <ChartSection node={node} core={core} disabled={locked} update={update} />}
      {node.type === "table" && <TableSection node={node} core={core} disabled={locked} update={update} />}
      {node.type === "group" && node.mask && <MaskSection core={core} id={node.id} disabled={locked} />}
      {node.type === "group" && !node.mask && <GroupLayoutSection core={core} node={node} disabled={layoutLocked} />}
      {node.type === "shape" && <ShapeSection core={core} node={node} disabled={locked} update={update} />}
      {node.type === "frame" && <PhotoSection node={node} disabled={locked} layoutLocked={layoutLocked} doc={doc} change={change} core={core} image={image} />}
      {node.type === "frame" && (
        <FiltersSection
          node={node}
          disabled={locked}
          update={update}
          image={image}
          core={core}
          compareOriginal={state.compareOriginal}
          resetReason={reset.ok ? null : reset.reason}
          onReset={() => runPlan(core, planResetFilters(core.doc, [id], core.mode))}
        />
      )}

      {actions && <ArrangeSection actions={actions} mac={mac} state={state} core={core} />}

      <Section title="Position & size">
        <div className="grid grid-cols-2 gap-2">
          <NumberField label="X" name="X position" value={t.x - w / 2} disabled={layoutLocked} onCommit={(x) => update({ transform: { ...t, x: x + w / 2 } })} />
          <NumberField label="Y" name="Y position" value={t.y - h / 2} disabled={layoutLocked} onCommit={(y) => update({ transform: { ...t, y: y + h / 2 } })} />
          <NumberField label="W" name="Width" value={node.width} min={1} max={LIMITS.coordinate} disabled={layoutLocked || node.type === "group"} onCommit={(v) => resize("width", v)} />
          <NumberField label="H" name="Height" value={node.height} min={1} max={LIMITS.coordinate} disabled={layoutLocked || node.type === "group"} onCommit={(v) => resize("height", v)} />
          <NumberField
            label={<RotateCw aria-hidden className="size-3" />}
            name="Rotation in degrees"
            value={t.rotation}
            suffix="°"
            digits={1}
            disabled={layoutLocked}
            onCommit={(r) => update({ transform: { ...t, rotation: ((((r + 180) % 360) + 360) % 360) - 180 } })}
          />
          <NumberField label="◐" name="Opacity in percent" value={node.opacity * 100} min={0} max={100} suffix="%" disabled={locked} onCommit={(o) => update({ opacity: o / 100 })} />
          <NumberField
            label="Skew X"
            name="Skew X in degrees"
            value={t.skewX ?? 0}
            min={-LIMITS.skewMax}
            max={LIMITS.skewMax}
            suffix="°"
            digits={1}
            disabled={layoutLocked}
            onCommit={(skewX) => update({ transform: { ...t, skewX } })}
          />
          <NumberField
            label="Skew Y"
            name="Skew Y in degrees"
            value={t.skewY ?? 0}
            min={-LIMITS.skewMax}
            max={LIMITS.skewMax}
            suffix="°"
            digits={1}
            disabled={layoutLocked}
            onCommit={(skewY) => update({ transform: { ...t, skewY } })}
          />
        </div>
        <Row label="Blend">
          <div className="w-[150px]">
            <SelectField name="Blend mode" value={node.blend ?? "normal"} disabled={locked} onChange={(blend) => update({ blend: blend as BlendMode })}>
              {BLEND_GROUPS.flatMap((g) =>
                g.options.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                )),
              )}
            </SelectField>
          </div>
        </Row>
        <div className="grid grid-cols-3 gap-1">
          <Button variant="secondary" size="sm" disabled={layoutLocked} onClick={() => runPlan(core, planFitToArtboard(doc, [node.id], "contain", mode))}>
            Fit page
          </Button>
          <Button variant="secondary" size="sm" disabled={layoutLocked} onClick={() => runPlan(core, planFitToArtboard(doc, [node.id], "cover", mode))}>
            Fill page
          </Button>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              const css = nodeCssSnippet(node);
              void navigator.clipboard?.writeText(css).catch(() => {});
              core.setChrome({ notice: "Copied CSS box snippet." });
            }}
          >
            Copy CSS
          </Button>
        </div>
      </Section>

      <ShadowSection node={node} disabled={locked} update={update} />
      <EffectsSection node={node} disabled={locked} update={update} />
      <SavedStylesSection node={node} core={core} disabled={locked} />
      <SavedComponentsSection node={node} core={core} />
      {node.type !== "text" && <AltTextSection key={id} node={node} disabled={locked} update={update} />}

      {mode === "design" && !locked && (
        <Row label="Lock layer">
          <Switch label="Lock layer" checked={node.lock !== "free"} onChange={(on) => update({ lock: on ? "locked" : "free" })} />
        </Row>
      )}
      <ClipSection state={state} core={core} getPlayheadMs={getPlayheadMs} />
      <CameraSection state={state} core={core} />
      <AnimationSection state={state} core={core} getPlayheadMs={getPlayheadMs} layoutLocked={layoutLocked} />
      {doc.video && <OpticalFxSection doc={doc} targetId={node.id} label="Layer effect" core={core} disabled={locked} />}
    </div>
  );
}

type Update = (patch: Record<string, unknown>, final?: boolean) => void;

const ALIGN = [
  { value: "left", label: "Align left", icon: <AlignLeft aria-hidden /> },
  { value: "center", label: "Align centre", icon: <AlignCenter aria-hidden /> },
  { value: "right", label: "Align right", icon: <AlignRight aria-hidden /> },
  { value: "justify", label: "Justify", icon: <AlignJustify aria-hidden /> },
] as const;

const CASES: readonly { value: Case; label: string; name: string }[] = [
  { value: "upper", label: "AA", name: "Uppercase" },
  { value: "title", label: "Aa", name: "Title case" },
  { value: "sentence", label: "Ab.", name: "Sentence case" },
  { value: "lower", label: "aa", name: "Lowercase" },
];

const TRANSFORM_CASES: readonly { value: TextCase; label: string }[] = [
  { value: "none", label: "As typed" },
  { value: "uppercase", label: "AA" },
  { value: "lowercase", label: "aa" },
  { value: "capitalize", label: "Aa" },
];

const DECORATIONS: readonly { value: TextDecoration; label: string; icon?: ReactNode }[] = [
  { value: "none", label: "None" },
  { value: "underline", label: "Underline", icon: <Underline aria-hidden className="size-3.5" /> },
  { value: "strike", label: "Strikethrough", icon: <Strikethrough aria-hidden className="size-3.5" /> },
];

const SAMPLE_CATEGORIES: readonly { value: SampleCategory; label: string }[] = [
  { value: "headline", label: "Headline" },
  { value: "tagline", label: "Tagline" },
  { value: "price", label: "Price tag" },
  { value: "date", label: "Event date" },
  { value: "cta", label: "Button CTA" },
  { value: "bio", label: "Short bio" },
];

function TextSection({
  core,
  node,
  disabled,
  update,
  artboard,
  pageBg,
  authoring,
}: {
  node: TextNode;
  disabled: boolean;
  update: Update;
  artboard: { width: number; height: number };
  pageBg: string;
  /** Author Mode: the character limit is the author's to set. */
  authoring: boolean;
  core: EditorCore;
}) {
  const [sampleCat, setSampleCat] = useState<SampleCategory>("headline");
  const [hookIdx, setHookIdx] = useState(0);
  const limit = node.maxChars ?? LIMITS.textChars;
  const note = useMemo(() => fitNote(node, textLayout(node)), [node]);
  const face = FONT_FACES[node.font.family] ?? { weights: [400], italic: false };
  const contrastBg = node.highlight?.color ?? pageBg;
  const ratio = contrastRatio(node.color, contrastBg);
  const grade = wcagGrade(ratio, node.size >= 24);
  const setFont = (patch: Partial<TextNode["font"]>) => {
    const font = { ...node.font, ...patch };
    font.weight = nearestWeight(font.family, font.weight);
    if (font.style === "italic" && !FONT_FACES[font.family]?.italic) font.style = "normal";
    update({ font });
  };

  return (
    <Section title="Text">
      <div role="group" aria-label="Text styles" className="grid grid-cols-3 gap-1.5">
        {TEXT_PRESETS.map((p) => (
          <button
            key={p.name}
            type="button"
            disabled={disabled}
            onClick={() => update(presetPatch(p, artboard))}
            style={{ fontFamily: `"${p.family}"`, fontWeight: p.weight, fontStyle: p.style ?? "normal" }}
            className="h-8 truncate rounded-lg bg-field px-1.5 text-[12px] transition hover:bg-line active:scale-[.97] disabled:opacity-45"
          >
            {p.name}
          </button>
        ))}
      </div>
      <SelectField name="Font" searchable value={node.font.family} disabled={disabled} onChange={(family) => setFont({ family, assetId: undefined })} style={{ fontFamily: `"${node.font.family}"` }}>
        {node.font.assetId && <option value={node.font.family}>{node.font.family}</option>}
        {FONT_FAMILIES.map((f) => (
          <option key={f} value={f} style={{ fontFamily: `"${f}"` }}>
            {f}
          </option>
        ))}
      </SelectField>
      <CustomFontControls core={core} node={node} disabled={disabled} update={update} />
      <div className="grid grid-cols-[1fr_auto] gap-2">
        <SelectField name="Weight" value={String(node.font.weight)} disabled={disabled || face.weights.length < 2} onChange={(v) => setFont({ weight: Number(v) })}>
          {face.weights.map((wt) => (
            <option key={wt} value={wt}>
              {WEIGHT_NAMES[wt] ?? wt}
            </option>
          ))}
        </SelectField>
        <Segmented
          name="Style"
          value={node.font.style}
          disabled={disabled || !face.italic}
          options={[
            { value: "normal", label: "Regular" },
            { value: "italic", label: "Italic" },
          ]}
          onChange={(style) => setFont({ style })}
        />
      </div>
      <div className="grid grid-cols-2 gap-2">
        <NumberField label="Aa" name="Font size" value={node.size} min={LIMITS.fontSizeMin} max={LIMITS.fontSizeMax} digits={1} disabled={disabled} onCommit={(size) => update({ size })} />
        <ColorField name="Text" value={node.color} disabled={disabled} onChange={(color, final) => update({ color }, final)} />
      </div>
      <Segmented name="Alignment" value={node.align} options={ALIGN} disabled={disabled} onChange={(align) => update({ align })} />
      <div className="grid grid-cols-2 gap-2">
        <NumberField label={<ArrowUpDown aria-hidden className="size-3" />} name="Line height" value={node.lineHeight} min={0.5} max={5} step={0.05} digits={2} disabled={disabled} onCommit={(lineHeight) => update({ lineHeight })} />
        <NumberField label={<ArrowLeftRight aria-hidden className="size-3" />} name="Letter spacing" value={node.letterSpacing} min={-100} max={500} step={0.5} digits={1} disabled={disabled} onCommit={(letterSpacing) => update({ letterSpacing })} />
        <NumberField label="Para" name="Paragraph spacing" value={node.paraGap ?? 0} min={0} max={LIMITS.paraGapMax} step={2} suffix="px" disabled={disabled} onCommit={(paraGap) => update({ paraGap })} />
        <div className="flex items-center justify-end gap-2">
          <span className="text-[12px] text-muted">Small caps</span>
          <Switch label="Small caps" checked={Boolean(node.smallCaps)} disabled={disabled} onChange={(smallCaps) => update({ smallCaps })} />
        </div>
      </div>
      <Row label="Case">
        <div role="group" aria-label="Change case" className="flex gap-1">
          {CASES.map((c) => (
            <button
              key={c.value}
              type="button"
              aria-label={c.name}
              title={c.name}
              disabled={disabled}
              onClick={() => update({ content: changeCase(node.content, c.value).slice(0, limit) })}
              className="h-7 w-9 rounded-md bg-field text-[12px] font-semibold transition hover:bg-line active:scale-95 disabled:opacity-45"
            >
              {c.label}
            </button>
          ))}
        </div>
      </Row>
      <Segmented name="Display case" value={node.transformCase ?? "none"} options={TRANSFORM_CASES} disabled={disabled} onChange={(transformCase) => update({ transformCase })} />
      <Row label="Decoration">
        <Segmented name="Text decoration" value={node.decoration ?? "none"} options={DECORATIONS} disabled={disabled} onChange={(decoration) => update({ decoration })} />
      </Row>
      <Row label="List markers">
        <Segmented
          name="List style"
          value={node.list ?? "none"}
          options={[
            { value: "none", label: "Off" },
            { value: "bullet", label: "Bullet" },
            { value: "number", label: "1." },
            { value: "check", label: "Check" },
          ] satisfies { value: TextList; label: string }[]}
          disabled={disabled}
          onChange={(list) => update({ list })}
        />
      </Row>
      {(() => {
        const stats = textStatistics(node.content);
        return (
          <p className="text-[11px] text-muted tabular-nums">
            {stats.words} words · {stats.chars} chars · ~{stats.readingSec}s read
          </p>
        );
      })()}
      <div className="flex items-center justify-between gap-2 rounded-lg bg-bg2 px-2.5 py-1.5 text-[12px]">
        <span className="text-muted">
          Contrast <strong className="font-semibold text-text tabular-nums">{ratio.toFixed(1)}:1</strong> ({grade})
        </span>
        {grade === "Fail" && (
          <Button variant="secondary" size="sm" disabled={disabled} onClick={() => update({ color: suggestContrastColor(node.color, contrastBg) })}>
            Fix contrast
          </Button>
        )}
      </div>
      <div className="grid grid-cols-[1fr_auto] items-center gap-1.5">
        <SelectField name="Sample copy category" value={sampleCat} disabled={disabled} onChange={(v) => setSampleCat(v as SampleCategory)}>
          {SAMPLE_CATEGORIES.map((c) => (
            <option key={c.value} value={c.value}>
              {c.label}
            </option>
          ))}
        </SelectField>
        <Button variant="secondary" size="sm" disabled={disabled} onClick={() => update({ content: nextSampleCopy(sampleCat, node.content).slice(0, limit) })}>
          Fill copy
        </Button>
      </div>
      <div className="grid grid-cols-2 gap-1.5">
        <Button
          variant="secondary"
          size="sm"
          disabled={disabled}
          onClick={() => runPlan(core, planFitTextBox(core.doc, node.id, (t, f, s) => t.length * s * 0.56, core.mode))}
          title="Snap box width and height to fit text"
        >
          Fit box
        </Button>
        <Button
          variant="secondary"
          size="sm"
          disabled={disabled}
          onClick={() => runPlan(core, planSyncTextStyle(core.doc, node.id, "role", core.mode))}
          title="Sync font and colour to similar heading or body layers"
        >
          Sync role
        </Button>
        <Button
          variant="secondary"
          size="sm"
          disabled={disabled}
          onClick={() => {
            const hooks = generateHookHeadlines(node.content.split(/\s+/).slice(0, 3).join(" ") || "Your Product");
            update({ content: hooks[hookIdx % hooks.length]!.slice(0, limit) });
            setHookIdx((i) => i + 1);
          }}
          title="Try a direct headline hook format"
        >
          Try hook
        </Button>
        <Button variant="secondary" size="sm" disabled={disabled} onClick={() => update({ content: cleanTypographyPunctuation(node.content).slice(0, limit) })}>
          Smart quotes
        </Button>
        <Button variant="secondary" size="sm" disabled={disabled} onClick={() => update({ content: balanceTextLines(node.content).slice(0, limit) })}>
          Balance lines
        </Button>
        <Button variant="secondary" size="sm" disabled={disabled} onClick={() => runPlan(core, planDropCapStyle(core.doc, [node.id], core.mode))}>
          Drop cap
        </Button>
        <Button variant="secondary" size="sm" disabled={disabled} onClick={() => runPlan(core, planSplitTextColumns(core.doc, [node.id], 2, 24, core.mode))}>
          2 Columns
        </Button>
        <Button variant="secondary" size="sm" disabled={disabled} onClick={() => runPlan(core, planTrimTextHeight(core.doc, [node.id], (t, _f, s) => t.length * s * 0.56, core.mode))}>
          Trim height
        </Button>
      </div>
      {authoring ? (
        <Row label="Character limit">
          <div className="flex items-center gap-2">
            {node.maxChars !== null && (
              <div className="w-[76px]">
                <NumberField label="#" name="Character limit" value={node.maxChars} min={1} max={LIMITS.textChars} disabled={disabled} onCommit={(maxChars) => update({ maxChars, content: node.content.slice(0, maxChars) })} />
              </div>
            )}
            <Switch
              label="Limit characters"
              checked={node.maxChars !== null}
              disabled={disabled}
              onChange={(on) => update({ maxChars: on ? Math.max(node.content.length, 1) : null })}
            />
          </div>
        </Row>
      ) : (
        node.maxChars !== null && (
          <p className="text-[12px] text-muted">
            {node.content.length} of {node.maxChars} characters. The template sets this limit.
          </p>
        )
      )}
      <Row label="Shrink text to fit">
        <Switch label="Shrink text to fit" checked={node.fit === "shrink"} disabled={disabled} onChange={(on) => update({ fit: on ? "shrink" : "none" })} />
      </Row>
      {/* Always mounted: screen readers announce text that changes inside a live region that already exists. */}
      <p aria-live="polite" className={note?.tone === "warn" ? "text-[12px] text-[var(--warn)]" : "text-[12px] text-muted"}>
        {note?.text}
      </p>
      <div className="flex flex-col gap-1.5 border-t border-line pt-2.5">
        <div className="flex items-center justify-between text-[11px]">
          <span className="font-medium text-muted">Typography studio</span>
          <span className="rounded bg-field px-1.5 py-0.5 text-[10px] text-muted">
            {textReadabilityReport(node.content).grade}
          </span>
        </div>
        <div className="grid grid-cols-3 gap-1">
          {(["snake", "kebab", "camel"] as const).map((k) => (
            <button
              key={k}
              type="button"
              disabled={disabled}
              onClick={() => update({ content: transformDevCase(node.content, k) })}
              className="h-6 rounded-md bg-field px-1.5 text-[11px] font-medium hover:bg-line disabled:opacity-45"
            >
              {k}
            </button>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-1.5">
          <Button variant="secondary" size="sm" disabled={disabled} onClick={() => update({ content: beautifyFractions(node.content) })}>
            Fractions (½)
          </Button>
          <Button variant="secondary" size="sm" disabled={disabled} onClick={() => runPlan(core, planTightenDisplayTracking(core.doc, [node.id], core.mode))}>
            Optical track
          </Button>
          <Button variant="secondary" size="sm" disabled={disabled} onClick={() => runPlan(core, planSplitParagraphs(core.doc, [node.id], 12, core.mode))}>
            Split paras
          </Button>
        </div>
      </div>
    </Section>
  );
}

const BORDER_STYLES: readonly { value: StrokeDash; label: string }[] = [
  { value: "solid", label: "Solid" },
  { value: "dashed", label: "Dashed" },
  { value: "dotted", label: "Dotted" },
  { value: "long-dash", label: "Long dash" },
  { value: "dash-dot", label: "Dash-dot" },
  { value: "morse", label: "Morse / Stamp" },
];

const STROKE_ARROWS: readonly { value: StrokeArrow; label: string }[] = [
  { value: "none", label: "None" },
  { value: "arrow", label: "Open arrow" },
  { value: "triangle", label: "Filled arrow" },
  { value: "dot", label: "Dot" },
  { value: "diamond", label: "Diamond" },
];

/** Listed in the order design tools group them: darken, lighten, contrast, compare, then colour components. */
const BLEND_GROUPS: readonly { label: string; options: readonly { value: BlendMode; label: string }[] }[] = [
  { label: "Basic", options: [{ value: "normal", label: "Normal" }] },
  {
    label: "Darken",
    options: [
      { value: "darken", label: "Darken" },
      { value: "multiply", label: "Multiply" },
      { value: "color-burn", label: "Colour burn" },
    ],
  },
  {
    label: "Lighten",
    options: [
      { value: "lighten", label: "Lighten" },
      { value: "screen", label: "Screen" },
      { value: "color-dodge", label: "Colour dodge" },
    ],
  },
  {
    label: "Contrast",
    options: [
      { value: "overlay", label: "Overlay" },
      { value: "soft-light", label: "Soft light" },
      { value: "hard-light", label: "Hard light" },
    ],
  },
  {
    label: "Compare",
    options: [
      { value: "difference", label: "Difference" },
      { value: "exclusion", label: "Exclusion" },
    ],
  },
  {
    label: "Colour",
    options: [
      { value: "hue", label: "Hue" },
      { value: "saturation", label: "Saturation" },
      { value: "color", label: "Colour" },
      { value: "luminosity", label: "Luminosity" },
    ],
  },
];

const TEXTURES: readonly { value: TextureKind; label: string }[] = [
  { value: "grain", label: "Grain" },
  { value: "halftone", label: "Halftone dots" },
  { value: "paper", label: "Paper fibre" },
  { value: "scanlines", label: "Scanlines" },
  { value: "linen", label: "Linen weave" },
  { value: "stipple", label: "Stipple ink" },
  { value: "contour", label: "Contour waves" },
  { value: "wood", label: "Woodgrain" },
  { value: "terrazzo", label: "Terrazzo chips" },
  { value: "noise-heavy", label: "Heavy noise" },
];

const CORNER_LABELS = ["TL", "TR", "BR", "BL"] as const;

/** Shared uniform vs per-corner [TL, TR, BR, BL] corner radius inputs for rectangle shapes and photo frames. */
function RectCornerControls({
  cornerRadius,
  corners,
  disabled,
  onChange,
}: {
  cornerRadius: number;
  corners?: readonly [number, number, number, number];
  disabled: boolean;
  onChange: (cornerRadius: number, corners: [number, number, number, number] | undefined) => void;
}) {
  const split = corners !== undefined;
  const tuple: [number, number, number, number] = corners ? [...corners] as [number, number, number, number] : [cornerRadius, cornerRadius, cornerRadius, cornerRadius];
  return (
    <div className="flex flex-col gap-2">
      <div className="grid grid-cols-[1fr_auto] items-center gap-2">
        <NumberField
          label={<SquareRoundCorner aria-hidden className="size-3" />}
          name="Corner radius"
          value={cornerRadius}
          min={0}
          max={LIMITS.coordinate}
          disabled={disabled}
          onCommit={(r) => onChange(r, split ? [r, r, r, r] : undefined)}
        />
        <button
          type="button"
          disabled={disabled}
          aria-pressed={split}
          onClick={() => onChange(cornerRadius, split ? undefined : [cornerRadius, cornerRadius, cornerRadius, cornerRadius])}
          className="h-7 rounded-md bg-field px-2 text-[11px] font-medium text-muted transition hover:bg-line hover:text-text disabled:opacity-45 aria-pressed:bg-text aria-pressed:text-bg"
        >
          Per corner
        </button>
      </div>
      {split && (
        <div className="grid grid-cols-2 gap-2">
          {CORNER_LABELS.map((label, i) => (
            <NumberField
              key={label}
              label={label}
              name={`${label} corner radius`}
              value={tuple[i]!}
              min={0}
              max={LIMITS.coordinate}
              disabled={disabled}
              onCommit={(v) => {
                const next = [...tuple] as [number, number, number, number];
                next[i] = v;
                onChange(next[0], next);
              }}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function ShapeSection({ core, node, disabled, update }: { core: EditorCore; node: ShapeNode; disabled: boolean; update: Update }) {
  const g = node.geometry;
  const st = node.stroke;
  return (
    <Section title="Shape">
      <Row label="Fill">
        {node.fill ? (
          <button type="button" disabled={disabled} onClick={() => update({ fill: null })} className="px-1 text-[13px] text-muted hover:text-text disabled:opacity-45">
            Remove
          </button>
        ) : (
          <button type="button" disabled={disabled} onClick={() => update({ fill: { type: "solid", color: "#D9D9D9" } })} className="text-[13px] font-medium hover:underline disabled:opacity-45">
            Add fill
          </button>
        )}
      </Row>
      {node.fill && <FillField name="Fill" value={node.fill} disabled={disabled} onChange={(fill, final) => update({ fill }, final)} />}
      <Row label="Stroke">
        {node.stroke ? (
          <div className="flex w-[150px] items-center gap-1">
            <ColorField name="Stroke" value={node.stroke.color} disabled={disabled} onChange={(color, final) => update({ stroke: { ...node.stroke!, color } }, final)} />
          </div>
        ) : (
          <button type="button" disabled={disabled} onClick={() => update({ stroke: { color: "#1D1D1F", width: 2 } })} className="text-[13px] font-medium hover:underline disabled:opacity-45">
            Add stroke
          </button>
        )}
      </Row>
      {node.stroke && (
        <div className="grid grid-cols-[1fr_auto] items-center gap-2">
          <NumberField label="W" name="Stroke width" value={node.stroke.width} min={0} max={LIMITS.strokeWidthMax} step={0.5} digits={1} disabled={disabled} onCommit={(width) => update({ stroke: { ...node.stroke!, width } })} />
          <button type="button" disabled={disabled} onClick={() => update({ stroke: null })} className="px-1 text-[13px] text-muted hover:text-text disabled:opacity-45">
            Remove
          </button>
        </div>
      )}
      {st && (
        <>
          <Row label="Border style">
            <SelectField name="Border style" value={st.dash ?? "solid"} disabled={disabled} onChange={(dash) => update({ stroke: { ...st, dash: dash as StrokeDash } })}>
              {BORDER_STYLES.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </SelectField>
          </Row>
          {g.kind === "path" && (
            <div className="grid grid-cols-2 gap-2">
              <SelectField
                name="Start marker"
                value={st.startArrow ?? "none"}
                disabled={disabled}
                onChange={(v) => update({ stroke: { ...st, startArrow: v as StrokeArrow } })}
              >
                {STROKE_ARROWS.map((a) => (
                  <option key={a.value} value={a.value}>
                    Start: {a.label}
                  </option>
                ))}
              </SelectField>
              <SelectField
                name="End marker"
                value={st.endArrow ?? "none"}
                disabled={disabled}
                onChange={(v) => update({ stroke: { ...st, endArrow: v as StrokeArrow } })}
              >
                {STROKE_ARROWS.map((a) => (
                  <option key={a.value} value={a.value}>
                    End: {a.label}
                  </option>
                ))}
              </SelectField>
            </div>
          )}
          <Row label="Round ends">
            <Switch label="Round ends and corners" checked={st.cap === "round"} disabled={disabled} onChange={(round) => update({ stroke: { ...st, cap: round ? "round" : "butt" } })} />
          </Row>
          <Row label="Corner join">
            <SelectField name="Stroke join" value={st.join ?? "miter"} disabled={disabled} onChange={(v) => update({ stroke: { ...st, join: v as StrokeJoin } })}>
              <option value="miter">Miter (sharp)</option>
              <option value="round">Round</option>
              <option value="bevel">Bevel</option>
            </SelectField>
          </Row>
          {st.dash && st.dash !== "solid" && (
            <Slider
              label="Dash offset"
              value={st.dashOffset ?? 0}
              min={0}
              max={100}
              step={1}
              readout={(v) => `${Math.round(v)} px`}
              disabled={disabled}
              onChange={(dashOffset, final) => update({ stroke: { ...st, dashOffset } }, final)}
            />
          )}
        </>
      )}
      {(() => {
        const m = pathMetrics(node);
        return (
          <p className="text-[11px] text-muted tabular-nums">
            Perimeter {m.perimeter} px · Area {m.area} px² · {m.pointCount} pts
          </p>
        );
      })()}
      <div className="grid grid-cols-2 gap-1.5 pt-1">
        <Button variant="secondary" size="sm" disabled={disabled} onClick={() => runPlan(core, planRoughenPath(core.doc, [node.id], core.mode))}>
          Roughen edges
        </Button>
        <Button variant="secondary" size="sm" disabled={disabled} onClick={() => runPlan(core, planConcentricRings(core.doc, [node.id], core.mode))}>
          Concentric rings
        </Button>
        <Button variant="secondary" size="sm" disabled={disabled} onClick={() => runPlan(core, planOffsetArray(core.doc, [node.id], 3, 18, core.mode))}>
          Offset array
        </Button>
        {g.kind === "path" && (
          <>
            <Button variant="secondary" size="sm" disabled={disabled} onClick={() => runPlan(core, planSmoothAllAnchors(core.doc, node.id, core.mode))}>
              Smooth curves
            </Button>
            <Button variant="secondary" size="sm" disabled={disabled} onClick={() => runPlan(core, planSimplifyAnchors(core.doc, node.id, core.mode))}>
              Simplify points
            </Button>
            <Button variant="secondary" size="sm" disabled={disabled} onClick={() => runPlan(core, planSubdividePath(core.doc, [node.id], core.mode))}>
              Subdivide
            </Button>
            <Button variant="secondary" size="sm" disabled={disabled} onClick={() => runPlan(core, planMirrorPath(core.doc, [node.id], "x", core.mode))}>
              Mirror path X
            </Button>
            <Button variant="secondary" size="sm" disabled={disabled} onClick={() => runPlan(core, planPathToCalligraphyRibbon(core.doc, [node.id], core.mode, 12))}>
              Taper ribbon
            </Button>
          </>
        )}
      </div>
      <Row label="Texture">
        {node.texture ? (
          <button type="button" disabled={disabled} onClick={() => update({ texture: null })} className="px-1 text-[13px] text-muted hover:text-text disabled:opacity-45">
            Remove
          </button>
        ) : (
          <button type="button" disabled={disabled} onClick={() => update({ texture: { kind: "grain", color: "#1C1C1E", scale: 1 } })} className="text-[13px] font-medium hover:underline disabled:opacity-45">
            Add texture
          </button>
        )}
      </Row>
      {node.texture && (
        <>
          <Row label="Texture type">
            <SelectField name="Texture" value={node.texture.kind} disabled={disabled} onChange={(kind) => update({ texture: { ...node.texture!, kind: kind as TextureKind } })}>
              {TEXTURES.map((t) => (
                <option key={t.value} value={t.value}>
                  {t.label}
                </option>
              ))}
            </SelectField>
          </Row>
          <div className="grid grid-cols-[1fr_auto] items-center gap-2">
            <NumberField
              label="↔"
              name="Texture size in percent"
              value={node.texture.scale * 100}
              min={LIMITS.textureScaleMin * 100}
              max={LIMITS.textureScaleMax * 100}
              step={10}
              suffix="%"
              disabled={disabled}
              onCommit={(size) => update({ texture: { ...node.texture!, scale: size / 100 } })}
            />
            <div className="w-[110px]">
              <ColorField name="Texture colour" value={node.texture.color} disabled={disabled} onChange={(color, final) => update({ texture: { ...node.texture!, color } }, final)} />
            </div>
          </div>
        </>
      )}
      {g.kind === "rect" && (
        <RectCornerControls
          cornerRadius={g.cornerRadius}
          corners={g.corners}
          disabled={disabled}
          onChange={(cornerRadius, corners) => update({ geometry: corners ? { kind: "rect", cornerRadius, corners } : { kind: "rect", cornerRadius } })}
        />
      )}
      <div className="flex flex-col gap-1.5 border-t border-line pt-2.5">
        <span className="text-[11px] font-medium text-muted">Vector & gradient studio</span>
        <div className="grid grid-cols-2 gap-1.5">
          <Button variant="secondary" size="sm" disabled={disabled} onClick={() => runPlan(core, planSwapFillStroke(core.doc, [node.id], core.mode))}>
            Swap fill/stroke
          </Button>
          <Button variant="secondary" size="sm" disabled={disabled} onClick={() => runPlan(core, planWrapWithPaddingBox(core.doc, [node.id], 18, core.mode))}>
            Wrap card
          </Button>
          <Button variant="secondary" size="sm" disabled={disabled} onClick={() => runPlan(core, planHandDrawnJitter(core.doc, [node.id], 0.015, core.mode))}>
            Hand jitter
          </Button>
          <Button variant="secondary" size="sm" disabled={disabled} onClick={() => runPlan(core, planMatrixDuplicate(core.doc, [node.id], 2, 2, 16, 16, core.mode))}>
            2x2 Matrix
          </Button>
          <Button variant="secondary" size="sm" disabled={disabled} onClick={() => runPlan(core, planQuantizeGradientAngles(core.doc, [node.id], core.mode))}>
            Snap grad 45°
          </Button>
          <Button variant="secondary" size="sm" disabled={disabled} onClick={() => runPlan(core, planFlattenGradientFill(core.doc, [node.id], core.mode))}>
            Flatten grad
          </Button>
        </div>
        <div className="grid grid-cols-3 gap-1">
          {METALLIC_CONIC_PRESETS.map((m) => (
            <button
              key={m.id}
              type="button"
              disabled={disabled}
              onClick={() => update({ fill: m.fill })}
              className="h-6 rounded-md bg-field px-1.5 text-[10px] font-medium hover:bg-line disabled:opacity-45"
            >
              {m.label}
            </button>
          ))}
        </div>
        <div className="grid grid-cols-5 gap-1">
          {ELEVATION_LEVELS.map((el) => (
            <button
              key={el.level}
              type="button"
              disabled={disabled}
              onClick={() => update({ shadow: el.shadow })}
              className="h-6 rounded-md bg-field text-[10px] font-medium hover:bg-line disabled:opacity-45"
            >
              E{el.level}
            </button>
          ))}
        </div>
      </div>
    </Section>
  );
}

function ColorHarmonySection({ core, doc, change }: { core: EditorCore; doc: EditorState["doc"]; change: (cmd: Command, final?: boolean) => void }) {
  const [seed, setSeed] = useState<string>(() => (doc.artboard.background.type === "solid" ? doc.artboard.background.color : "#2563EB"));
  const [kind, setKind] = useState<HarmonyKind>("complementary");
  const swatches = useMemo(() => generateHarmony(seed, kind), [seed, kind]);

  const applyFirst = (color: string) => {
    const firstShape = doc.root.map((id) => doc.nodes[id]).find((n) => n?.type === "shape");
    if (firstShape) change({ type: "update", id: firstShape.id, patch: { fill: { type: "solid", color } } });
    else change(backgroundCommand(doc, { type: "solid", color }));
    core.setChrome({ notice: `Applied ${color}` });
  };

  return (
    <Section title="Colour harmony">
      <div className="grid grid-cols-[1fr_auto] items-center gap-2">
        <SelectField name="Harmony rule" value={kind} onChange={(v) => setKind(v as HarmonyKind)}>
          <option value="complementary">Complementary</option>
          <option value="analogous">Analogous</option>
          <option value="triadic">Triadic</option>
          <option value="split-complementary">Split complementary</option>
          <option value="tetradic">Tetradic</option>
          <option value="monochrome">Monochrome</option>
        </SelectField>
        <div className="w-[108px]">
          <ColorField name="Harmony seed" value={seed} onChange={setSeed} />
        </div>
      </div>
      <div className="grid grid-cols-4 gap-1.5">
        {swatches.map((hex, i) => (
          <button
            key={`${i}-${hex}`}
            type="button"
            title={`Apply ${hex}`}
            aria-label={`Apply ${hex}`}
            onClick={() => applyFirst(hex)}
            className="flex h-8 flex-col items-center justify-end rounded-lg border border-line p-1 text-[9px] font-medium transition hover:scale-[1.03]"
            style={{ backgroundColor: hex, color: contrastRatio("#FFFFFF", hex) >= 4.5 ? "#FFFFFF" : "#111111" }}
          >
            {hex}
          </button>
        ))}
      </div>
    </Section>
  );
}

function GroupLayoutSection({ core, node, disabled }: { core: EditorCore; node: GroupNode; disabled: boolean }) {
  const layout = node.layout ?? null;
  const setLayout = (next: AutoLayout | null) => runPlan(core, planSetGroupLayout(core.doc, [node.id], core.mode, next));
  return (
    <Section title="Auto layout">
      <Row label="Stack children">
        <Switch
          label="Auto layout stack"
          checked={!!layout}
          disabled={disabled}
          onChange={(on) => setLayout(on ? { direction: "row", gap: 16, padding: 16, align: "center" } : null)}
        />
      </Row>
      {layout && (
        <>
          <Segmented
            name="Direction"
            value={layout.direction}
            disabled={disabled}
            options={[
              { value: "row", label: "Row" },
              { value: "column", label: "Column" },
            ]}
            onChange={(direction) => setLayout({ ...layout, direction })}
          />
          <div className="grid grid-cols-2 gap-2">
            <NumberField label="Gap" name="Stack gap" value={layout.gap} min={0} max={LIMITS.autoLayoutGapMax} disabled={disabled} onCommit={(gap) => setLayout({ ...layout, gap })} />
            <NumberField label="Pad" name="Stack padding" value={layout.padding} min={0} max={LIMITS.autoLayoutPaddingMax} disabled={disabled} onCommit={(padding) => setLayout({ ...layout, padding })} />
          </div>
          <Segmented
            name="Cross align"
            value={layout.align}
            disabled={disabled}
            options={[
              { value: "start", label: "Start" },
              { value: "center", label: "Centre" },
              { value: "end", label: "End" },
            ]}
            onChange={(align) => setLayout({ ...layout, align })}
          />
        </>
      )}
    </Section>
  );
}

/**
 * The artboard background: a solid, a gradient, or a photo that covers the design. Choosing Image picks a photo
 * from the computer, uploads it and sets it as the background (one undo step).
 */
function BackgroundSection({ core, doc, change }: { core: EditorCore; doc: EditorState["doc"]; change: (cmd: Command, final?: boolean) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const pick = async (files: File[]) => {
    if (files.length === 0) return;
    core.setChrome({ notice: "Uploading photo…" });
    const { photos, errors } = await uploadAll(files.slice(0, 1), () => undefined);
    const [asset] = photos;
    if (!asset) return core.setChrome({ notice: errors.join(" ") || "That photo couldn't be uploaded." });
    change(backgroundCommand(core.doc, imageFill(asset.id), asset));
    core.setChrome({ notice: null });
  };
  return (
    <Section title="Background">
      <input
        ref={input}
        type="file"
        accept={UPLOAD_TYPES.join(",")}
        hidden
        onChange={(e) => {
          const files = [...(e.target.files ?? [])];
          e.target.value = "";
          void pick(files);
        }}
      />
      <FillField
        name="Background"
        value={doc.artboard.background}
        onChange={(background, final) => change(backgroundCommand(doc, background), final)}
        onPickImage={() => input.current?.click()}
      />
    </Section>
  );
}

/** Picks a photo from the computer, uploads it and swaps it into the frame (one undo step). The frame is the one picked at the time. */
function ReplacePhotoButton({ core, frameId, disabled }: { core: EditorCore; frameId: NodeId; disabled: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  const replace = async (files: File[]) => {
    if (files.length === 0) return;
    core.setChrome({ notice: files.length === 1 ? "Uploading photo…" : "Uploading photos…" });
    const { photos, errors } = await uploadAll(files.slice(0, 1), () => undefined);
    const [asset] = photos;
    if (!asset) return core.setChrome({ notice: errors.join(" ") || "That photo couldn't be uploaded." });
    if (runPlan(core, planReplacePhoto(core.doc, frameId, asset, core.mode))) core.setChrome({ notice: null });
  };
  return (
    <>
      <input
        ref={input}
        type="file"
        accept={UPLOAD_TYPES.join(",")}
        hidden
        onChange={(e) => {
          const files = [...(e.target.files ?? [])];
          e.target.value = "";
          void replace(files);
        }}
      />
      <Button variant="secondary" size="sm" disabled={disabled} onClick={() => input.current?.click()}>
        Replace photo
      </Button>
    </>
  );
}

const ARCH_PATH = "M0 1 L0 0.5 A0.5 0.5 0 0 1 1 0.5 L1 1 Z";

type FrameShapeChoice = "rect" | "ellipse" | "arch";

const FRAME_SHAPES: readonly { value: FrameShapeChoice; label: string }[] = [
  { value: "rect", label: "Rect" },
  { value: "ellipse", label: "Circle" },
  { value: "arch", label: "Arch" },
];

const FRAME_RATIOS: readonly { label: string; ratio: number }[] = [
  { label: "1:1", ratio: 1 },
  { label: "4:5", ratio: 4 / 5 },
  { label: "4:3", ratio: 4 / 3 },
  { label: "16:9", ratio: 16 / 9 },
  { label: "9:16", ratio: 9 / 16 },
];

function PhotoSection({
  node,
  disabled,
  layoutLocked,
  doc,
  change,
  core,
  image,
}: {
  node: FrameNode;
  disabled: boolean;
  layoutLocked: boolean;
  doc: EditorState["doc"];
  change: (cmd: Command, final?: boolean) => void;
  core: EditorCore;
  image?: (assetId: string) => ImageState;
}) {
  const [cutting, setCutting] = useState(false);
  const content = node.content;
  const asset = content ? doc.assets[content.assetId] : undefined;
  const isPhoto = asset?.kind === "photo";
  const originalRatio = asset && asset.kind !== "audio" && asset.kind !== "font" && asset.width && asset.height ? asset.width / asset.height : null;
  const currentRatio = node.width / node.height;
  const shapeValue: FrameShapeChoice | "" =
    node.shape.kind === "rect" ? "rect" : node.shape.kind === "ellipse" ? "ellipse" : node.shape.d === ARCH_PATH ? "arch" : "";
  const zoom = (patch: Parameters<typeof zoomPhoto>[2], final = true) => {
    const cmd = zoomPhoto(doc, node.id, patch);
    if (cmd) change(cmd, final);
  };
  const setShape = (kind: FrameShapeChoice) => {
    const shape: FrameNode["shape"] =
      kind === "rect" ? { kind: "rect", cornerRadius: node.shape.kind === "rect" ? node.shape.cornerRadius : 0 } : kind === "ellipse" ? { kind: "ellipse" } : { kind: "path", d: ARCH_PATH };
    change({ type: "update", id: node.id, patch: { shape } });
  };

  return (
    <Section title="Photo">
      <Segmented name="Frame shape" value={shapeValue as FrameShapeChoice} options={FRAME_SHAPES} disabled={layoutLocked} onChange={setShape} />
      <div className="flex flex-wrap gap-1">
        {(["stamp", "torn", "ticket", "hexagon", "star"] as readonly FrameMaskPreset[]).map((preset) => (
          <button
            key={preset}
            type="button"
            disabled={layoutLocked}
            onClick={() => runPlan(core, planFrameMaskPreset(doc, [node.id], preset, core.mode))}
            className="h-7 rounded-md bg-field px-2 text-[11px] font-medium capitalize hover:bg-line disabled:opacity-45"
          >
            {preset}
          </button>
        ))}
      </div>
      {node.shape.kind === "rect" && (
        <RectCornerControls
          cornerRadius={node.shape.cornerRadius}
          corners={node.shape.corners}
          disabled={layoutLocked}
          onChange={(cornerRadius, corners) => change({ type: "update", id: node.id, patch: { shape: corners ? { kind: "rect", cornerRadius, corners } : { kind: "rect", cornerRadius } } })}
        />
      )}
      <div className="flex flex-col gap-1.5">
        <span className="text-[12px] text-muted">Crop ratio</span>
        <div role="group" aria-label="Crop ratio" className="flex flex-wrap gap-1">
          {originalRatio && (
            <button
              type="button"
              disabled={layoutLocked}
              aria-pressed={Math.abs(currentRatio - originalRatio) < 0.02}
              onClick={() => runPlan(core, planFrameAspect(doc, node.id, originalRatio, core.mode))}
              className="h-7 rounded-md bg-field px-2 text-[11px] font-medium transition hover:bg-line active:scale-95 disabled:opacity-45 aria-pressed:bg-text aria-pressed:text-bg"
            >
              Original
            </button>
          )}
          {FRAME_RATIOS.map((r) => (
            <button
              key={r.label}
              type="button"
              disabled={layoutLocked}
              aria-pressed={Math.abs(currentRatio - r.ratio) < 0.02}
              onClick={() => runPlan(core, planFrameAspect(doc, node.id, r.ratio, core.mode))}
              className="h-7 rounded-md bg-field px-2 text-[11px] font-medium tabular-nums transition hover:bg-line active:scale-95 disabled:opacity-45 aria-pressed:bg-text aria-pressed:text-bg"
            >
              {r.label}
            </button>
          ))}
        </div>
      </div>
      {!content ? (
        <p className="text-[12px] text-muted">Drop a photo onto this frame, or pick one in the Photos panel.</p>
      ) : (
        <>
          <Slider label="Zoom" value={content.scale} min={1} max={4} disabled={disabled} onChange={(scale, final) => zoom({ scale }, final)} />
          <p className="text-[12px] text-muted">Double-click the photo on the canvas to move it, or drag it onto another frame to swap.</p>
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" size="sm" disabled={disabled} onClick={() => zoom({ offsetX: 0, offsetY: 0 })}>
              Centre photo
            </Button>
            <Button variant="secondary" size="sm" disabled={disabled} onClick={() => zoom({ offsetX: 0, offsetY: 0, scale: 1 })}>
              Reset crop
            </Button>
            {isPhoto && image && (
              <Button
                variant="secondary"
                size="sm"
                disabled={disabled}
                onClick={() => {
                  const st = image(content.assetId);
                  if (typeof st !== "object") return;
                  const src = st.source as { width?: number; height?: number };
                  const iw = src.width || node.width;
                  const ih = src.height || node.height;
                  zoom(computeTopAlignedCrop(node, iw, ih));
                  core.setChrome({ notice: "Aligned photo crop to top third." });
                }}
              >
                Top align
              </Button>
            )}
            {isPhoto && image && (
              <Button
                variant="secondary"
                size="sm"
                disabled={disabled}
                onClick={() => {
                  const st = image(content.assetId);
                  if (typeof st !== "object") return;
                  const c = Object.assign(document.createElement("canvas"), { width: 96, height: 96 });
                  const cx = c.getContext("2d");
                  if (!cx) return;
                  cx.drawImage(st.source, 0, 0, 96, 96);
                  const crop = computeSubjectFocusCrop(cx.getImageData(0, 0, 96, 96).data, 96, 96, node.width, node.height);
                  zoom(crop);
                  core.setChrome({ notice: "Focused crop on main subject." });
                }}
              >
                Smart focus
              </Button>
            )}
            <Button variant="secondary" size="sm" disabled={disabled} onClick={() => runPlan(core, planCreateReflection(doc, node.id, core.mode))}>
              Reflection
            </Button>
            <Button variant="secondary" size="sm" disabled={disabled} onClick={() => runPlan(core, planWrapPolaroid(doc, [node.id], node.name, core.mode))}>
              Polaroid
            </Button>
            <Button variant="secondary" size="sm" disabled={disabled} onClick={() => runPlan(core, planSliceImageCarousel(doc, [node.id], 3, core.mode))}>
              Carousel 3×
            </Button>
            <Button variant="secondary" size="sm" disabled={disabled} onClick={() => runPlan(core, planScallopBorder(doc, [node.id], core.mode))}>
              Scallop matte
            </Button>
            <Button variant="secondary" size="sm" disabled={layoutLocked} onClick={() => runPlan(core, planIsometricTransform(doc, [node.id], "left", core.mode))}>
              Isometric
            </Button>
            {isPhoto && image && (
              <Button
                variant="secondary"
                size="sm"
                disabled={disabled}
                onClick={() => {
                  const st = image(content.assetId);
                  if (typeof st !== "object") return;
                  const c = Object.assign(document.createElement("canvas"), { width: 96, height: 96 });
                  const cx = c.getContext("2d");
                  if (!cx) return;
                  cx.drawImage(st.source, 0, 0, 96, 96);
                  const d = traceRasterToSvgPath(cx.getImageData(0, 0, 96, 96).data, 96, 96, 130);
                  if (!d) {
                    core.setChrome({ notice: "No high-contrast silhouette detected to trace." });
                    return;
                  }
                  core.dispatch({
                    type: "insert",
                    nodes: [
                      {
                        id: newNodeId(),
                        type: "shape",
                        name: `${node.name} vector`,
                        transform: { ...node.transform, x: node.transform.x + 24, y: node.transform.y + 24 },
                        width: node.width,
                        height: node.height,
                        opacity: 1,
                        visible: true,
                        lock: "free",
                        geometry: { kind: "path", d },
                        fill: { type: "solid", color: "#1D1D1F" },
                        stroke: null,
                      },
                    ],
                    parent: null,
                    index: doc.root.length,
                  });
                  core.setChrome({ notice: "Converted silhouette to editable vector path." });
                }}
              >
                Trace SVG
              </Button>
            )}
            <Button
              variant="secondary"
              size="sm"
              onClick={() => insertMoodboardSwatches(core, designColors(doc, 5))}
              title="Add circular palette swatches under the design"
            >
              Swatches
            </Button>
            <ReplacePhotoButton core={core} frameId={node.id} disabled={disabled} />
            <Button variant="secondary" size="sm" disabled={disabled} onClick={() => change(removePhoto(doc, node.id))}>
              Remove photo
            </Button>
          </div>
        </>
      )}
      <Row label="Frame border">
        <Switch
          label="Frame border"
          checked={Boolean(node.border)}
          disabled={disabled}
          onChange={(on) => change({ type: "update", id: node.id, patch: { border: on ? { color: "#1D1D1F", width: 4 } : null } })}
        />
      </Row>
      {node.border && (
        <div className="grid grid-cols-[1fr_auto] items-center gap-2">
          <NumberField
            label="W"
            name="Border width"
            value={node.border.width}
            min={0}
            max={LIMITS.strokeWidthMax}
            step={0.5}
            digits={1}
            disabled={disabled}
            onCommit={(width) => change({ type: "update", id: node.id, patch: { border: { ...node.border!, width } } })}
          />
          <div className="w-[116px]">
            <ColorField
              name="Border colour"
              value={node.border.color}
              disabled={disabled}
              onChange={(color, final) => change({ type: "update", id: node.id, patch: { border: { ...node.border!, color } } }, final)}
            />
          </div>
        </div>
      )}
      {content && (
        <>
          {isPhoto && !cutting && (
            <Button variant="secondary" size="sm" disabled={disabled || !image} onClick={() => setCutting(true)}>
              Remove background
            </Button>
          )}
          {isPhoto && cutting && image && (
            <CutoutBox
              image={image(content.assetId)}
              onClose={() => setCutting(false)}
              onApply={(cutout) => {
                // Swap the photo for its cutout, keeping where it sits in the frame.
                const placed = placePhoto(doc, node.id, cutout);
                const moved = zoomPhoto(applyCommand(doc, placed).doc, node.id, { offsetX: content.offsetX, offsetY: content.offsetY, scale: content.scale });
                change(moved ? { type: "batch", commands: [placed, moved] } : placed);
                setCutting(false);
              }}
            />
          )}
        </>
      )}
      <div className="grid grid-cols-2 gap-1.5 border-t border-line pt-2">
        <Button variant="secondary" size="sm" disabled={disabled} onClick={() => runPlan(core, planSlicePhotoGrid(doc, [node.id], 2, 2, 12, core.mode))}>
          Slice 2x2 grid
        </Button>
        <Button variant="secondary" size="sm" disabled={disabled} onClick={() => void insertPhotoGalleryStrip(core, 3, 14)}>
          3-photo strip
        </Button>
      </div>
    </Section>
  );
}

function OpticalFxSection({
  doc,
  targetId,
  label,
  core,
  disabled = false,
}: {
  doc: EditorState["doc"];
  targetId: string;
  label: string;
  core: EditorCore;
  disabled?: boolean;
}) {
  const fx = doc.video?.fx?.[targetId] ?? defaultLayerFx();
  const meta = fx.kind !== "none" ? fxPresetMeta(fx.kind) : undefined;
  const setFx = (patch: Partial<typeof fx>) => {
    const cmd = updateFx(doc, targetId, patch);
    if (cmd) core.dispatch(cmd);
  };
  return (
    <Section title={label}>
      <SelectField
        name={label}
        value={fx.kind}
        disabled={disabled}
        onChange={(v) => {
          const kind = v as FxKind;
          if (kind === "none") return setFx({ kind: "none" });
          const m = fxPresetMeta(kind);
          setFx({
            kind,
            intensity: m?.defaultIntensity ?? 0.55,
            secondary: m?.defaultSecondary ?? 0.45,
            color: m?.defaultColor ?? "#FFFFFF",
          });
        }}
      >
        <option value="none">None</option>
        {FX_PRESETS.map((p) => (
          <option key={p.kind} value={p.kind}>
            {p.label}
          </option>
        ))}
      </SelectField>
      {fx.kind !== "none" && meta && (
        <>
          <Slider label="Intensity" value={fx.intensity} min={0} max={1} step={0.02} disabled={disabled} onChange={(intensity) => setFx({ intensity })} />
          <Slider label={meta.secondaryLabel} value={fx.secondary} min={0} max={1} step={0.02} disabled={disabled} onChange={(secondary) => setFx({ secondary })} />
          <Row label="Tint">
            <div className="w-[120px]">
              <ColorField name="Effect tint" value={fx.color} disabled={disabled} onChange={(color) => setFx({ color })} />
            </div>
          </Row>
          <button type="button" disabled={disabled} onClick={() => setFx({ kind: "none" })} className="self-start text-[12px] text-muted hover:text-text disabled:opacity-45">
            Clear effect
          </button>
        </>
      )}
    </Section>
  );
}
