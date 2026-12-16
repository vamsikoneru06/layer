"use client";

import { LIMITS, type Fill, type Node, type Shadow, type TextNode } from "@vash/schema";
import { ColorField, NumberField, Row, Section, Slider, Switch } from "./fields";
import { FillField } from "./fill-field";

type Update = (patch: Record<string, unknown>, final?: boolean) => void;

const DEFAULT_GLOW = { color: "#FFFFFFCC", blur: 24 };
const DEFAULT_INNER: Shadow = { color: "#00000059", blur: 16, offsetX: 0, offsetY: 6 };
const DEFAULT_CUT = { color: "#FFFFFF", width: 12 };
const DEFAULT_EXTRUDE = { depth: 12, angle: 135, color: "#1C1C1E" };

/** A gradient, pattern or two-colour fill for text letters, in place of the plain text colour. */
export function TextFillSection({ node, disabled, update }: { node: TextNode; disabled: boolean; update: Update }) {
  const fill = node.fill ?? null;
  const start: Fill = { type: "linear", angle: 90, stops: [{ offset: 0, color: node.color.slice(0, 7) }, { offset: 1, color: "#8E8E93" }] };
  return (
    <Section title="Letter fill">
      <Row label="Gradient or pattern">
        <Switch label="Fill letters with a gradient or pattern" checked={!!fill} disabled={disabled} onChange={(on) => update({ fill: on ? start : null })} />
      </Row>
      {fill && <FillField name="Letter fill" value={fill} disabled={disabled} onChange={(next, final) => update({ fill: next.type === "solid" ? null : next, ...(next.type === "solid" ? { color: next.color } : {}) }, final)} />}
    </Section>
  );
}

/**
 * Glow round any layer, an inner shadow inside shapes and photos, and a die-cut outline round photos and stickers
 * (most useful on cut-out photos, where it follows the subject's edge like a sticker).
 */
export function EffectsSection({ node, disabled, update }: { node: Node; disabled: boolean; update: Update }) {
  const glow = node.glow ?? null;
  const inner = node.innerShadow ?? null;
  const canInner = node.type === "shape" || node.type === "frame";
  const cut = node.type === "frame" || node.type === "sticker" ? (node.dieCut ?? null) : undefined;
  const extrude = node.type === "shape" || node.type === "text" ? (node.extrude ?? null) : undefined;
  return (
    <Section title="Effects">
      <Row label="Glow">
        <Switch label="Glow" checked={!!glow} disabled={disabled} onChange={(on) => update({ glow: on ? { ...DEFAULT_GLOW } : null })} />
      </Row>
      {glow && (
        <>
          <ColorField name="Glow" value={glow.color} disabled={disabled} onChange={(color, final) => update({ glow: { ...glow, color } }, final)} />
          <Slider
            label="Glow size"
            value={glow.blur}
            min={1}
            max={LIMITS.glowBlurMax}
            step={1}
            disabled={disabled}
            readout={(v) => String(Math.round(v))}
            valueText={(v) => `${Math.round(v)} pixels`}
            onChange={(blur, final) => update({ glow: { ...glow, blur } }, final)}
          />
        </>
      )}
      {canInner && (
        <Row label="Inner shadow">
          <Switch label="Inner shadow" checked={!!inner} disabled={disabled} onChange={(on) => update({ innerShadow: on ? { ...DEFAULT_INNER } : null })} />
        </Row>
      )}
      {canInner && inner && (
        <>
          <ColorField name="Inner shadow" value={inner.color} disabled={disabled} onChange={(color, final) => update({ innerShadow: { ...inner, color } }, final)} />
          <Slider
            label="Inner shadow blur"
            value={inner.blur}
            min={0}
            max={LIMITS.shadowBlurMax}
            step={1}
            disabled={disabled}
            readout={(v) => String(Math.round(v))}
            valueText={(v) => `${Math.round(v)} pixels`}
            onChange={(blur, final) => update({ innerShadow: { ...inner, blur } }, final)}
          />
          <div className="grid grid-cols-2 gap-2">
            <NumberField label="X" name="Inner shadow X offset" value={inner.offsetX} min={-LIMITS.shadowOffsetMax} max={LIMITS.shadowOffsetMax} disabled={disabled} onCommit={(offsetX) => update({ innerShadow: { ...inner, offsetX } })} />
            <NumberField label="Y" name="Inner shadow Y offset" value={inner.offsetY} min={-LIMITS.shadowOffsetMax} max={LIMITS.shadowOffsetMax} disabled={disabled} onCommit={(offsetY) => update({ innerShadow: { ...inner, offsetY } })} />
          </div>
        </>
      )}
      {cut !== undefined && (
        <Row label="Sticker outline">
          <Switch label="Sticker outline" checked={!!cut} disabled={disabled} onChange={(on) => update({ dieCut: on ? { ...DEFAULT_CUT } : null })} />
        </Row>
      )}
      {cut && (
        <>
          <ColorField name="Sticker outline" value={cut.color} disabled={disabled} onChange={(color, final) => update({ dieCut: { ...cut, color } }, final)} />
          <Slider
            label="Outline width"
            value={cut.width}
            min={1}
            max={LIMITS.dieCutMax}
            step={1}
            disabled={disabled}
            readout={(v) => String(Math.round(v))}
            valueText={(v) => `${Math.round(v)} pixels`}
            onChange={(width, final) => update({ dieCut: { ...cut, width } }, final)}
          />
        </>
      )}
      {extrude !== undefined && (
        <Row label="3D extrude">
          <Switch label="3D extrude" checked={!!extrude} disabled={disabled} onChange={(on) => update({ extrude: on ? { ...DEFAULT_EXTRUDE } : null })} />
        </Row>
      )}
      {extrude && (
        <>
          <ColorField name="Extrude" value={extrude.color} disabled={disabled} onChange={(color, final) => update({ extrude: { ...extrude, color } }, final)} />
          <Slider
            label="Extrude depth"
            value={extrude.depth}
            min={1}
            max={LIMITS.extrudeDepthMax}
            step={1}
            disabled={disabled}
            readout={(v) => `${Math.round(v)} px`}
            valueText={(v) => `${Math.round(v)} pixels`}
            onChange={(depth, final) => update({ extrude: { ...extrude, depth } }, final)}
          />
          <Slider
            label="Extrude angle"
            value={extrude.angle}
            min={-180}
            max={180}
            step={1}
            disabled={disabled}
            readout={(v) => `${Math.round(v)}°`}
            valueText={(v) => `${Math.round(v)} degrees`}
            onChange={(angle, final) => update({ extrude: { ...extrude, angle } }, final)}
          />
        </>
      )}
    </Section>
  );
}
