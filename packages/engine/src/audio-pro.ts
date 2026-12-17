import { LIMITS, type AudioTrack, type CaptionCue, type CaptionStyle, type Doc, type TimelineMarker, type VideoTimeline } from "@vash/schema";
import type { Command } from "./commands";
import type { EditorCore } from "./editor-core";
import type { EditMode } from "./policy";
import { checked, refuse, type Plan } from "./selection-utils";
import { timelineDuration } from "./timeline";

const timelineCmd = (doc: Doc, patch: Partial<VideoTimeline>): Command => ({
  type: "timeline",
  video: { ...doc.video!, ...patch },
  root: [...doc.root],
  background: doc.artboard.background,
});

export const AUDIO_EQ_PROFILES = [
  { id: "flat" as const, label: "Flat (Natural)" },
  { id: "voice-clarity" as const, label: "Voice Clarity (+High-Mid)" },
  { id: "warm-podcast" as const, label: "Warm Podcast (+Low)" },
  { id: "radio-cut" as const, label: "Radio Bandpass" },
  { id: "bass-boost" as const, label: "Bass Boost" },
];

export const CAPTION_STYLE_PRESETS: ReadonlyArray<{ id: string; label: string; patch: Partial<CaptionStyle> }> = [
  { id: "minimal", label: "Minimal Bottom", patch: { position: "bottom", background: null, outline: { color: "#000000", width: 3 }, color: "#FFFFFF", uppercase: false } },
  { id: "bold-box", label: "Dark Pill Box", patch: { position: "bottom", background: "#111111D9", outline: null, color: "#FFFFFF", uppercase: false } },
  { id: "upper-cinema", label: "Cinema Upper", patch: { position: "top", background: null, outline: { color: "#1D1D1F", width: 2 }, color: "#F4F4F5", uppercase: true } },
  { id: "karaoke", label: "Accent Highlight", patch: { position: "middle", background: null, outline: { color: "#000000", width: 4 }, color: "#FFFFFF", highlight: "#F59E0B" } },
];

/** Enables looping or extends track behavior cleanly. */
export function planLoopAudioToEnd(doc: Doc, trackId: string): Command | null {
  if (!doc.video?.audio) return null;
  const next = doc.video.audio.map((t) => (t.id === trackId ? { ...t, loop: true } : t));
  return timelineCmd(doc, { audio: next });
}

/** Trims an audio track's start or end point to the current playhead time. */
export function planTrimAudioAtPlayhead(doc: Doc, trackId: string, playheadMs: number, edge: "start" | "end"): Command | null {
  if (!doc.video?.audio) return null;
  const ph = Math.max(0, Math.round(playheadMs));
  const next: AudioTrack[] = doc.video.audio.map((t) => {
    if (t.id !== trackId) return t;
    if (edge === "start") {
      if (ph <= t.startMs) return t;
      const shift = ph - t.startMs;
      return { ...t, startMs: ph, trimStartMs: Math.min(LIMITS.audioMsMax - 1, t.trimStartMs + shift) };
    }
    const endOffset = Math.max(100, ph - t.startMs + t.trimStartMs);
    return { ...t, trimEndMs: Math.min(LIMITS.audioMsMax, endOffset) };
  });
  return timelineCmd(doc, { audio: next });
}

/** Adds paired crossfade fade-out/fade-in envelopes across sequential audio tracks. */
export function planCrossfadeAudioTracks(doc: Doc, fadeMs = 800): Command | null {
  if (!doc.video?.audio || doc.video.audio.length < 2) return null;
  const dur = Math.max(200, Math.min(LIMITS.audioFadeMsMax, Math.round(fadeMs)));
  const next = doc.video.audio.map((t, i, arr) => ({
    ...t,
    fadeInMs: i > 0 ? dur : t.fadeInMs,
    fadeOutMs: i < arr.length - 1 ? dur : t.fadeOutMs,
  }));
  return timelineCmd(doc, { audio: next });
}

/** Balances multiple audio tracks into primary dialogue (`duck=false, vol=1`) and background bed (`duck=true, vol=0.28`). */
export function planMixBalance(doc: Doc): Command | null {
  if (!doc.video?.audio || doc.video.audio.length === 0) return null;
  const next = doc.video.audio.map((t, i) =>
    i === 0 ? { ...t, volume: 1, duck: false } : { ...t, volume: 0.28, duck: true, fadeInMs: t.fadeInMs ?? 600, fadeOutMs: t.fadeOutMs ?? 800 },
  );
  return timelineCmd(doc, { audio: next });
}

/** Snaps each scene boundary closest to matching marker offsets within schema limits. */
export function planSnapScenesToMarkers(core: EditorCore): boolean {
  const v = core.doc.video;
  if (!v || !v.markers || v.markers.length === 0 || v.scenes.length < 2) return false;
  const markers = [...v.markers].sort((a, b) => a.timeMs - b.timeMs);
  let cursor = 0;
  const scenes = v.scenes.map((s, i) => {
    if (i === v.scenes.length - 1) return s;
    const end = cursor + s.durationMs;
    let best = end;
    let bestDist = Infinity;
    for (const m of markers) {
      const dist = Math.abs(m.timeMs - end);
      if (dist < bestDist && m.timeMs - cursor >= LIMITS.sceneMsMin) {
        bestDist = dist;
        best = m.timeMs;
      }
    }
    const dur = Math.max(LIMITS.sceneMsMin, Math.min(LIMITS.sceneMsMax, Math.round(best - cursor)));
    cursor += dur;
    return { ...s, durationMs: dur };
  });
  return core.dispatch(timelineCmd(core.doc, { scenes }));
}

