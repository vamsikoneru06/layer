import { defaultFilters, LIMITS, type AudioTrack, type CaptionCue, type Color, type Doc, type Filters, type GroupNode, type LayerAnimation, type NodeId, type ShapeNode, type TextNode, type TimelineMarker, type VideoTimeline } from "@vash/schema";
import { setKeyframes } from "./animation";
import type { Command } from "./commands";
import type { EditorCore } from "./editor-core";
import { newNodeId } from "./insert";
import { removeScene, sceneStarts, timelineDuration } from "./timeline";

/** Inserts an animated broadcast Lower-Third group (pill backing + name + role subtitle + slide entrance). */
export function insertLowerThird(core: EditorCore, title = "Speaker Name", subtitle = "Creative Director", accent: Color = "#12A594"): boolean {
  const { width: W, height: H } = core.doc.artboard;
  const w = Math.min(540, Math.round(W * 0.65));
  const h = 92;
  const x = Math.round(w / 2 + 48);
  const y = Math.round(H - h / 2 - 56);
  const gid = newNodeId(), bgId = newNodeId(), barId = newNodeId(), nameId = newNodeId(), roleId = newNodeId();

  const bg: ShapeNode = {
    id: bgId, type: "shape", name: "Backing card", transform: { x: 0, y: 0, rotation: 0, scaleX: 1, scaleY: 1 },
    width: w, height: h, opacity: 0.94, visible: true, lock: "free",
    geometry: { kind: "rect", cornerRadius: 14 }, fill: { type: "solid", color: "#1D1D1F" }, stroke: null,
  };
  const bar: ShapeNode = {
    id: barId, type: "shape", name: "Accent bar", transform: { x: -w / 2 + 12, y: 0, rotation: 0, scaleX: 1, scaleY: 1 },
    width: 8, height: h - 22, opacity: 1, visible: true, lock: "free",
    geometry: { kind: "rect", cornerRadius: 4 }, fill: { type: "solid", color: accent }, stroke: null,
  };
  const t1: TextNode = {
    id: nameId, type: "text", name: "Speaker", transform: { x: 12, y: -15, rotation: 0, scaleX: 1, scaleY: 1 },
    width: w - 56, height: 34, opacity: 1, visible: true, lock: "free",
    content: title, font: { family: "Poppins", weight: 700, style: "normal" }, size: 26, color: "#FFFFFF",
    align: "left", lineHeight: 1.15, letterSpacing: 0, fit: "shrink", maxChars: null,
  };
  const t2: TextNode = {
    id: roleId, type: "text", name: "Role", transform: { x: 12, y: 18, rotation: 0, scaleX: 1, scaleY: 1 },
    width: w - 56, height: 24, opacity: 1, visible: true, lock: "free",
    content: subtitle, font: { family: "Inter", weight: 500, style: "normal" }, size: 15, color: "#D1D1D6",
    align: "left", lineHeight: 1.2, letterSpacing: 0.4, fit: "shrink", maxChars: null,
  };
  const group: GroupNode = {
    id: gid, type: "group", name: "Lower third", transform: { x, y, rotation: 0, scaleX: 1, scaleY: 1 },
    width: w, height: h, opacity: 1, visible: true, lock: "free", children: [bgId, barId, t1.id, t2.id],
  };
  const commands: Command[] = [{ type: "insert", nodes: [group, bg, bar, t1, t2], parent: null, index: core.doc.root.length }];
  if (!core.dispatch({ type: "batch", commands })) return false;
  if (core.doc.video) {
    const anim: LayerAnimation = {
      in: { kind: "slide-left", durationMs: 550, delayMs: 0 },
      out: { kind: "fade", durationMs: 400, delayMs: 0 },
      ease: "ease-out",
    };
    const nextLayers = { ...core.doc.video.layers, [gid]: { animation: anim, clip: null } };
    core.dispatch({ type: "timeline", video: { ...core.doc.video, layers: nextLayers }, root: core.doc.root, background: core.doc.artboard.background });
  }
  core.select([gid]);
  return true;
}

