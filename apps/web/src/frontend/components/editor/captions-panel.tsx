"use client";

import {
  addCaptionCue,
  auditCaptionsTiming,
  CAPTION_STYLE_PRESETS,
  exportCaptionsTranscript,
  exportCaptionsVtt,
  formatSrt,
  mergeAdjacentCaptions,
  newNodeId,
  parseSrt,
  parseSrtOrVtt,
  planFixCaptionTimingAndMinDur,
  planTransformCaptionCase,
  regroup,
  removeCaptionCue,
  runPlan,
  sceneClipFrames,
  setCaptions,
  shiftAllCaptionsMs,
  splitLongCaptions,
  stripCaptionFillerWords,
  timelineDuration,
  updateCaptionCue,
  updateCaptionStyle,
  groupWords,
  type Editor,
} from "@vash/engine";
import { defaultCaptionStyle, FONT_FAMILIES, LIMITS, type CaptionCue, type CaptionStyle, type Doc } from "@vash/schema";
import { Captions as CaptionsIcon, Download, Loader2, Plus, Trash2, Upload, X } from "lucide-react";
import { useEffect, useRef, useState, type RefObject } from "react";
import { DOWNLOAD_MB } from "@/frontend/lib/captions/model";
import { CAPTION_LANGUAGES, decodeClipAudio, scriptFamily, transcribe, videoSoundtrack, whisperWorker, type TranscribeProgress } from "@/frontend/lib/captions/transcribe";
import type { createImageLoader } from "@/frontend/lib/images";
import { cn } from "@/frontend/lib/utils";
import { formatTime } from "@/frontend/lib/video-playback";
import { ColorField, NumberField, Row, Segmented, SelectField, Slider, Switch } from "./fields";
import { FONT_FACES } from "./font-faces";
import { changer } from "./properties-panel";
import type { PlayerHandle } from "./timeline-bar";

type Media = ReturnType<typeof createImageLoader>;

/** A caption file is text; anything this big isn't one. */
const SRT_MAX_BYTES = 1_000_000;

const WEIGHT_NAMES: Record<number, string> = { 100: "Thin", 200: "Extra light", 300: "Light", 400: "Regular", 500: "Medium", 600: "Semibold", 700: "Bold", 800: "Extra bold", 900: "Black" };

const nearestWeight = (family: string, weight: number): number => {
  const weights = FONT_FACES[family]?.weights ?? [400];
  return weights.reduce((best, w) => (Math.abs(w - weight) < Math.abs(best - weight) ? w : best), weights[0]!);
};

/** Ready-made looks. Each keeps the font size, position and words per caption the user chose. */
const LOOKS: readonly { name: string; patch: (s: CaptionStyle) => Partial<CaptionStyle> }[] = [
  {
    name: "Bold",
    patch: (s) => ({ font: { family: "Montserrat", weight: 800, style: "normal" }, color: "#FFFFFF", highlight: "#FFD60A", background: null, outline: { color: "#000000", width: Math.max(2, Math.round(s.size / 12)) }, shadow: true, uppercase: true }),
  },
  {
    name: "Clean",
    patch: () => ({ font: { family: "Inter", weight: 600, style: "normal" }, color: "#FFFFFF", highlight: null, background: null, outline: null, shadow: true, uppercase: false }),
  },
  {
    name: "Boxed",
    patch: () => ({ font: { family: "Inter", weight: 700, style: "normal" }, color: "#FFFFFF", highlight: null, background: "#000000B3", outline: null, shadow: false, uppercase: false }),
  },
  {
    name: "Loud",
    patch: (s) => ({ font: { family: "Anton", weight: 400, style: "normal" }, color: "#FFFFFF", highlight: "#34C759", background: null, outline: { color: "#000000", width: Math.max(2, Math.round(s.size / 10)) }, shadow: true, uppercase: true }),
  },
];

/** Every clip in the video, once each. */
function clipIds(doc: Doc): string[] {
  const ids = new Set<string>();
  doc.video?.scenes.forEach((_, i) => sceneClipFrames(doc, i).forEach((c) => ids.add(c.assetId)));
  return [...ids];
}

type Run = { phase: "prepare" } | ({ phase: TranscribeProgress["phase"] } & Pick<TranscribeProgress, "done">);

