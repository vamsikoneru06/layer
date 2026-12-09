"use client";

import { FX_PRESETS, fxPresetMeta, updateFx, type Editor, type FxPresetMeta } from "@vash/engine";
import { defaultLayerFx, type FxKind } from "@vash/schema";
import { Sparkles } from "lucide-react";
import { useEffect, useState } from "react";
import { cn } from "@/frontend/lib/utils";
import { ColorField, Row, Segmented, Slider } from "./fields";

type Category = "All" | FxPresetMeta["category"];
const CATEGORIES: readonly Category[] = ["All", "Lighting", "Lens", "Stylize", "Film", "Particles"];

/** Glow, halation, prism, glitch, light rays and film effects for one layer or the whole scene. */
export function FxPanel({ editor }: { editor: Editor | null }) {
  const [tick, setTick] = useState(0);
  const [category, setCategory] = useState<Category>("All");
  const [scope, setScope] = useState<"layer" | "scene">("layer");

  useEffect(() => {
    if (!editor) return;
    return editor.subscribe(() => setTick((n) => n + 1));
  }, [editor]);
  void tick;

  const doc = editor?.core.doc;
  const video = doc?.video;
  const selection = editor?.getState().selection ?? [];
  const selectedId = selection.length === 1 ? selection[0]! : null;
  const activeScene = video?.scenes[video.current];
  const effectiveScope = selectedId ? scope : "scene";
  const targetId = effectiveScope === "layer" && selectedId ? selectedId : activeScene?.id ?? null;
  const currentFx = (targetId && video?.fx?.[targetId]) || defaultLayerFx();
  const activeMeta = currentFx.kind !== "none" ? fxPresetMeta(currentFx.kind) : undefined;

  const setFx = (patch: Partial<typeof currentFx>) => {
    if (!editor || !targetId) return;
    const cmd = updateFx(editor.core.doc, targetId, patch);
    if (cmd) editor.core.dispatch(cmd);
  };

  const toggleKind = (meta: FxPresetMeta) => {
    if (currentFx.kind === meta.kind) {
      setFx({ kind: "none" });
    } else {
      setFx({
        kind: meta.kind,
        intensity: meta.defaultIntensity,
        secondary: meta.defaultSecondary,
        color: meta.defaultColor,
      });
    }
  };

  const visible = FX_PRESETS.filter((p) => category === "All" || p.category === category);

  return (
    <>
      <h2 className="flex items-center gap-1.5 text-[15px] font-semibold">
        <Sparkles aria-hidden className="size-4" />
        Effects
      </h2>
      {selectedId ? (
        <Segmented
          name="Effect target"
          value={effectiveScope}
          options={[
            { value: "layer", label: "Layer" },
            { value: "scene", label: "Scene" },
          ]}
          onChange={(v) => setScope(v)}
        />
      ) : (
        <p className="text-[12px] text-muted">Applies to the whole scene. Select a layer to add an effect to just that layer.</p>
      )}

      {currentFx.kind !== "none" && activeMeta && (
        <div className="flex flex-col gap-2.5 rounded-xl bg-field p-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[13px] font-semibold">{activeMeta.label}</span>
            <button type="button" onClick={() => setFx({ kind: "none" })} className="text-[12px] text-muted hover:text-text">
              Clear
            </button>
          </div>
          <Slider label="Intensity" value={currentFx.intensity} min={0} max={1} step={0.02} onChange={(intensity) => setFx({ intensity })} />
          <Slider
            label={activeMeta.secondaryLabel}
            value={currentFx.secondary}
            min={0}
            max={1}
            step={0.02}
            onChange={(secondary) => setFx({ secondary })}
          />
          <Row label="Tint">
            <div className="w-[120px]">
              <ColorField name="Effect tint" value={currentFx.color} onChange={(color) => setFx({ color })} />
            </div>
          </Row>
        </div>
      )}

      <div role="group" aria-label="Effect category" className="flex flex-wrap gap-1">
        {CATEGORIES.map((c) => (
          <button
            key={c}
            type="button"
            aria-pressed={category === c}
            onClick={() => setCategory(c)}
            className={cn(
              "h-7 rounded-lg px-2 text-[11px] font-medium transition",
              category === c ? "bg-text text-bg" : "bg-field text-muted hover:bg-line hover:text-text",
            )}
          >
            {c}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-2 gap-1.5">
        {visible.map((preset) => {
          const active = currentFx.kind === (preset.kind as FxKind);
          return (
            <button
              key={preset.kind}
              type="button"
              disabled={!targetId}
              aria-pressed={active}
              title={preset.description}
              onClick={() => toggleKind(preset)}
              className={cn(
                "flex flex-col gap-0.5 rounded-xl bg-field px-2.5 py-2 text-left transition hover:bg-line active:scale-[.98] disabled:opacity-45",
                active && "shadow-[inset_0_0_0_1.5px_var(--text)]",
              )}
            >
              <span className="text-[12px] font-semibold">{preset.label}</span>
              <span className="line-clamp-2 text-[10px] leading-tight text-muted">{preset.category}</span>
            </button>
          );
        })}
      </div>
    </>
  );
}