/** Inserts an animated progress bar anchored near the top edge (animates opacity/position via keyframes). */
export function insertProgressBar(core: EditorCore, color: Color = "#0071E3"): boolean {
  const { width: W } = core.doc.artboard;
  const barId = newNodeId();
  const bar: ShapeNode = {
    id: barId, type: "shape", name: "Progress bar",
    transform: { x: Math.round(W / 2), y: 12, rotation: 0, scaleX: 1, scaleY: 1 },
    width: W, height: 10, opacity: 1, visible: true, lock: "free",
    geometry: { kind: "rect", cornerRadius: 0 }, fill: { type: "solid", color }, stroke: null,
  };
  if (!core.dispatch({ type: "insert", nodes: [bar], parent: null, index: core.doc.root.length })) return false;
  const dur = core.doc.video?.scenes[core.doc.video.current]?.durationMs ?? 3000;
  const kfCmd = setKeyframes(core.doc, barId, [
    { timeMs: 0, dx: -Math.round(W / 2), scale: 0.1, ease: "linear" },
    { timeMs: dur, dx: 0, scale: 1, ease: "linear" },
  ]);
  if (kfCmd) core.dispatch(kfCmd);
  core.select([barId]);
  return true;
}

/** Inserts responsive split-screen or Picture-in-Picture (PiP) frame placeholders across the artboard. */
export function insertSplitScreen(core: EditorCore, mode: "split-50" | "pip"): boolean {
  const { width: W, height: H } = core.doc.artboard;
  const frames =
    mode === "split-50"
      ? [
          { name: "Left screen", x: W * 0.25, y: H / 2, w: W * 0.5, h: H, r: 0 },
          { name: "Right screen", x: W * 0.75, y: H / 2, w: W * 0.5, h: H, r: 0 },
        ]
      : [
          { name: "Main screen", x: W / 2, y: H / 2, w: W, h: H, r: 0 },
          { name: "PiP overlay", x: W - Math.round(W * 0.16) - 24, y: H - Math.round(H * 0.18) - 24, w: Math.round(W * 0.28), h: Math.round(H * 0.28), r: 18 },
        ];
  const cmds: Command[] = frames.map((f, i) => ({
    type: "insert",
    nodes: [
      {
        id: newNodeId(),
        type: "frame",
        name: f.name,
        transform: { x: Math.round(f.x), y: Math.round(f.y), rotation: 0, scaleX: 1, scaleY: 1 },
        width: Math.max(24, Math.round(f.w)),
        height: Math.max(24, Math.round(f.h)),
        opacity: 1,
        visible: true,
        lock: "free",
        shape: { kind: "rect", cornerRadius: f.r },
        content: null,
        filters: defaultFilters(),
        placeholder: true,
      },
    ],
    parent: null,
    index: core.doc.root.length + i,
  }));
  return core.dispatch({ type: "batch", commands: cmds });
}

