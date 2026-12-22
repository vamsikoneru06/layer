import type { CaptionCue, Doc, SfxCue, SfxPresetId, TimelineMarker } from "@vash/schema";
import { newNodeId } from "./insert";
import type { EditMode } from "./policy";
import { checked, refuse, type Plan } from "./selection-utils";

function timelinePlan(doc: Doc, video: NonNullable<Doc["video"]>, mode: EditMode, notice: string): Plan {
  return checked(
    doc,
    { type: "timeline", video, root: [...doc.root], background: doc.artboard.background },
    mode,
    [],
    notice,
  );
}

/** Generates evenly spaced beat or bar timeline markers from BPM and video duration. */
export function planGenerateBeatMarkers(doc: Doc, bpm: number, barsOnly = false, mode: EditMode = "design"): Plan {
  if (!doc.video) return refuse("Markers require a video timeline.");
  const cleanBpm = Math.max(40, Math.min(240, bpm));
  const stepMs = (60000 / cleanBpm) * (barsOnly ? 4 : 1);
  const totalMs = doc.video.scenes.reduce((s, sc) => s + sc.durationMs, 0);
  const existing = doc.video.markers ?? [];
  const generated: TimelineMarker[] = [];
  let idx = 1;
  for (let t = 0; t < totalMs; t += stepMs) {
    if (generated.length >= 64) break;
    generated.push({ id: newNodeId(), timeMs: Math.round(t), label: `${barsOnly ? "Bar" : "Beat"} ${idx++}`, color: "#71717A" });
  }
  return timelinePlan(doc, { ...doc.video, markers: [...existing, ...generated] }, mode, `Added ${generated.length} BPM grid markers.`);
}

/** Places a subtle sound effect cue at the start of every scene transition boundary after scene 0. */
export function planSfxAtSceneCuts(doc: Doc, preset: SfxPresetId = "whoosh", volume = 0.65, mode: EditMode = "design"): Plan {
  if (!doc.video) return refuse("SFX require a video timeline.");
  if (doc.video.scenes.length < 2) return refuse("Add 2 or more scenes to place cut SFX.");
  const sfx: SfxCue[] = [...(doc.video.sfx ?? [])];
  let cursor = 0;
  let added = 0;
  for (let i = 0; i < doc.video.scenes.length - 1; i++) {
    cursor += doc.video.scenes[i]!.durationMs;
    sfx.push({ id: newNodeId(), preset, name: `${preset} cut ${i + 1}`, timeMs: cursor, volume });
    added++;
  }
  return timelinePlan(doc, { ...doc.video, sfx }, mode, `Placed ${added} SFX cues on scene cuts.`);
}

/** Sequences audio tracks consecutively end-to-end along the timeline. */
export function planSequenceAudioEndToEnd(doc: Doc, gapMs = 0, mode: EditMode = "design"): Plan {
  if (!doc.video) return refuse("Requires a video timeline.");
  const audio = doc.video.audio ?? [];
  if (audio.length < 2) return refuse("Need 2 or more audio tracks to sequence.");
  let cursor = audio[0]!.startMs;
  const next = audio.map((track, idx) => {
    const asset = doc.assets[track.assetId];
    const assetDur = asset && asset.kind === "audio" ? asset.durationMs : 4000;
    const clipEnd = track.trimEndMs ?? assetDur;
    const clipLen = Math.max(200, Math.round((clipEnd - track.trimStartMs) / (track.speed ?? 1)));
    const updated = idx === 0 ? track : { ...track, startMs: Math.round(cursor) };
    cursor = updated.startMs + clipLen + gapMs;
    return updated;
  });
  return timelinePlan(doc, { ...doc.video, audio: next }, mode, "Sequenced audio tracks back-to-back.");
}

/** Applies a smooth fade-out envelope to every audio track near its clip end. */
export function planMasterOutroAudioFade(doc: Doc, fadeOutMs = 1500, mode: EditMode = "design"): Plan {
  if (!doc.video) return refuse("Requires a video timeline.");
  const audio = doc.video.audio ?? [];
  if (audio.length === 0) return refuse("No audio tracks in timeline.");
  const next = audio.map((t) => ({ ...t, fadeOutMs: Math.max(t.fadeOutMs ?? 0, fadeOutMs) }));
  return timelinePlan(doc, { ...doc.video, audio: next }, mode, `Set ${fadeOutMs}ms outro fades across audio tracks.`);
}

/** Estimates combined audio volume load and warns on likely clipping. */
export function estimateAudioLoudnessHealth(doc: Doc): { peakSum: number; unmutedTracks: number; warning: string | null } {
  if (!doc.video) return { peakSum: 0, unmutedTracks: 0, warning: null };
  const tracks = (doc.video.audio ?? []).filter((t) => !t.muted);
  const sum = Math.round(tracks.reduce((s, t) => s + t.volume, 0) * 100) / 100;
  const warning = sum > 1.35 ? "Combined track volume exceeds 1.35; consider enabling ducking or lowering music." : null;
  return { peakSum: sum, unmutedTracks: tracks.length, warning };
}