/** Shifts all timeline markers & audio tracks starting at or after `fromMs` by `deltaMs`. */
export function planRippleShiftFromMs(doc: Doc, fromMs: number, deltaMs: number, mode: EditMode): Plan {
  if (!doc.video) return refuse("Video timeline required.");
  const maxMs = Math.max(LIMITS.videoMsMax, timelineDuration(doc.video) + Math.abs(deltaMs));
  const markers: TimelineMarker[] = (doc.video.markers ?? []).map((m) =>
    m.timeMs >= fromMs ? { ...m, timeMs: Math.max(0, Math.min(LIMITS.videoMsMax, Math.round(m.timeMs + deltaMs))) } : m,
  );
  const audio = (doc.video.audio ?? []).map((a) =>
    a.startMs >= fromMs ? { ...a, startMs: Math.max(0, Math.min(maxMs, Math.round(a.startMs + deltaMs))) } : a,
  );
  return checked(doc, timelineCmd(doc, { markers, audio }), mode, [], `Shifted timeline items by ${deltaMs} ms.`);
}

/** Formats timeline markers as YouTube chapter lines (`00:00 Intro`). */
export function exportMarkersAsYouTubeChapters(markers: readonly TimelineMarker[]): string {
  return [...markers]
    .sort((a, b) => a.timeMs - b.timeMs)
    .map((m) => {
      const totalSec = Math.max(0, Math.floor(m.timeMs / 1000));
      const mins = String(Math.floor(totalSec / 60)).padStart(2, "0");
      const secs = String(totalSec % 60).padStart(2, "0");
      return `${mins}:${secs} ${m.label}`;
    })
    .join("\n");
}

/** Analyzes caption reading speed (WPM), long lines, and word count. */
export function auditCaptionsTiming(cues: readonly CaptionCue[]): { words: number; avgWpm: number; longCues: number } {
  let words = 0;
  let totalSec = 0;
  let longCues = 0;
  for (const c of cues) {
    const w = c.text.trim() ? c.text.trim().split(/\s+/).length : 0;
    words += w;
    totalSec += Math.max(0.2, (c.endMs - c.startMs) / 1000);
    if (c.text.length > 42) longCues++;
  }
  const avgWpm = totalSec > 0 ? Math.round((words / totalSec) * 60) : 0;
  return { words, avgWpm, longCues };
}

/** Splits overly long caption cues (> `maxChars`) cleanly in half with proportional timing. */
export function splitLongCaptions(cues: readonly CaptionCue[], maxChars = 42): CaptionCue[] {
  const out: CaptionCue[] = [];
  for (const c of cues) {
    if (c.text.length <= maxChars || out.length + 2 > LIMITS.captionCuesMax) {
      out.push(c);
      continue;
    }
    const words = c.text.trim().split(/\s+/);
    if (words.length < 2) {
      out.push(c);
      continue;
    }
    const midWord = Math.ceil(words.length / 2);
    const left = words.slice(0, midWord).join(" ");
    const right = words.slice(midWord).join(" ");
    const ratio = left.length / Math.max(1, left.length + right.length);
    const midMs = Math.round(c.startMs + (c.endMs - c.startMs) * ratio);
    out.push({ id: `${c.id}_a`, startMs: c.startMs, endMs: Math.max(c.startMs + 100, midMs), text: left });
    out.push({ id: `${c.id}_b`, startMs: Math.max(c.startMs + 100, midMs), endMs: Math.max(c.startMs + 200, c.endMs), text: right });
  }
  return out;
}

/** Shifts every caption cue start and end timestamp uniformly by `deltaMs`. */
export function shiftAllCaptionsMs(cues: readonly CaptionCue[], deltaMs: number): CaptionCue[] {
  return cues.map((c) => {
    const startMs = Math.max(0, Math.round(c.startMs + deltaMs));
    const endMs = Math.max(startMs + 100, Math.round(c.endMs + deltaMs));
    return { ...c, startMs, endMs };
  });
}

/** Merges pairs of short back-to-back cues within `gapMs` where total text fits neatly. */
export function mergeAdjacentCaptions(cues: readonly CaptionCue[], maxGapMs = 250): CaptionCue[] {
  const out: CaptionCue[] = [];
  for (const c of cues) {
    const prev = out[out.length - 1];
    if (prev && c.startMs - prev.endMs <= maxGapMs && prev.text.length + 1 + c.text.length <= 54) {
      prev.endMs = Math.max(prev.endMs, c.endMs);
      prev.text = `${prev.text} ${c.text}`.trim();
      prev.words = undefined;
    } else {
      out.push({ ...c });
    }
  }
  return out;
}

/** Find and replace substring inside caption cues. */
export function replaceCaptionsText(cues: readonly CaptionCue[], find: string, replaceWith: string): CaptionCue[] {
  if (!find) return [...cues];
  return cues.map((c) => ({ ...c, text: c.text.split(find).join(replaceWith), words: undefined }));
}
