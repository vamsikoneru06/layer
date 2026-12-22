"use client";

import {
  applyAutoAnimateMatch,
  applyCinemaGrade,
  applyTransitionAllScenes,
  exportSceneScriptNotesMarkdown,
  insertChapterTitleScene,
  insertCountdownScenes,
  insertLowerThird,
  insertProgressBar,
  insertSplitScreen,
  planAutoExitFades,
  planBatchTransitionSpeed,
  planKenBurnsAllFrames,
  planRippleDeleteScene,
  retimeVideo,
  runPlan,
  updateScene,
  type CinemaGradePreset,
  type EditorCore,
  type ScenePatch,
} from "@vash/engine";
import { LIMITS, type Doc, type Transition } from "@vash/schema";
import { Button } from "@/frontend/components/ui/button";
import { NumberField, Row, Section, SelectField } from "./fields";

const KINDS = [
  "none",
  "fade",
  "dissolve",
  "blur",
  "slide-left",
  "slide-right",
  "slide-up",
  "slide-down",
  "wipe-left",
  "wipe-right",
  "wipe-up",
  "wipe-down",
  "zoom-in",
  "zoom-out",
  "iris",
  "flip-horizontal",
  "flip-vertical",
] as const;
type Kind = (typeof KINDS)[number];

const KIND_LABEL: Record<Kind, string> = {
  none: "None",
  fade: "Fade",
  dissolve: "Dissolve",
  blur: "Blur",
  "slide-left": "Slide left",
  "slide-right": "Slide right",
  "slide-up": "Slide up",
  "slide-down": "Slide down",
  "wipe-left": "Wipe left",
  "wipe-right": "Wipe right",
  "wipe-up": "Wipe up",
  "wipe-down": "Wipe down",
  "zoom-in": "Zoom in",
  "zoom-out": "Zoom out",
  iris: "Iris circle",
  "flip-horizontal": "Flip horizontal",
  "flip-vertical": "Flip vertical",
};

const DEFAULT_MS = 500;

const kindOf = (t: Transition): Kind =>
  t.kind === "slide" ? `slide-${t.direction}` : t.kind === "wipe" ? `wipe-${t.direction}` : t.kind === "zoom" ? `zoom-${t.direction}` : t.kind === "flip" ? `flip-${t.direction}` : t.kind;

function toTransition(kind: Kind, durationMs: number): Transition {
  if (kind === "none") return { kind: "none" };
  if (kind === "fade" || kind === "dissolve" || kind === "blur" || kind === "iris") return { kind, durationMs };
  if (kind.startsWith("wipe-")) return { kind: "wipe", direction: kind.slice("wipe-".length) as "left" | "right" | "up" | "down", durationMs };
  if (kind.startsWith("zoom-")) return { kind: "zoom", direction: kind.slice("zoom-".length) as "in" | "out", durationMs };
  if (kind.startsWith("flip-")) return { kind: "flip", direction: kind.slice("flip-".length) as "horizontal" | "vertical", durationMs };
  return { kind: "slide", direction: kind.slice("slide-".length) as "left" | "right" | "up" | "down", durationMs };
}

function TransitionRows({ label, value, onChange }: { label: string; value: Transition; onChange: (t: Transition) => void }) {
  return (
    <>
      <Row label={label}>
        <div className="w-[132px]">
          <SelectField name={`${label} transition`} value={kindOf(value)} onChange={(k) => onChange(toTransition(k as Kind, value.kind === "none" ? DEFAULT_MS : value.durationMs))}>
            {KINDS.map((k) => (
              <option key={k} value={k}>
                {KIND_LABEL[k]}
              </option>
            ))}
          </SelectField>
        </div>
      </Row>
      {value.kind !== "none" && (
        <Row label={`${label} length`}>
          <div className="w-[132px]">
            <NumberField
              label=""
              suffix="s"
              name={`${label} transition length in seconds`}
              value={value.durationMs / 1000}
              min={LIMITS.transitionMsMin / 1000}
              max={LIMITS.transitionMsMax / 1000}
              step={0.1}
              digits={1}
              onCommit={(s) => onChange({ ...value, durationMs: Math.round(s * 1000) })}
            />
          </div>
        </Row>
      )}
    </>
  );
}