/** Auto captions from the clips' speech, their look, and the captions themselves. */
export function CaptionsPanel({ editor, media, player }: { editor: Editor | null; media: Media | null; player?: RefObject<PlayerHandle | null> }) {
  const [, setTick] = useState(0);
  const [language, setLanguage] = useState<string>("");
  const [run, setRun] = useState<Run | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const abort = useRef<AbortController | null>(null);
  const srtInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!editor) return;
    return editor.subscribe(() => setTick((n) => n + 1));
  }, [editor]);
  // Leaving the panel stops a run that's still going.
  useEffect(() => () => abort.current?.abort(), []);
  // While the panel is open the paused canvas shows the caption at the playhead, following it as it moves.
  useEffect(() => {
    if (!editor) return;
    const follow = () => editor.showCaptionsAt(player?.current?.timeMs() ?? 0);
    follow();
    const timer = window.setInterval(follow, 150);
    return () => {
      window.clearInterval(timer);
      editor.showCaptionsAt(null);
    };
  }, [editor, player]);

  const doc = editor?.core.doc;
  const video = doc?.video;
  if (!editor || !doc || !video) return null;
  const captions = video.captions;
  const hasClips = clipIds(doc).length > 0;
  const change = changer(editor.core);
  const style = captions?.style;
  const setStyle = (patch: Partial<CaptionStyle>, final = true) => {
    const cmd = updateCaptionStyle(editor.core.doc, patch);
    if (cmd) change(cmd, final);
  };
  const playhead = () => Math.round(player?.current?.timeMs() ?? 0);
  const seek = (ms: number) => player?.current?.seek(ms);

  async function generate() {
    if (!editor || !media || run) return;
    const controller = new AbortController();
    abort.current = controller;
    setMessage(null);
    setRun({ phase: "prepare" });
    const recogniser = whisperWorker();
    try {
      const start = editor.core.doc;
      const ids = clipIds(start);
      await media.ready(ids);
      const sounds = new Map<string, Float32Array | null>();
      const audio = async (id: string) => {
        if (!sounds.has(id)) {
          const file = media.clipFile(id);
          sounds.set(id, file ? await decodeClipAudio(file) : null);
        }
        return sounds.get(id)!;
      };
      const track = await videoSoundtrack(start, audio);
      if (controller.signal.aborted) return;
      if (!track) {
        setMessage("None of the clips has sound, so there's nothing to caption. You can still type captions below.");
        return;
      }
      const words = await transcribe(track, recogniser, {
        language: language || null,
        signal: controller.signal,
        onProgress: (p) => setRun({ phase: p.phase, done: p.done }),
      });
      if (words.length === 0) {
        setMessage("No speech was found in the clips. If someone does speak, try picking the language.");
        return;
      }
      const now = editor.core.doc;
      const base = now.video?.captions?.style ?? defaultCaptionStyle(now.artboard.width);
      const family = scriptFamily(words);
      const look = family && base.font.family !== family ? { ...base, font: { family, weight: nearestWeight(family, base.font.weight), style: "normal" as const } } : base;
      const cmd = setCaptions(now, { style: look, cues: groupWords(words, look.maxWords, newNodeId) });
      if (cmd) editor.core.dispatch(cmd);
    } catch (err) {
      if (!controller.signal.aborted) setMessage(`Captions couldn't be made: ${err instanceof Error ? err.message : "something went wrong"}. Try again.`);
    } finally {
      recogniser.close();
      if (abort.current === controller) abort.current = null;
      setRun(null);
    }
  }

  /** Replaces the captions with a .srt or .vtt file's, keeping their look. */
  async function importSrt(file: File) {
    if (file.size > SRT_MAX_BYTES) {
      setMessage("That file is too big for captions. Pick a .srt or .vtt file under 1 MB.");
      return;
    }
    const cues = /\.vtt$/i.test(file.name) ? parseSrtOrVtt(await file.text()) : parseSrt(await file.text(), newNodeId);
    if (cues.length === 0) {
      setMessage("No captions were found in that file. Check that it's a .srt or .vtt file.");
      return;
    }
    const now = editor!.core.doc;
    const cmd = setCaptions(now, { style: now.video?.captions?.style ?? defaultCaptionStyle(now.artboard.width), cues });
    if (cmd) editor!.core.dispatch(cmd);
    setMessage(`Imported ${cues.length} ${cues.length === 1 ? "caption" : "captions"}.`);
  }

  const exportFile = (kind: "srt" | "vtt") => {
    if (!captions) return;
    const blob = kind === "srt" ? new Blob([formatSrt(captions.cues)], { type: "application/x-subrip" }) : new Blob([exportCaptionsVtt(captions.cues)], { type: "text/vtt" });
    const url = URL.createObjectURL(blob);
    const a = Object.assign(document.createElement("a"), { href: url, download: `captions.${kind}` });
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const addAtPlayhead = () => {
    const startMs = Math.min(playhead(), Math.max(0, timelineDuration(video) - 100));
    const cue: CaptionCue = { id: newNodeId(), startMs, endMs: startMs + 2000, text: "New caption" };
    const cmd = captions ? addCaptionCue(editor.core.doc, cue) : setCaptions(editor.core.doc, { style: defaultCaptionStyle(doc.artboard.width), cues: [cue] });
    if (cmd) editor.core.dispatch(cmd);
  };

  return (
    <>
      <h2 className="flex items-center gap-1.5 text-[15px] font-semibold">
        <CaptionsIcon aria-hidden className="size-4" />
        Captions
      </h2>

      {run ? (
        <Progress run={run} onCancel={() => abort.current?.abort()} />
      ) : (
        <section className="flex flex-col gap-2">
          <p className="text-[12px] text-muted">
            {hasClips
              ? "Captions are made from the speech in your clips, on this device. Your audio isn't uploaded."
              : "Add a video clip with speech to make captions from it, or type captions yourself."}
          </p>
          {hasClips && (
            <>
              <SelectField name="Spoken language" value={language} onChange={setLanguage}>
                {CAPTION_LANGUAGES.map((l) => (
                  <option key={l.code ?? ""} value={l.code ?? ""}>
                    {l.label}
                  </option>
                ))}
              </SelectField>
              <button
                type="button"
                disabled={!media}
                onClick={() => void generate()}
                className="flex h-9 items-center justify-center gap-1.5 rounded-xl bg-text text-[13px] font-medium text-bg transition hover:opacity-85 disabled:opacity-40"
              >
                <CaptionsIcon aria-hidden className="size-4" />
                {captions ? "Make captions again" : "Make captions"}
              </button>
              <p className="text-[11px] text-muted">
                The first time, your browser downloads the speech model from VASH (about {DOWNLOAD_MB} MB) and keeps it for next time.
                {captions && " Making them again replaces the captions below and keeps their look."}
              </p>
            </>
          )}
          <div className="grid grid-cols-3 gap-1.5">
            <button
              type="button"
              onClick={() => srtInput.current?.click()}
              className="flex h-8 items-center justify-center gap-1.5 rounded-lg bg-field text-[12px] font-medium hover:bg-line"
            >
              <Upload aria-hidden className="size-3.5" />
              Import
            </button>
            <button
              type="button"
              onClick={() => exportFile("srt")}
              aria-label="Export captions as .srt"
              disabled={!captions}
              className="flex h-8 items-center justify-center gap-1.5 rounded-lg bg-field text-[12px] font-medium hover:bg-line disabled:opacity-40"
            >
              <Download aria-hidden className="size-3.5" />
              .srt
            </button>
            <button
              type="button"
              onClick={() => exportFile("vtt")}
              aria-label="Export captions as .vtt"
              disabled={!captions}
              className="flex h-8 items-center justify-center gap-1.5 rounded-lg bg-field text-[12px] font-medium hover:bg-line disabled:opacity-40"
            >
              <Download aria-hidden className="size-3.5" />
              .vtt
            </button>
          </div>
          <input
            ref={srtInput}
            type="file"
            accept=".srt,.vtt,application/x-subrip,text/vtt"
            aria-label="Import a .srt or .vtt caption file"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (file) void importSrt(file);
            }}
          />
          {captions && <p className="text-[11px] text-muted">Importing replaces the captions below and keeps their look.</p>}
          {message && (
            <p role="status" className="rounded-lg bg-field px-2.5 py-2 text-[12px]">
              {message}
            </p>
          )}
        </section>
      )}

      {style && captions && (
        <>
          <Preview editor={editor} at={captions.cues.find((c) => c.startMs <= playhead() && playhead() < c.endMs) ?? captions.cues[0]} />

          <section className="flex flex-col gap-2 border-t-[.5px] border-line pt-3">
            <h3 className="text-[12px] font-medium text-muted">Look</h3>
            <div className="grid grid-cols-4 gap-1.5">
              {LOOKS.map((l) => {
                const p = l.patch(style);
                return (
                  <button
                    key={l.name}
                    type="button"
                    onClick={() => setStyle(p)}
                    style={{ fontFamily: `"${p.font!.family}"`, fontWeight: p.font!.weight }}
                    className="h-8 truncate rounded-lg bg-field px-1 text-[12px] transition hover:bg-line active:scale-[.97]"
                  >
                    {l.name}
                  </button>
                );
              })}
            </div>
            <SelectField
              name="Caption font"
              searchable
              value={style.font.family}
              style={{ fontFamily: `"${style.font.family}"` }}
              onChange={(family) => setStyle({ font: { family, weight: nearestWeight(family, style.font.weight), style: "normal" } })}
            >
              {FONT_FAMILIES.map((f) => (
                <option key={f} value={f} style={{ fontFamily: `"${f}"` }}>
                  {f}
                </option>
              ))}
            </SelectField>
            <div className="grid grid-cols-2 gap-2">
              <SelectField
                name="Caption weight"
                value={String(style.font.weight)}
                disabled={(FONT_FACES[style.font.family]?.weights.length ?? 1) < 2}
                onChange={(v) => setStyle({ font: { ...style.font, weight: Number(v) } })}
              >
                {(FONT_FACES[style.font.family]?.weights ?? [400]).map((w) => (
                  <option key={w} value={w}>
                    {WEIGHT_NAMES[w] ?? w}
                  </option>
                ))}
              </SelectField>
              <NumberField label="Aa" name="Caption size" value={style.size} min={LIMITS.captionSizeMin} max={LIMITS.captionSizeMax} onCommit={(size) => setStyle({ size })} />
            </div>
            <Row label="Capital letters">
              <Switch label="Capital letters" checked={style.uppercase} onChange={(uppercase) => setStyle({ uppercase })} />
            </Row>
          </section>

          <section className="flex flex-col gap-2 border-t-[.5px] border-line pt-3">
            <h3 className="text-[12px] font-medium text-muted">Colours</h3>
            <ColorField name="Caption text" value={style.color} onChange={(color, final) => setStyle({ color }, final)} />
            <Toggle label="Highlight the word being said" on={style.highlight !== null} onChange={(on) => setStyle({ highlight: on ? "#FFD60A" : null })}>
              {style.highlight !== null && <ColorField name="Highlight" value={style.highlight} onChange={(highlight, final) => setStyle({ highlight }, final)} />}
            </Toggle>
            <Toggle label="Box behind the text" on={style.background !== null} onChange={(on) => setStyle({ background: on ? "#000000B3" : null })}>
              {style.background !== null && <ColorField name="Box" value={style.background} onChange={(background, final) => setStyle({ background }, final)} />}
            </Toggle>
            <Toggle label="Outline" on={style.outline !== null} onChange={(on) => setStyle({ outline: on ? { color: "#000000", width: Math.max(2, Math.round(style.size / 12)) } : null })}>
              {style.outline && (
                <div className="grid grid-cols-[1fr_88px] gap-2">
                  <ColorField name="Outline" value={style.outline.color} onChange={(color, final) => setStyle({ outline: { ...style.outline!, color } }, final)} />
                  <NumberField label="W" name="Outline width" value={style.outline.width} min={1} max={40} onCommit={(width) => setStyle({ outline: { ...style.outline!, width } })} />
                </div>
              )}
            </Toggle>
            <Row label="Shadow">
              <Switch label="Shadow" checked={style.shadow} onChange={(shadow) => setStyle({ shadow })} />
            </Row>
          </section>

          <section className="flex flex-col gap-2 border-t-[.5px] border-line pt-3">
            <h3 className="text-[12px] font-medium text-muted">Placement</h3>
            <Segmented
              name="Caption position"
              value={style.position}
              options={[
                { value: "top", label: "Top" },
                { value: "middle", label: "Middle" },
                { value: "bottom", label: "Bottom" },
              ]}
              onChange={(position) => setStyle({ position })}
            />
            <Slider label="Distance from edge" value={style.margin} min={0} max={0.4} step={0.01} disabled={style.position === "middle"} onChange={(margin, final) => setStyle({ margin }, final)} />
            <Slider
              label="Words at a time"
              value={style.maxWords}
              min={LIMITS.captionMaxWordsMin}
              max={8}
              step={1}
              readout={(v) => String(v)}
              valueText={(v) => `${v} words`}
              onChange={(maxWords, final) => {
                if (!final) return setStyle({ maxWords }, false);
                if (editor.core.history.inTransaction) editor.core.cancelTransaction();
                const now = editor.core.doc.video?.captions;
                const cmd = now && setCaptions(editor.core.doc, regroup(now, maxWords, newNodeId));
                if (cmd) editor.core.dispatch(cmd);
              }}
            />
          </section>
        </>
      )}

      {(captions || !hasClips) && (
        <section className="flex flex-col gap-2 border-t-[.5px] border-line pt-3">
          <div className="flex flex-wrap items-center justify-between gap-1.5">
            <h3 className="text-[12px] font-medium text-muted">{captions ? `Captions (${captions.cues.length})` : "Captions"}</h3>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={addAtPlayhead}
                disabled={!!captions && captions.cues.length >= LIMITS.captionCuesMax}
                className="flex h-7 items-center gap-1 rounded-lg bg-field px-2 text-[11px] font-medium hover:bg-line disabled:opacity-40"
              >
                <Plus aria-hidden className="size-3" />
                Add at playhead
              </button>
            </div>
          </div>
          {captions && captions.cues.length > 0 && (() => {
            const stats = auditCaptionsTiming(captions.cues);
            return (
              <div className="flex flex-col gap-1.5">
                <p className="text-[11px] tabular-nums text-muted">
                  {stats.words} words · ~{stats.avgWpm} wpm{stats.longCues > 0 ? ` · ${stats.longCues} long` : ""}
                </p>
                <div className="flex flex-wrap gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      const next = splitLongCaptions(captions.cues, 42);
                      const cmd = setCaptions(editor.core.doc, { ...captions, cues: next });
                      if (cmd) editor.core.dispatch(cmd);
                    }}
                    className="h-6 rounded-md bg-field px-2 text-[11px] font-medium hover:bg-line"
                  >
                    Split long
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const next = mergeAdjacentCaptions(captions.cues, 250);
                      const cmd = setCaptions(editor.core.doc, { ...captions, cues: next });
                      if (cmd) editor.core.dispatch(cmd);
                    }}
                    className="h-6 rounded-md bg-field px-2 text-[11px] font-medium hover:bg-line"
                  >
                    Merge close
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const next = shiftAllCaptionsMs(captions.cues, -250);
                      const cmd = setCaptions(editor.core.doc, { ...captions, cues: next });
                      if (cmd) editor.core.dispatch(cmd);
                    }}
                    className="h-6 rounded-md bg-field px-2 text-[11px] font-medium hover:bg-line"
                  >
                    -0.25s
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const next = shiftAllCaptionsMs(captions.cues, 250);
                      const cmd = setCaptions(editor.core.doc, { ...captions, cues: next });
                      if (cmd) editor.core.dispatch(cmd);
                    }}
                    className="h-6 rounded-md bg-field px-2 text-[11px] font-medium hover:bg-line"
                  >
                    +0.25s
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-1">
                  {CAPTION_STYLE_PRESETS.map((cp) => (
                    <button
                      key={cp.id}
                      type="button"
                      onClick={() => setStyle(cp.patch)}
                      className="h-6 rounded-md bg-field px-2 text-left text-[11px] font-medium hover:bg-line"
                    >
                      {cp.label}
                    </button>
                  ))}
                </div>
              </div>
            );
          })()}
          {captions && captions.cues.length > 0 && (
            <div className="flex flex-col gap-1.5 rounded-xl bg-bg2 p-2">
              <span className="text-[11px] font-medium text-muted">Clean & export transcript</span>
              <div className="grid grid-cols-2 gap-1">
                <button
                  type="button"
                  onClick={() => runPlan(editor.core, stripCaptionFillerWords(editor.core.doc, editor.core.mode))}
                  className="h-6 rounded-md bg-field px-2 text-[11px] font-medium hover:bg-line"
                >
                  Strip fillers
                </button>
                <button
                  type="button"
                  onClick={() => runPlan(editor.core, planFixCaptionTimingAndMinDur(editor.core.doc, 900, editor.core.mode))}
                  className="h-6 rounded-md bg-field px-2 text-[11px] font-medium hover:bg-line"
                >
                  Fix min timing
                </button>
                <button
                  type="button"
                  onClick={() => runPlan(editor.core, planTransformCaptionCase(editor.core.doc, "sentence", editor.core.mode))}
                  className="h-6 rounded-md bg-field px-2 text-[11px] font-medium hover:bg-line"
                >
                  Sentence case
                </button>
                <button
                  type="button"
                  onClick={() => runPlan(editor.core, planTransformCaptionCase(editor.core.doc, "title", editor.core.mode))}
                  className="h-6 rounded-md bg-field px-2 text-[11px] font-medium hover:bg-line"
                >
                  Title case
                </button>
                {(["markdown", "txt"] as const).map((fmt) => (
                  <button
                    key={fmt}
                    type="button"
                    onClick={() => {
                      const out = exportCaptionsTranscript(editor.core.doc, fmt);
                      if (!out) return;
                      const blob = new Blob([out], { type: "text/plain" });
                      const url = URL.createObjectURL(blob);
                      const a = Object.assign(document.createElement("a"), {
                        href: url,
                        download: `${(doc.meta.title || "transcript").replace(/\s+/g, "-")}.${fmt === "markdown" ? "md" : "txt"}`,
                      });
                      a.click();
                      setTimeout(() => URL.revokeObjectURL(url), 5000);
                    }}
                    className="h-6 rounded-md bg-field px-2 text-[11px] font-medium hover:bg-line"
                  >
                    .{fmt === "markdown" ? "md" : "txt"} notes
                  </button>
                ))}
              </div>
            </div>
          )}
          {captions?.cues.map((cue) => (
            <CueRow key={cue.id} cue={cue} uppercase={style?.uppercase ?? false} editor={editor} onSeek={() => seek(cue.startMs)} />
          ))}
          {captions && (
            <button
              type="button"
              onClick={() => {
                const cmd = setCaptions(editor.core.doc, null);
                if (cmd) editor.core.dispatch(cmd);
              }}
              className="flex h-8 items-center justify-center gap-1.5 rounded-lg text-[12px] text-muted hover:bg-field hover:text-text"
            >
              <Trash2 aria-hidden className="size-3.5" />
              Remove all captions
            </button>
          )}
        </section>
      )}
    </>
  );
}

