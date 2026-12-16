"use client";

import {
  alignSelection,
  apply,
  applyCommand,
  checkPolicy,
  contrastRatio,
  FX_PRESETS,
  fxPresetMeta,
  generateHarmony,
  nextSampleCopy,
  placePhoto,
  planFrameAspect,
  planReplacePhoto,
  planResetFilters,
  planSetGroupLayout,
  planStaggerAnimation,
  removePhoto,
  rotation,
  runPlan,
  suggestContrastColor,
  updateFx,
  wcagGrade,
  zoomPhoto,
  type AlignEdge,
  type Command,
  type EditorCore,
  type EditorState,
  type HarmonyKind,
  type ImageState,
  type SampleCategory,
} from "@vash/engine";
import { defaultLayerFx, FONT_FAMILIES, LIMITS, type AutoLayout, type BlendMode, type FrameNode, type FxKind, type GroupNode, type Node, type NodeId, type ShapeNode, type TextCase, type TextDecoration, type TextNode, type TextureKind } from "@vash/schema";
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
import { SavedStylesSection } from "./saved-styles-section";
import { TableSection } from "./table-section";
import { changeCase, presetPatch, TEXT_PRESETS, type Case } from "./text-tools";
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
        <RotateRow state={state} core={core} />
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
}: {
  state: EditorState;
  core: EditorCore;
  actions?: Actions;
  mac?: boolean;
  image?: (assetId: string) => ImageState;
}) {
  const colors = useMemo(() => designColors(state.doc, 16), [state.doc]);
  return (
    <DocColorsContext value={colors}>
      <PanelBody state={state} core={core} actions={actions} mac={mac} image={image} />
    </DocColorsContext>
  );
}

function PanelBody({
  state,
  core,
  actions,
  mac,
  image,
}: {
  state: EditorState;
  core: EditorCore;
  actions?: Actions;
  mac: boolean;
  image?: (assetId: string) => ImageState;
}) {
  const { doc, selection, mode } = state;
  const change = changer(core);
  const allowed = (cmd: Command) => checkPolicy(doc, cmd, mode).ok;

  if (selection.length > 1) {
    return (
      <div className="flex flex-col gap-3.5">
        <p className="text-muted">{selection.length} layers selected. Select one layer to edit its properties.</p>
        {doc.video && (
          <Section title="Stagger animation">
            <p className="text-[12px] text-muted">Cascade entrance delays across the selected layers in stacking order.</p>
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
            </div>
          </Section>
        )}
        {actions && <ArrangeSection actions={actions} mac={mac} state={state} core={core} />}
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
          {!resizable && <p className="text-[12px] text-muted">The template sets this design&apos;s size.</p>}
        </Section>
        <BackgroundSection core={core} doc={doc} change={change} />
        <ColorHarmonySection core={core} doc={doc} change={change} />
        <LayoutGridSection doc={doc} disabled={!allowed({ type: "artboard", patch: { layoutGrid: art.layoutGrid ?? null } })} change={(patch, final) => change({ type: "artboard", patch }, final)} />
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
      {node.type === "chart" && <ChartSection node={node} disabled={locked} update={update} />}
      {node.type === "table" && <TableSection node={node} disabled={locked} update={update} />}
      {node.type === "group" && node.mask && <MaskSection core={core} id={node.id} disabled={locked} />}
      {node.type === "group" && !node.mask && <GroupLayoutSection core={core} node={node} disabled={layoutLocked} />}
      {node.type === "shape" && <ShapeSection node={node} disabled={locked} update={update} />}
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
      </Section>

      <ShadowSection node={node} disabled={locked} update={update} />
      <EffectsSection node={node} disabled={locked} update={update} />
      <SavedStylesSection node={node} core={core} disabled={locked} />
      {node.type !== "text" && <AltTextSection key={id} node={node} disabled={locked} update={update} />}

      {mode === "design" && !locked && (
        <Row label="Lock layer">
          <Switch label="Lock layer" checked={node.lock !== "free"} onChange={(on) => update({ lock: on ? "locked" : "free" })} />
        </Row>
      )}
      <ClipSection state={state} core={core} />
      <CameraSection state={state} core={core} />
      <AnimationSection state={state} core={core} />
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
    </Section>
  );
}

const BORDER_STYLES = [
  { value: "solid", label: "Solid" },
  { value: "dashed", label: "Dashed" },
  { value: "dotted", label: "Dotted" },
] as const;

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
  { value: "halftone", label: "Dots" },
  { value: "paper", label: "Paper" },
  { value: "scanlines", label: "Lines" },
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

function ShapeSection({ node, disabled, update }: { node: ShapeNode; disabled: boolean; update: Update }) {
  const g = node.geometry;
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
      <Row label="Border style">
        <div className="w-[180px]">
          <Segmented name="Border style" value={node.stroke?.dash ?? "solid"} options={BORDER_STYLES} disabled={disabled || !node.stroke} onChange={(dash) => update({ stroke: { ...node.stroke!, dash } })} />
        </div>
      </Row>
      {node.stroke && (
        <Row label="Round ends">
          <Switch label="Round ends and corners" checked={node.stroke.cap === "round"} disabled={disabled} onChange={(round) => update({ stroke: { ...node.stroke!, cap: round ? "round" : "butt" } })} />
        </Row>
      )}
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
          <Segmented name="Texture" value={node.texture.kind} options={TEXTURES} disabled={disabled} onChange={(kind) => update({ texture: { ...node.texture!, kind } })} />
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