/** A scene's name. Saved on Enter or when leaving the field; Escape puts the old name back. */
function SceneName({ name, placeholder, onCommit }: { name: string; placeholder: string; onCommit: (name: string) => void }) {
  return (
    <input
      aria-label="Scene name"
      defaultValue={name}
      placeholder={placeholder}
      maxLength={LIMITS.nameChars}
      onBlur={(e) => {
        const next = e.currentTarget.value.trim();
        if (next !== name) onCommit(next);
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.currentTarget.blur();
        if (e.key === "Escape") {
          e.currentTarget.value = name;
          e.currentTarget.blur();
        }
      }}
      className="h-8 w-[132px] min-w-0 rounded-lg bg-field px-2.5 text-[13px] outline-none focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-text"
    />
  );
}

/** Settings of the scene being edited: its name, its length and how it comes in and goes out. */
export function SceneSection({ doc, core }: { doc: Doc; core: EditorCore }) {
  const video = doc.video;
  if (!video) return null;
  const index = video.current;
  const scene = video.scenes[index]!;
  const set = (patch: ScenePatch) => {
    const cmd = updateScene(core.doc, index, patch);
    if (cmd) core.dispatch(cmd);
  };
  return (
    <Section title={`Scene ${index + 1} of ${video.scenes.length}`}>
      <Row label="Name">
        {/* Keyed by the name, so an undo or a rename from the timeline shows in the field. */}
        <SceneName key={`${index}:${scene.name}`} name={scene.name} placeholder={`Scene ${index + 1}`} onCommit={(name) => set({ name })} />
      </Row>
      <Row label="Length">
        <div className="w-[132px]">
          <NumberField
            label=""
            suffix="s"
            name="Scene length in seconds"
            value={scene.durationMs / 1000}
            min={LIMITS.sceneMsMin / 1000}
            max={LIMITS.sceneMsMax / 1000}
            step={0.5}
            digits={1}
            onCommit={(s) => set({ durationMs: Math.round(s * 1000) })}
          />
        </div>
      </Row>
      <TransitionRows label="Enter" value={scene.enter} onChange={(enter) => set({ enter })} />
      <TransitionRows label="Exit" value={scene.exit} onChange={(exit) => set({ exit })} />
      <div className="flex flex-col gap-1.5 border-t border-line pt-2.5">
        <span className="text-[12px] font-medium text-muted">Broadcast & layout helpers</span>
        <div className="grid grid-cols-2 gap-1.5">
          <Button variant="secondary" size="sm" onClick={() => void insertLowerThird(core)}>
            Lower third
          </Button>
          <Button variant="secondary" size="sm" onClick={() => void insertProgressBar(core)}>
            Progress bar
          </Button>
          <Button variant="secondary" size="sm" onClick={() => void insertSplitScreen(core, "split-50")}>
            Split 50/50
          </Button>
          <Button variant="secondary" size="sm" onClick={() => void insertSplitScreen(core, "pip")}>
            PiP frame
          </Button>
          <Button variant="secondary" size="sm" disabled={video.scenes.length + 3 > LIMITS.scenes} onClick={() => void insertCountdownScenes(core, 3)}>
            3s Countdown
          </Button>
          <Button
            variant="secondary"
            size="sm"
            disabled={index === 0}
            onClick={() => {
              const cmd = applyAutoAnimateMatch(core.doc);
              if (cmd) core.dispatch(cmd);
              else core.setChrome({ notice: "Give matching layers the same name in adjacent scenes to auto-animate." });
            }}
          >
            Morph prev scene
          </Button>
        </div>
        <span className="pt-1 text-[12px] font-medium text-muted">Cinema grades</span>
        <div className="grid grid-cols-2 gap-1.5">
          {(
            [
              { id: "teal-orange", label: "Teal & Orange" },
              { id: "kodak-warm", label: "Kodak Warm" },
              { id: "bleach-bypass", label: "Bleach Bypass" },
              { id: "fuji-soft", label: "Fuji Matte" },
            ] as const satisfies readonly { id: CinemaGradePreset; label: string }[]
          ).map((g) => (
            <Button
              key={g.id}
              variant="secondary"
              size="sm"
              onClick={() => {
                const cmd = applyCinemaGrade(core.doc, g.id);
                if (cmd) core.dispatch(cmd);
                else core.setChrome({ notice: "Add a photo or video frame to grade." });
              }}
            >
              {g.label}
            </Button>
          ))}
        </div>
        <div className="grid grid-cols-3 gap-1.5 pt-1">
          <Button variant="secondary" size="sm" onClick={() => { const cmd = retimeVideo(core.doc, 0.75); if (cmd) core.dispatch(cmd); }}>
            0.75× pace
          </Button>
          <Button variant="secondary" size="sm" onClick={() => { const cmd = retimeVideo(core.doc, 1.25); if (cmd) core.dispatch(cmd); }}>
            1.25× pace
          </Button>
          <Button variant="secondary" size="sm" disabled={video.scenes.length <= 1} onClick={() => { const cmd = planRippleDeleteScene(core.doc, index); if (cmd) core.dispatch(cmd); }}>
            Ripple del
          </Button>
          <Button variant="secondary" size="sm" disabled={video.scenes.length >= LIMITS.scenes} onClick={() => void insertChapterTitleScene(core)}>
            Chapter card
          </Button>
          <Button variant="secondary" size="sm" onClick={() => { const cmd = applyTransitionAllScenes(core.doc, scene.enter, scene.exit); if (cmd) core.dispatch(cmd); }}>
            Sync trans all
          </Button>
          <Button variant="secondary" size="sm" onClick={() => runPlan(core, planKenBurnsAllFrames(core.doc, 0.14, core.mode))}>
            Ken Burns all
          </Button>
          <Button variant="secondary" size="sm" onClick={() => runPlan(core, planAutoExitFades(core.doc, 300, core.mode))}>
            Auto exit fades
          </Button>
          <Button variant="secondary" size="sm" onClick={() => runPlan(core, planBatchTransitionSpeed(core.doc, 450, core.mode))}>
            0.45s cuts
          </Button>
        </div>
        <div className="flex flex-col gap-1 pt-1">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-medium text-muted">Director script notes</span>
            <button
              type="button"
              onClick={() => {
                const md = exportSceneScriptNotesMarkdown(core.doc);
                const blob = new Blob([md], { type: "text/markdown" });
                const url = URL.createObjectURL(blob);
                const a = Object.assign(document.createElement("a"), {
                  href: url,
                  download: `${(core.doc.meta.title || "script").replace(/\s+/g, "-")}-script.md`,
                });
                a.click();
                setTimeout(() => URL.revokeObjectURL(url), 5000);
              }}
              className="text-[10px] font-medium text-muted hover:text-text"
            >
              Export .md
            </button>
          </div>
          <textarea
            rows={2}
            maxLength={1000}
            aria-label="Scene script notes"
            placeholder="Add voiceover cues or direction notes for this scene..."
            value={scene.notes ?? ""}
            onChange={(e) => set({ notes: e.target.value })}
            className="w-full resize-none rounded-lg border-[.5px] border-line bg-field px-2 py-1.5 text-[12px] text-text outline-none focus:border-text/40"
          />
        </div>
      </div>
      <p className="text-[12px] text-muted">Transitions fade, dissolve, blur, wipe, zoom, flip, open as a circle or slide. A video can be up to {LIMITS.videoMsMax / 1000} seconds long.</p>
    </Section>
  );
}