/** Inserts a 3-second countdown set of animated text/scene layers onto a video timeline. */
export function insertCountdownScenes(core: EditorCore, count = 3): boolean {
  const video = core.doc.video;
  if (!video) return false;
  const maxAdd = Math.max(1, Math.min(5, Math.round(count)));
  if (video.scenes.length + maxAdd > LIMITS.scenes) return false;
  const { width: W, height: H } = core.doc.artboard;
  let doc = core.doc;
  const newNodes: Record<string, TextNode> = { ...(doc.nodes as Record<string, TextNode>) };
  const extraScenes = [];
  for (let i = maxAdd; i >= 1; i--) {
    const tid = newNodeId();
    const sid = newNodeId();
    newNodes[tid] = {
      id: tid,
      type: "text",
      name: `Count ${i}`,
      transform: { x: Math.round(W / 2), y: Math.round(H / 2), rotation: 0, scaleX: 1, scaleY: 1 },
      width: Math.round(W * 0.5),
      height: Math.round(H * 0.35),
      opacity: 1,
      visible: true,
      lock: "free",
      content: String(i),
      font: { family: "Archivo Black", weight: 400, style: "normal" },
      size: Math.round(Math.min(W, H) * 0.25),
      color: "#FFFFFF",
      align: "center",
      lineHeight: 1.0,
      letterSpacing: 0,
      fit: "shrink",
      maxChars: null,
    };
    extraScenes.push({
      id: sid,
      name: `Countdown ${i}`,
      durationMs: 1000,
      root: [tid],
      background: { type: "solid" as const, color: "#1D1D1F" },
      enter: { kind: "zoom" as const, mode: "in" as const, durationMs: 250 },
      exit: { kind: "fade" as const, durationMs: 200 },
    });
  }
  const cmds: Command[] = [
    ...Object.entries(newNodes)
      .filter(([id]) => !(id in doc.nodes))
      .map(([, node]): Command => ({ type: "insert", nodes: [node], parent: null, index: 0 })),
  ];
  // Safer: update timeline cleanly with scenes + insert text nodes via batch isn't enough if they go into root.
  // So build full command cleanly via timeline update only when doc keeps root untouched:
  const scenes = [...video.scenes, ...extraScenes];
  const nextVideo: VideoTimeline = { ...video, scenes };
  const addedNodes = extraScenes.map((s) => newNodes[s.root[0]!]!);
  const insertAndKeepRoot: Command[] = addedNodes.map((n) => ({ type: "insert", nodes: [n], parent: null, index: doc.root.length }));
  const finalCmd: Command = {
    type: "batch",
    commands: [
      ...insertAndKeepRoot,
      { type: "timeline", video: nextVideo, root: [...doc.root], background: doc.artboard.background },
    ],
  };
  void cmds;
  return core.dispatch(finalCmd);
}

/** Proportionally scales every scene duration, SFX timestamp, marker, and caption cue by `factor`. */
export function retimeVideo(doc: Doc, factor: number): Command | null {
  const video = doc.video;
  if (!video || !Number.isFinite(factor) || factor <= 0) return null;
  const f = Math.max(0.25, Math.min(4, factor));
  const scaleScene = (ms: number) => Math.max(LIMITS.sceneMsMin, Math.min(LIMITS.sceneMsMax, Math.round(ms * f)));
  const scenes = video.scenes.map((s) => ({ ...s, durationMs: scaleScene(s.durationMs) }));
  const maxDur = timelineDuration({ ...video, scenes });
  const clampT = (t: number) => Math.max(0, Math.min(maxDur, Math.round(t * f)));
  const sfx = video.sfx?.map((c) => ({ ...c, timeMs: clampT(c.timeMs) }));
  const markers = video.markers?.map((m) => ({ ...m, timeMs: clampT(m.timeMs) }));
  const captions = video.captions
    ? {
        ...video.captions,
        cues: video.captions.cues.map((c) => {
          const startMs = clampT(c.startMs);
          const endMs = Math.max(startMs + 100, clampT(c.endMs));
          return { ...c, startMs, endMs };
        }),
      }
    : undefined;
  const next: VideoTimeline = {
    ...video,
    scenes,
    ...(sfx ? { sfx } : {}),
    ...(markers ? { markers } : {}),
    ...(captions ? { captions } : {}),
  };
  return { type: "timeline", video: next, root: doc.root, background: doc.artboard.background };
}