function Progress({ run, onCancel }: { run: Run; onCancel: () => void }) {
  const label = run.phase === "prepare" ? "Reading the clips' sound" : run.phase === "download" ? "Downloading the speech model" : "Listening for speech";
  const done = run.phase === "prepare" ? null : run.done;
  return (
    <section className="flex flex-col gap-2 rounded-xl bg-field p-3" aria-live="polite">
      <div className="flex items-center justify-between gap-2 text-[12px]">
        <span className="flex items-center gap-1.5 font-medium">
          <Loader2 aria-hidden className="size-3.5 animate-spin motion-reduce:animate-none" />
          {label}
        </span>
        {done !== null && <span className="tabular-nums text-muted">{Math.round(done * 100)}%</span>}
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-line" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={done === null ? undefined : Math.round(done * 100)}>
        <div className="h-full rounded-full bg-text transition-[width]" style={{ width: `${done === null ? 8 : Math.max(4, done * 100)}%` }} />
      </div>
      <p className="text-[11px] text-muted">This runs on your device, so a long video can take a few minutes. You can keep editing.</p>
      <button type="button" onClick={onCancel} className="flex h-7 items-center justify-center gap-1 self-start rounded-lg px-2 text-[12px] text-muted hover:bg-line hover:text-text">
        <X aria-hidden className="size-3.5" />
        Cancel
      </button>
    </section>
  );
}