/** Removes common spoken filler words (`um`, `uh`, `like`, `you know`) cleanly from caption cues. */
export function stripCaptionFillerWords(doc: Doc, mode: EditMode = "design"): Plan {
  if (!doc.video?.captions || doc.video.captions.cues.length === 0) return refuse("No captions to clean.");
  const fillerRe = /\b(um+|uh+|er+|ah+|you know)\b,?\s*/gi;
  const cues: CaptionCue[] = doc.video.captions.cues.map((c) => {
    const cleaned = c.text.replace(fillerRe, " ").replace(/\s{2,}/g, " ").trim();
    return cleaned !== c.text ? { ...c, text: cleaned || c.text, words: undefined } : c;
  });
  return timelinePlan(doc, { ...doc.video, captions: { ...doc.video.captions, cues } }, mode, "Cleaned filler words from captions.");
}

/** Enforces minimum on-screen readable duration on every caption cue and fixes chronological overlaps. */
export function planFixCaptionTimingAndMinDur(doc: Doc, minMs = 900, mode: EditMode = "design"): Plan {
  if (!doc.video?.captions || doc.video.captions.cues.length === 0) return refuse("No captions found.");
  const sorted = [...doc.video.captions.cues].sort((a, b) => a.startMs - b.startMs);
  const fixed: CaptionCue[] = [];
  for (let i = 0; i < sorted.length; i++) {
    const prevEnd = i > 0 ? fixed[i - 1]!.endMs + 20 : 0;
    const startMs = Math.max(prevEnd, sorted[i]!.startMs);
    const desiredEnd = Math.max(startMs + minMs, sorted[i]!.endMs);
    fixed.push({ ...sorted[i]!, startMs, endMs: desiredEnd });
  }
  return timelinePlan(doc, { ...doc.video, captions: { ...doc.video.captions, cues: fixed } }, mode, "Repaired caption overlaps & min hold time.");
}

/** Transforms every caption cue's casing (`upper` | `lower` | `sentence` | `title`). */
export function planTransformCaptionCase(doc: Doc, kind: "upper" | "lower" | "sentence" | "title", mode: EditMode = "design"): Plan {
  if (!doc.video?.captions || doc.video.captions.cues.length === 0) return refuse("No captions found.");
  const conv = (t: string) => {
    if (kind === "upper") return t.toUpperCase();
    if (kind === "lower") return t.toLowerCase();
    if (kind === "sentence") return t.charAt(0).toUpperCase() + t.slice(1).toLowerCase();
    return t.replace(/\b\w+/g, (w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase());
  };
  const cues = doc.video.captions.cues.map((c) => ({ ...c, text: conv(c.text), words: undefined }));
  return timelinePlan(doc, { ...doc.video, captions: { ...doc.video.captions, cues } }, mode, `Formatted captions as ${kind} case.`);
}

/** Exports captions as plain text or structured Markdown with timestamps. */
export function exportCaptionsTranscript(doc: Doc, format: "txt" | "markdown" = "markdown"): string {
  const cues = doc.video?.captions?.cues ?? [];
  if (cues.length === 0) return "";
  const fmtTime = (ms: number) => {
    const sec = Math.floor(ms / 1000);
    return `${String(Math.floor(sec / 60)).padStart(2, "0")}:${String(sec % 60).padStart(2, "0")}`;
  };
  if (format === "txt") return cues.map((c) => c.text).join("\n");
  return [`# ${doc.meta.title} Transcript`, "", ...cues.map((c) => `- **[${fmtTime(c.startMs)}]** ${c.text}`)].join("\n");
}

/** Exports every video scene's name, duration, and script notes into a formatted Markdown production sheet. */
export function exportSceneScriptNotesMarkdown(doc: Doc): string {
  if (!doc.video) return `# ${doc.meta.title}\n\n_Static design_`;
  const lines: string[] = [`# ${doc.meta.title}: Script and Cue Sheet`, ""];
  let cursor = 0;
  doc.video.scenes.forEach((sc, i) => {
    const secStart = (cursor / 1000).toFixed(1);
    const secDur = (sc.durationMs / 1000).toFixed(1);
    lines.push(`## Scene ${i + 1}: ${sc.name} (${secStart}s, ${secDur}s)`);
    lines.push(sc.notes?.trim() ? sc.notes.trim() : "_No script notes yet._");
    lines.push("");
    cursor += sc.durationMs;
  });
  return lines.join("\n");
}