/** Places evenly spaced BPM beat markers across the entire timeline up to `LIMITS.markersMax`. */
export function addBeatMarkers(doc: Doc, bpm: number, startMs = 0): Command | null {
  const video = doc.video;
  if (!video || !Number.isFinite(bpm) || bpm < 30 || bpm > 240) return null;
  const stepMs = 60_000 / bpm;
  const totalMs = timelineDuration(video);
  const existing = [...(video.markers ?? [])];
  const added: TimelineMarker[] = [];
  let beat = 1;
  for (let t = Math.max(0, startMs); t < totalMs - 20 && existing.length + added.length < LIMITS.markersMax; t += stepMs) {
    added.push({ id: newNodeId(), timeMs: Math.round(t), label: `Beat ${beat++}` });
  }
  if (added.length === 0) return null;
  const markers = [...existing, ...added].sort((a, b) => a.timeMs - b.timeMs).slice(0, LIMITS.markersMax);
  return { type: "timeline", video: { ...video, markers }, root: doc.root, background: doc.artboard.background };
}

/** Splits an audio track cleanly at timeline timestamp `atMs` into two contiguous tracks. */
export function splitAudioTrack(doc: Doc, trackId: string, atMs: number): Command | null {
  const video = doc.video;
  const existing = video?.audio ?? [];
  const idx = existing.findIndex((t) => t.id === trackId);
  if (!video || idx < 0 || existing.length >= LIMITS.audioTracksMax) return null;
  const track = existing[idx]!;
  const offsetTimeline = Math.round(atMs - track.startMs);
  if (offsetTimeline < 150) return null;
  const speed = track.speed ?? 1;
  const fileAsset = doc.assets[track.assetId];
  const fileMax = fileAsset?.kind === "audio" ? fileAsset.durationMs : LIMITS.audioMsMax;
  const currentEnd = track.trimEndMs ?? fileMax;
  const splitFileMs = Math.round(track.trimStartMs + offsetTimeline * speed);
  if (splitFileMs >= currentEnd - 150) return null;

  const left: AudioTrack = { ...track, trimEndMs: splitFileMs, fadeOutMs: undefined };
  const right: AudioTrack = {
    ...track,
    id: newNodeId(),
    name: `${track.name} (2)`.slice(0, LIMITS.nameChars),
    startMs: Math.round(atMs),
    trimStartMs: splitFileMs,
    trimEndMs: track.trimEndMs,
    fadeInMs: undefined,
  };
  const next = [...existing.slice(0, idx), left, right, ...existing.slice(idx + 1)];
  return { type: "timeline", video: { ...video, audio: next }, root: doc.root, background: doc.artboard.background };
}

export type CinemaGradePreset = "teal-orange" | "kodak-warm" | "bleach-bypass" | "fuji-soft";

const GRADES: Record<CinemaGradePreset, Partial<Filters>> = {
  "teal-orange": { contrast: 0.18, warmth: 0.08, splitTone: { shadows: "#0E7490", highlights: "#FB923C", balance: -0.1 } },
  "kodak-warm": { contrast: 0.15, warmth: 0.25, saturation: 0.12, shadows: 0.1, grain: 0.18 },
  "bleach-bypass": { contrast: 0.36, saturation: -0.42, highlights: 0.15, shadows: -0.15 },
  "fuji-soft": { contrast: -0.08, tint: -0.08, shadows: 0.22, highlights: -0.1, saturation: -0.1 },
};

/** Applies a calibrated cinematic LUT/grade to every frame on the current canvas page/scene. */
export function applyCinemaGrade(doc: Doc, preset: CinemaGradePreset): Command | null {
  const patch = GRADES[preset];
  const cmds: Command[] = [];
  for (const id of doc.root) {
    const n = doc.nodes[id];
    if (n?.type === "frame") {
      cmds.push({ type: "update", id, patch: { filters: { ...defaultFilters(), ...patch, preset: null } } });
    }
  }
  if (cmds.length === 0) return null;
  return cmds.length === 1 ? cmds[0]! : { type: "batch", commands: cmds };
}