function Toggle({ label, on, onChange, children }: { label: string; on: boolean; onChange: (on: boolean) => void; children?: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <Row label={label}>
        <Switch label={label} checked={on} onChange={onChange} />
      </Row>
      {children}
    </div>
  );
}

/** One caption: its time (click to go there), its text to fix, and delete. */
function CueRow({ cue, uppercase, editor, onSeek }: { cue: CaptionCue; uppercase: boolean; editor: Editor; onSeek: () => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  const commit = () => {
    if (draft !== null && draft !== cue.text) {
      const cmd = updateCaptionCue(editor.core.doc, cue.id, { text: draft });
      if (cmd) editor.core.dispatch(cmd);
    }
    setDraft(null);
  };
  const setTime = (patch: { startMs?: number; endMs?: number }) => {
    const cmd = updateCaptionCue(editor.core.doc, cue.id, patch);
    if (cmd) editor.core.dispatch(cmd);
  };
  return (
    <div className="flex flex-col gap-1.5 rounded-xl bg-field p-2">
      <div className="flex items-center gap-1">
        <button type="button" onClick={onSeek} title="Go to this caption" className="rounded-md px-1 text-[11px] tabular-nums text-muted hover:bg-line hover:text-text">
          {formatTime(cue.startMs)}
        </button>
        <span className="flex-1" />
        <TimeNudge label="Start" value={cue.startMs} onChange={(startMs) => setTime({ startMs })} />
        <TimeNudge label="End" value={cue.endMs} onChange={(endMs) => setTime({ endMs })} />
        <button
          type="button"
          aria-label={`Delete caption at ${formatTime(cue.startMs)}`}
          onClick={() => {
            const cmd = removeCaptionCue(editor.core.doc, cue.id);
            if (cmd) editor.core.dispatch(cmd);
          }}
          className="flex size-6 items-center justify-center rounded-md text-muted hover:bg-line hover:text-text"
        >
          <Trash2 aria-hidden className="size-3.5" />
        </button>
      </div>
      <textarea
        aria-label={`Caption at ${formatTime(cue.startMs)}`}
        rows={Math.min(3, Math.ceil(cue.text.length / 28))}
        maxLength={LIMITS.captionChars}
        value={draft ?? cue.text}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            e.currentTarget.blur();
          } else if (e.key === "Escape") {
            setDraft(null);
            e.currentTarget.blur();
          }
        }}
        className={cn("w-full resize-none rounded-lg bg-bg px-2 py-1.5 text-[12px] outline-none focus:outline-2 focus:outline-text", uppercase && "uppercase")}
      />
    </div>
  );
}

