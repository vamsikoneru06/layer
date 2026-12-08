"use client";

import {
  apply,
  applyCommand,
  autoEnhanceFromImageData,
  checkPolicy,
  ENHANCER_PRESETS,
  FILTER_PRESETS,
  FX_PRESETS,
  fxPresetMeta,
  isNeutral,
  placePhoto,
  presetFilters,
  removePhoto,
  rotation,
  updateFx,
  zoomPhoto,
  type Command,
  type EditorCore,
  type EditorState,
  type FilterValues,
  type ImageState,
} from "@vash/engine";
import { defaultFilters, defaultLayerFx, FONT_FAMILIES, LIMITS, type FrameNode, type FxKind, type Node, type ShapeNode, type TextNode } from "@vash/schema";
import { AlignCenter, AlignJustify, AlignLeft, AlignRight, Lock, Sparkles, Wand2 } from "lucide-react";
import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { GlassSurface } from "@/components/ui/glass-surface";
import { docColors } from "@/lib/color";
import { DocColorsContext } from "./color-picker";
import { ColorField, NumberField, Row, Section, Segmented, SelectField, Slider, Switch } from "./fields";
import { AnimationSection } from "./animation-section";
import { ArrangeSection } from "./arrange-section";
import { CameraSection } from "./camera-section";
import { ClipSection } from "./clip-section";
import { CutoutBox } from "./cutout-box";
import { SceneSection } from "./scene-section";
import { FillField } from "./fill-field";
import { FONT_FACES } from "./font-faces";
import { changeCase, presetPatch, TEXT_PRESETS, type Case } from "./text-tools";

const TYPE_LABEL: Record<Node["type"], string> = { frame: "Photo frame", text: "Text", shape: "Shape", sticker: "Sticker", group: "Group" };

/**
 * Applies a change as one undo step. Colour pickers send a stream of previews (`final` false) then one
 * final value; those run as a single transaction, like a drag on the canvas.
 */