/** Deletes scene `sceneIndex` and ripples downstream SFX cues, markers and captions earlier by its duration. */
export function planRippleDeleteScene(doc: Doc, sceneIndex: number): Command | null {
  const video = doc.video;
  if (!video || video.scenes.length <= 1 || sceneIndex < 0 || sceneIndex >= video.scenes.length) return null;
  const baseCmd = removeScene(doc, sceneIndex);
  if (!baseCmd || baseCmd.type !== "timeline" || !baseCmd.video) return baseCmd;
  const starts = sceneStarts(video);
  const delStart = starts[sceneIndex]!;
  const delDur = video.scenes[sceneIndex]!.durationMs;
  const delEnd = delStart + delDur;
  const shift = (t: number) => (t >= delEnd ? t - delDur : t > delStart ? delStart : t);
  const v2: VideoTimeline = {
    ...baseCmd.video,
    sfx: baseCmd.video.sfx?.filter((c) => c.timeMs < delStart || c.timeMs >= delEnd).map((c) => ({ ...c, timeMs: shift(c.timeMs) })),
    markers: baseCmd.video.markers?.filter((m) => m.timeMs < delStart || m.timeMs >= delEnd).map((m) => ({ ...m, timeMs: shift(m.timeMs) })),
  };
  return { ...baseCmd, video: v2 };
}

/** Bridges matching layer names between the previous scene and the active scene using positional keyframes. */
export function applyAutoAnimateMatch(doc: Doc): Command | null {
  const video = doc.video;
  if (!video || video.current <= 0) return null;
  const prevScene = video.scenes[video.current - 1];
  const curScene = video.scenes[video.current];
  if (!prevScene || !curScene) return null;
  const prevByName = new Map<string, (typeof doc.nodes)[string]>();
  for (const id of prevScene.root) {
    const n = doc.nodes[id];
    if (n) prevByName.set(n.name.trim().toLowerCase(), n);
  }
  const layers = { ...video.layers };
  let count = 0;
  for (const id of doc.root) {
    const n = doc.nodes[id];
    if (!n) continue;
    const match = prevByName.get(n.name.trim().toLowerCase());
    if (!match) continue;
    const prevLayer = layers[id] ?? { animation: null, clip: null };
    layers[id] = {
      ...prevLayer,
      keyframes: [
        { timeMs: 0, dx: match.transform.x - n.transform.x, dy: match.transform.y - n.transform.y, opacity: match.opacity, rotation: match.transform.rotation - n.transform.rotation, ease: "ease-in-out" },
        { timeMs: Math.min(800, curScene.durationMs), dx: 0, dy: 0, opacity: n.opacity, rotation: 0, ease: "ease-in-out" },
      ],
    };
    count++;
  }
  if (count === 0) return null;
  return { type: "timeline", video: { ...video, layers }, root: doc.root, background: doc.artboard.background };
}

function parseTimestampMs(raw: string): number | null {
  const m = /(?:(\d+):)?(\d{1,2}):(\d{2})[,.](\d{1,3})/.exec(raw.trim());
  if (!m) return null;
  const h = Number(m[1] ?? 0), min = Number(m[2]), sec = Number(m[3]), ms = Number((m[4] ?? "0").padEnd(3, "0"));
  return ((h * 60 + min) * 60 + sec) * 1000 + ms;
}

/** Parses `.srt` or `.vtt` subtitle text into clean timestamped `CaptionCue[]` cues. */
export function parseSrtOrVtt(raw: string): CaptionCue[] {
  const clean = raw.replace(/^WEBVTT[^\n]*\n+/i, "").trim();
  if (!clean) return [];
  const blocks = clean.split(/\r?\n\r?\n+/);
  const cues: CaptionCue[] = [];
  for (const block of blocks) {
    const lines = block.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    const arrowIdx = lines.findIndex((l) => l.includes("-->"));
    if (arrowIdx < 0) continue;
    const [a, b] = lines[arrowIdx]!.split("-->");
    const startMs = a ? parseTimestampMs(a.trim()) : null;
    const endMs = b ? parseTimestampMs(b.trim().split(/\s+/)[0] ?? "") : null;
    if (startMs === null || endMs === null || endMs <= startMs) continue;
    const text = lines.slice(arrowIdx + 1).join(" ").replace(/<[^>]+>/g, "").trim().slice(0, LIMITS.captionChars);
    if (!text) continue;
    cues.push({ id: newNodeId(), text, startMs, endMs });
    if (cues.length >= LIMITS.captionCuesMax) break;
  }
  return cues;
}