/** A caption's start or end, moved a tenth of a second at a time. */
function TimeNudge({ label, value, onChange }: { label: string; value: number; onChange: (ms: number) => void }) {
  return (
    <span className="flex items-center rounded-md bg-bg text-[11px]" title={`${label}: ${(value / 1000).toFixed(1)} s`}>
      <button type="button" aria-label={`${label} earlier`} onClick={() => onChange(value - 100)} className="px-1.5 text-muted hover:text-text">
        −
      </button>
      <span className="tabular-nums">{(value / 1000).toFixed(1)}</span>
      <button type="button" aria-label={`${label} later`} onClick={() => onChange(value + 100)} className="px-1.5 text-muted hover:text-text">
        +
      </button>
    </span>
  );
}

const PREVIEW_HEIGHT = 200;

/** The video at one caption's moment, captions included, drawn the way playback and export draw it. */
function Preview({ editor, at }: { editor: Editor; at: CaptionCue | undefined }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const doc = editor.core.doc;
  const { width, height } = doc.artboard;
  const scale = Math.min(228 / width, PREVIEW_HEIGHT / height);
  const w = Math.round(width * scale);
  const h = Math.round(height * scale);
  const t = at ? Math.round((at.startMs + at.endMs) / 2) : 0;

  useEffect(() => {
    const draw = () => {
      const c = canvas.current;
      const ctx = c?.getContext("2d");
      if (!c || !ctx) return;
      const dpr = window.devicePixelRatio || 1;
      c.width = Math.round(w * dpr);
      c.height = Math.round(h * dpr);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, c.width, c.height);
      editor.renderFrame(ctx, t, [scale * dpr, 0, 0, scale * dpr, 0, 0], dpr);
    };
    draw();
    document.fonts?.addEventListener("loadingdone", draw);
    return () => document.fonts?.removeEventListener("loadingdone", draw);
  });

  return (
    <figure className="flex flex-col items-center gap-1">
      <canvas ref={canvas} aria-label="Caption preview" className="rounded-lg bg-black" style={{ width: w, height: h }} />
      <figcaption className="text-[11px] text-muted">Preview at {formatTime(t)}</figcaption>
    </figure>
  );
}
