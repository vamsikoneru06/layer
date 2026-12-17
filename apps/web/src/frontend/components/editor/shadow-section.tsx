"use client";

import { LIMITS, type Node, type Shadow } from "@vash/schema";
import { shadowFromAngle } from "@vash/engine";
import { Button } from "@/frontend/components/ui/button";
import { ColorField, NumberField, Row, Section, Slider, Switch } from "./fields";

/** What a layer gets when its shadow is switched on: a soft shadow, 25% black, a little below the layer. */
const DEFAULT_SHADOW: Shadow = { color: "#00000040", blur: 24, offsetX: 0, offsetY: 8 };

/** A drop shadow for any layer. The colour field keeps the alpha, so opacity is set in its picker. */
export function ShadowSection({ node, disabled, update }: { node: Node; disabled: boolean; update: (patch: Record<string, unknown>, final?: boolean) => void }) {
  const s = node.shadow;
  return (
    <Section title="Shadow" collapsible defaultOpen={s !== null}>
      <Row label="Show shadow">
        <Switch label="Shadow" checked={!!s} disabled={disabled} onChange={(on) => update({ shadow: on ? { ...DEFAULT_SHADOW } : null })} />
      </Row>
      <div className="grid grid-cols-2 gap-1">
        {(
          [
            { label: "Soft float", val: { color: "#00000038", blur: 28, offsetX: 0, offsetY: 12 } },
            { label: "Hard card", val: { color: "#1D1D1F", blur: 0, offsetX: 6, offsetY: 6 } },
            { label: "Long cast", val: { color: "#00000044", blur: 36, offsetX: 14, offsetY: 20 } },
            { label: "Contact", val: { color: "#00000050", blur: 10, offsetX: 0, offsetY: 4 } },
          ] as const
        ).map((p) => (
          <button
            key={p.label}
            type="button"
            disabled={disabled}
            onClick={() => update({ shadow: { ...p.val } })}
            className="h-7 rounded-lg bg-field px-2 text-[11px] font-medium hover:bg-line disabled:opacity-45"
          >
            {p.label}
          </button>
        ))}
      </div>
      {s && (
        <>
          <ColorField name="Shadow" value={s.color} disabled={disabled} onChange={(color, final) => update({ shadow: { ...s, color } }, final)} />
          <Slider
            label="Blur"
            value={s.blur}
            min={0}
            max={LIMITS.shadowBlurMax}
            step={1}
            disabled={disabled}
            readout={(v) => String(Math.round(v))}
            valueText={(v) => `${Math.round(v)} pixels`}
            onChange={(blur, final) => update({ shadow: { ...s, blur } }, final)}
          />
          <div className="grid grid-cols-2 gap-2">
            <NumberField
              label="X"
              name="Shadow X offset"
              value={s.offsetX}
              min={-LIMITS.shadowOffsetMax}
              max={LIMITS.shadowOffsetMax}
              disabled={disabled}
              onCommit={(offsetX) => update({ shadow: { ...s, offsetX } })}
            />
            <NumberField
              label="Y"
              name="Shadow Y offset"
              value={s.offsetY}
              min={-LIMITS.shadowOffsetMax}
              max={LIMITS.shadowOffsetMax}
              disabled={disabled}
              onCommit={(offsetY) => update({ shadow: { ...s, offsetY } })}
            />
          </div>
          <Slider
            label="Light angle"
            value={Math.round(((Math.atan2(s.offsetY, s.offsetX) * 180) / Math.PI + 360) % 360)}
            min={0}
            max={359}
            step={5}
            disabled={disabled}
            readout={(v) => `${Math.round(v)} deg`}
            onChange={(angle, final) => {
              const dist = Math.max(4, Math.round(Math.hypot(s.offsetX, s.offsetY)));
              update({ shadow: shadowFromAngle(angle, dist, s.blur, s.color) }, final);
            }}
          />
          <Button
            variant="secondary"
            size="sm"
            disabled={disabled}
            onClick={() => update({ shadow: { color: "#00000028", blur: 32, offsetX: 0, offsetY: 16 } })}
          >
            Deep studio elevation
          </Button>
        </>
      )}
    </Section>
  );
}