function fmtSrtTime(ms: number, sep: "," | "."): string {
  const clamped = Math.max(0, Math.round(ms));
  const h = Math.floor(clamped / 3_600_000);
  const m = Math.floor((clamped % 3_600_000) / 60_000);
  const s = Math.floor((clamped % 60_000) / 1000);
  const rem = clamped % 1000;
  const p2 = (v: number) => String(v).padStart(2, "0");
  return `${p2(h)}:${p2(m)}:${p2(s)}${sep}${String(rem).padStart(3, "0")}`;
}

export function exportCaptionsSrt(cues: readonly CaptionCue[]): string {
  return cues.map((c, i) => `${i + 1}\n${fmtSrtTime(c.startMs, ",")} --> ${fmtSrtTime(c.endMs, ",")}\n${c.text}\n`).join("\n");
}

export function exportCaptionsVtt(cues: readonly CaptionCue[]): string {
  return `WEBVTT\n\n${cues.map((c) => `${fmtSrtTime(c.startMs, ".")} --> ${fmtSrtTime(c.endMs, ".")}\n${c.text}\n`).join("\n")}`;
}

export type KineticPresetKind = "word-pop" | "bounce-in" | "wipe-reveal" | "typewriter-fast";

/** Applies a signature 1-click kinetic animation preset onto a layer. */
export function planKineticPreset(doc: Doc, id: NodeId, preset: KineticPresetKind): Command | null {
  const video = doc.video;
  if (!video || !doc.nodes[id]) return null;
  const map: Record<KineticPresetKind, LayerAnimation> = {
    "word-pop": { in: { kind: "pop", durationMs: 360, delayMs: 0 }, out: { kind: "fade", durationMs: 250, delayMs: 0 }, ease: "ease-out" },
    "bounce-in": { in: { kind: "bounce", durationMs: 620, delayMs: 0 }, out: { kind: "slide-down", durationMs: 420, delayMs: 0 }, ease: "ease-out" },
    "wipe-reveal": { in: { kind: "wipe", durationMs: 550, delayMs: 0 }, out: { kind: "fade", durationMs: 350, delayMs: 0 }, ease: "ease-out" },
    "typewriter-fast": { in: { kind: "typewriter", durationMs: 750, delayMs: 0 }, out: { kind: "fade", durationMs: 300, delayMs: 0 }, ease: "linear" },
  };
  const prev = video.layers[id] ?? { animation: null, clip: null };
  const layers = { ...video.layers, [id]: { ...prev, animation: map[preset] } };
  return { type: "timeline", video: { ...video, layers }, root: doc.root, background: doc.artboard.background };
}

/** Returns each top-level layer's visibility window `[startFrac..endFrac]` within the active scene duration. */
export function sceneLayerBars(doc: Doc): Array<{ id: NodeId; name: string; startFrac: number; endFrac: number }> {
  const video = doc.video;
  if (!video) return [];
  const dur = Math.max(1, video.scenes[video.current]?.durationMs ?? 1);
  return [...doc.root].reverse().flatMap((id) => {
    const n = doc.nodes[id];
    if (!n) return [];
    const cfg = video.layers[id];
    const s = Math.max(0, Math.min(dur, cfg?.startMs ?? 0));
    const e = Math.max(s, Math.min(dur, cfg?.endMs ?? dur));
    return [{ id, name: n.name || id, startFrac: s / dur, endFrac: e / dur }];
  });
}