function changer(core: EditorCore) {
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

export function PropertiesPanel({
  state,
  core,
  image,
}: {
  state: EditorState;
  core: EditorCore;
  image?: (assetId: string) => ImageState;
}) {
  const colors = useMemo(() => docColors(state.doc), [state.doc]);
  return (
    <DocColorsContext value={colors}>
      <PanelBody state={state} core={core} image={image} />
    </DocColorsContext>
  );
}

function PanelBody({
  state,
  core,
  image,
}: {
  state: EditorState;
  core: EditorCore;
  image?: (assetId: string) => ImageState;
}) {
  const { doc, selection, mode } = state;
  const change = changer(core);
  const allowed = (cmd: Command) => checkPolicy(doc, cmd, mode).ok;

  if (selection.length > 1) {
    return (
      <div className="flex flex-col gap-3.5">
        <p className="text-muted">{selection.length} layers selected. Select one layer to edit its other properties.</p>
        <ArrangeSection state={state} core={core} />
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
        <Section title="Background">
          <FillField name="Background" value={art.background} onChange={(background, final) => change({ type: "artboard", patch: { background } }, final)} />
        </Section>
      </div>
    );
  }

  const id = node.id;
  const update = (patch: Record<string, unknown>, final = true) => change({ type: "update", id, patch } as Command, final);
  const locked = mode === "design" && node.lock === "locked";
  const layoutLocked = mode === "design" && node.lock !== "free";
  const t = node.transform;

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

      {node.type === "text" && <TextSection node={node} disabled={locked} update={update} artboard={doc.artboard} authoring={mode === "template"} />}
      {node.type === "shape" && <ShapeSection node={node} disabled={locked} update={update} />}
      {node.type === "frame" && <PhotoSection node={node} disabled={locked} doc={doc} change={change} image={image} />}
      {node.type === "frame" && <FiltersSection node={node} disabled={locked} image={image} update={update} />}

      <Section title="Position & size">
        <div className="grid grid-cols-2 gap-2">
          <NumberField label="X" name="X position" value={t.x - w / 2} disabled={layoutLocked} onCommit={(x) => update({ transform: { ...t, x: x + w / 2 } })} />
          <NumberField label="Y" name="Y position" value={t.y - h / 2} disabled={layoutLocked} onCommit={(y) => update({ transform: { ...t, y: y + h / 2 } })} />
          <NumberField label="W" name="Width" value={node.width} min={1} max={LIMITS.coordinate} disabled={layoutLocked || node.type === "group"} onCommit={(v) => resize("width", v)} />
          <NumberField label="H" name="Height" value={node.height} min={1} max={LIMITS.coordinate} disabled={layoutLocked || node.type === "group"} onCommit={(v) => resize("height", v)} />
          <NumberField
            label="↻"
            name="Rotation in degrees"
            value={t.rotation}
            suffix="°"
            digits={1}
            disabled={layoutLocked}
            onCommit={(r) => update({ transform: { ...t, rotation: ((((r + 180) % 360) + 360) % 360) - 180 } })}
          />
          <NumberField label="◐" name="Opacity in percent" value={node.opacity * 100} min={0} max={100} suffix="%" disabled={locked} onCommit={(o) => update({ opacity: o / 100 })} />
        </div>
      </Section>

      {mode === "design" && !locked && (
        <Row label="Lock layer">
          <Switch label="Lock layer" checked={node.lock !== "free"} onChange={(on) => update({ lock: on ? "locked" : "free" })} />
        </Row>
      )}
      <ArrangeSection state={state} core={core} />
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

function TextSection({
  node,
  disabled,
  update,
  artboard,
  authoring,
}: {
  node: TextNode;
  disabled: boolean;
  update: Update;
  artboard: { width: number; height: number };
  /** Author Mode: the character limit is the author's to set. */
  authoring: boolean;
}) {
  const limit = node.maxChars ?? LIMITS.textChars;
  const face = FONT_FACES[node.font.family] ?? { weights: [400], italic: false };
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
      <SelectField name="Font" searchable value={node.font.family} disabled={disabled} onChange={(family) => setFont({ family })} style={{ fontFamily: `"${node.font.family}"` }}>
        {FONT_FAMILIES.map((f) => (
          <option key={f} value={f} style={{ fontFamily: `"${f}"` }}>
            {f}
          </option>
        ))}
      </SelectField>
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
        <NumberField label="↕" name="Line height" value={node.lineHeight} min={0.5} max={5} step={0.05} digits={2} disabled={disabled} onCommit={(lineHeight) => update({ lineHeight })} />
        <NumberField label="↔" name="Letter spacing" value={node.letterSpacing} min={-100} max={500} step={0.5} digits={1} disabled={disabled} onCommit={(letterSpacing) => update({ letterSpacing })} />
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
    </Section>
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
      {g.kind === "rect" && (
        <NumberField
          label="◜"
          name="Corner radius"
          value={g.cornerRadius}
          min={0}
          max={LIMITS.coordinate}
          disabled={disabled}
          onCommit={(cornerRadius) => update({ geometry: { ...g, cornerRadius } })}
        />
      )}
    </Section>
  );
}

const SLIDERS: readonly { key: keyof FilterValues; label: string; signed: boolean }[] = [
  { key: "brightness", label: "Brightness", signed: true },
  { key: "contrast", label: "Contrast", signed: true },
  { key: "saturation", label: "Saturation", signed: true },
  { key: "warmth", label: "Warmth", signed: true },
  { key: "tint", label: "Tint", signed: true },
  { key: "highlights", label: "Highlights", signed: true },
  { key: "shadows", label: "Shadows", signed: true },
  { key: "vignette", label: "Vignette", signed: false },
  { key: "grain", label: "Grain", signed: false },
  { key: "blur", label: "Blur", signed: false },
  { key: "sharpen", label: "Sharpen", signed: false },
];

/** The Filters section, which the selection toolbar scrolls to. */
export const FILTERS_SECTION_ID = "editor-filters";

function PhotoSection({
  node,
  disabled,
  doc,
  change,
  image,
}: {
  node: FrameNode;
  disabled: boolean;
  doc: EditorState["doc"];
  change: (cmd: Command, final?: boolean) => void;
  image?: (assetId: string) => ImageState;
}) {
  const [cutting, setCutting] = useState(false);
  if (!node.content) {
    return (
      <Section title="Photo">
        <p className="text-[12px] text-muted">Drop a photo onto this frame, or pick one in the Photos panel.</p>
      </Section>
    );
  }
  const content = node.content;
  const isPhoto = doc.assets[content.assetId]?.kind === "photo";
  const zoom = (patch: Parameters<typeof zoomPhoto>[2], final = true) => {
    const cmd = zoomPhoto(doc, node.id, patch);
    if (cmd) change(cmd, final);
  };
  return (
    <Section title="Photo">
      <Slider label="Zoom" value={node.content.scale} min={1} max={4} disabled={disabled} onChange={(scale, final) => zoom({ scale }, final)} />
      <p className="text-[12px] text-muted">Double-click the photo on the canvas to move it, or drag it onto another frame to swap.</p>
      <div className="flex gap-2">
        <Button variant="secondary" size="sm" disabled={disabled} onClick={() => zoom({ offsetX: 0, offsetY: 0 })}>
          Centre photo
        </Button>
        <Button variant="secondary" size="sm" disabled={disabled} onClick={() => change(removePhoto(doc, node.id))}>
          Remove photo
        </Button>
      </div>
      {isPhoto && !cutting && (
        <Button variant="secondary" size="sm" disabled={disabled || !image} onClick={() => setCutting(true)}>
          Remove background
        </Button>
      )}
      {isPhoto && cutting && image && (
        <CutoutBox
          image={image(content.assetId)}
          onClose={() => setCutting(false)}
          onApply={(asset) => {
            // Swap the photo for its cutout, keeping where it sits in the frame.
            const placed = placePhoto(doc, node.id, asset);
            const moved = zoomPhoto(applyCommand(doc, placed).doc, node.id, { offsetX: content.offsetX, offsetY: content.offsetY, scale: content.scale });
            change(moved ? { type: "batch", commands: [placed, moved] } : placed);
            setCutting(false);
          }}
        />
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

function sampleImageAutoEnhance(source: CanvasImageSource, width: number, height: number): Partial<FilterValues> | null {
  if (typeof document === "undefined" || width <= 0 || height <= 0) return null;
  const size = 256;
  const scale = Math.min(1, size / Math.max(width, height));
  const w = Math.max(1, Math.round(width * scale));
  const h = Math.max(1, Math.round(height * scale));
  const c = Object.assign(document.createElement("canvas"), { width: w, height: h });
  const ctx = c.getContext("2d");
  if (!ctx) return null;
  ctx.drawImage(source, 0, 0, w, h);
  const img = ctx.getImageData(0, 0, w, h);
  return autoEnhanceFromImageData(img.data, w, h);
}

function FiltersSection({
  node,
  disabled,
  image,
  update,
}: {
  node: FrameNode;
  disabled: boolean;
  image?: (assetId: string) => ImageState;
  update: Update;
}) {
  const f = node.filters;
  const chip = (selected: boolean) =>
    `h-8 rounded-lg px-2 text-[12px] font-medium disabled:opacity-45 ${selected ? "bg-text text-bg" : "bg-field text-text hover:bg-line"}`;

  const applyAutoEnhance = () => {
    if (!node.content || !image) return;
    const loaded = image(node.content.assetId);
    if (loaded === "loading" || loaded === "missing") return;
    const patch = sampleImageAutoEnhance(loaded.source, loaded.width, loaded.height);
    if (patch) update({ filters: { ...defaultFilters(), ...patch, preset: null } });
  };

  return (
    <Section title="Filters & enhancers" id={FILTERS_SECTION_ID}>
      {!node.content && <p className="text-[12px] text-muted">Add a photo or clip to this frame to use enhancers and filters.</p>}
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          disabled={disabled || !node.content || !image}
          onClick={applyAutoEnhance}
          className="glass-btn glass-secondary flex h-8 flex-1 items-center justify-center gap-1.5 rounded-lg px-2.5 text-[12px] font-medium disabled:opacity-45"
        >
          <GlassSurface variant="secondary" />
          <Wand2 aria-hidden className="size-3.5" />
          <span className="glass-label">Auto enhance</span>
        </button>
        <button
          type="button"
          disabled={disabled || (f.preset === null && isNeutral(f))}
          onClick={() => update({ filters: defaultFilters() })}
          className="h-8 rounded-lg bg-field px-2.5 text-[12px] font-medium text-text hover:bg-line disabled:opacity-45"
        >
          Reset
        </button>
      </div>
      <div className="flex flex-col gap-1">
        <span className="flex items-center gap-1 text-[11px] font-medium text-muted">
          <Sparkles aria-hidden className="size-3" />
          Enhancers
        </span>
        <div role="group" aria-label="Enhancer presets" className="grid grid-cols-2 gap-1.5">
          {ENHANCER_PRESETS.map((e) => {
            const active = f.preset === e.filters.preset && SLIDERS.every(({ key }) => Math.abs(f[key] - e.filters[key]) < 1e-4);
            return (
              <button
                key={e.id}
                type="button"
                aria-pressed={active}
                disabled={disabled}
                onClick={() => update({ filters: { ...e.filters } })}
                className={chip(active) + " flex items-center justify-start text-left"}
              >
                <span className="truncate">{e.label}</span>
              </button>
            );
          })}
        </div>
      </div>
      <div role="group" aria-label="Filter presets" className="grid grid-cols-4 gap-1.5">
        <button type="button" aria-pressed={f.preset === null && isNeutral(f)} disabled={disabled} onClick={() => update({ filters: defaultFilters() })} className={chip(f.preset === null && isNeutral(f))}>
          None
        </button>
        {FILTER_PRESETS.map((p) => (
          <button key={p.key} type="button" aria-pressed={f.preset === p.key} disabled={disabled} onClick={() => update({ filters: presetFilters(p.key) })} className={chip(f.preset === p.key)}>
            {p.label}
          </button>
        ))}
      </div>
      <div className="flex flex-col gap-2.5 pt-1">
        {SLIDERS.map(({ key, label, signed }) => (
          <Slider
            key={key}
            label={label}
            value={f[key]}
            min={signed ? -1 : 0}
            max={1}
            disabled={disabled}
            // Adjusting by hand leaves the preset; its values stay as the starting point.
            onChange={(v, final) => update({ filters: { ...f, [key]: v, preset: null } }, final)}
          />
        ))}
      </div>
    </Section>
  );
}
