"use client";

import {
  addMarker,
  addScene,
  audioTrackSpan,
  duplicateScene,
  exportMarkersAsYouTubeChapters,
  goToScene,
  layerWindow,
  locate,
  moveScene,
  newNodeId,
  planSnapScenesToMarkers,
  removeMarker,
  removeScene,
  sceneStarts,
  splitLayerAt,
  splitScene,
  timelineDuration,
  timelineMedia,
  trimLayerAt,
  trimSceneAt,
  updateScene,
  type Command,
  type Editor,
} from "@vash/engine";
import { LIMITS, type Doc, type Scene } from "@vash/schema";
import {
  ArrowLeftToLine,
  ArrowRightToLine,
  ChevronLeft,
  ChevronRight,
  Copy,
  Flag,
  Layers,
  Music,
  Pause,
  Play,
  Plus,
  Repeat,
  Scissors,
  Subtitles,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { useEffect, useImperativeHandle, useRef, useState, type Ref, type RefObject } from "react";
import { GlassSurface } from "@/frontend/components/ui/glass-surface";
import { getSharedAudioContext, playSfxPreset } from "@/frontend/lib/sfx-synth";
import { cn } from "@/frontend/lib/utils";
import { setPreviewMuted } from "@/frontend/lib/clip-audio";
import { formatTime, pauseClips, syncClips, type ClipSource } from "@/frontend/lib/video-playback";
import { IconButton } from "./icon-button";
import { SceneThumb, thumbMoment } from "./scene-thumb";

/** What the timeline needs from the image loader: the clips and audio tracks, and a way to wait until media has loaded. */
export interface MediaSource extends ClipSource {
  ready(ids: string[]): Promise<void>;
}

/** Lets other parts of the editor (the export and panels) stop playback, seek, or read the playhead time. */
export interface PlayerHandle {
  pause(): void;
  seek(ms: number): void;
  timeMs(): number;
  /** Moves the playhead; stopped, the scene there becomes the one being edited. */
  seek(ms: number): void;
}

const THUMB_HEIGHT = 44;
/** The range input's thumb is about 16 px wide and moves inside the track, so marks are inset by half of it at each end. */
const THUMB_INSET = 8;
/** A horizontal position along the scrubber track, as a fraction (0 to 1). */
const trackX = (p: number) => `calc(${THUMB_INSET}px + (100% - ${2 * THUMB_INSET}px) * ${p})`;

/** Whether keys pressed in `target` are for a field, so timeline shortcuts leave them alone. */
function isTyping(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT";
}

/** A scene being dragged: where it came from, and the tile it is over. */
interface Drag {
  from: number;
  over: number;
}

interface TileProps {
  editor: Editor;
  doc: Doc;
  index: number;
  scene: Scene;
  /** Where the scene starts on the timeline, in ms. */
  start: number;
  current: boolean;
  /** Counts media loads, so the still redraws once its photos and clips arrive. */
  loaded: number;
  drag: Drag | null;
  onSelect(): void;
  onRename(name: string): void;
  onDragStart(): void;
  onDragOver(): void;
  onDrop(): void;
  onDragEnd(): void;
}

/** One scene in the strip: a still of it, its name (double-click to rename) and its length. Drag it to reorder. */
function SceneTile({ editor, doc, index, scene, start, current, loaded, drag, onSelect, onRename, onDragStart, onDragOver, onDrop, onDragEnd }: TileProps) {
  // Null while not renaming; otherwise the text being typed.
  const [draft, setDraft] = useState<string | null>(null);
  // Set while renaming. Commit checks it, so Enter followed by the blur it causes saves once.
  const renaming = useRef(false);
  const label = scene.name || `Scene ${index + 1}`;
  const dragged = drag?.from === index;
  const dropping = drag !== null && drag.over === index && !dragged;
  const thumb = <SceneThumb editor={editor} doc={doc} at={thumbMoment(scene, start)} height={THUMB_HEIGHT} loaded={loaded} />;

  const commit = () => {
    if (!renaming.current) return;
    renaming.current = false;
    const name = (draft ?? "").trim();
    setDraft(null);
    if (name !== scene.name) onRename(name);
  };

  if (draft !== null) {
    return (
      <li className="flex min-w-[112px]" style={{ flexGrow: scene.durationMs }}>
        <div className="flex h-14 w-full items-center gap-2 rounded-lg bg-field p-1.5 pr-2.5">
          {thumb}
          <input
            autoFocus
            aria-label="Scene name"
            value={draft}
            maxLength={LIMITS.nameChars}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={commit}
            onKeyDown={(e) => {
              if (e.key === "Enter") e.currentTarget.blur();
              if (e.key === "Escape") {
                renaming.current = false;
                setDraft(null);
              }
            }}
            className="min-w-0 flex-1 rounded-md bg-bg px-1.5 py-1 text-[12px] font-medium outline-2 outline-text"
          />
        </div>
      </li>
    );
  }

  return (
    <li
      className="flex min-w-[112px]"
      style={{ flexGrow: scene.durationMs }}
      draggable
      onDragStart={(e) => {
        e.dataTransfer.effectAllowed = "move";
        // Firefox won't start a drag without some data.
        e.dataTransfer.setData("text/plain", label);
        onDragStart();
      }}
      onDragOver={(e) => {
        if (drag === null) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = "move";
        onDragOver();
      }}
      onDrop={(e) => {
        if (drag === null) return;
        e.preventDefault();
        onDrop();
      }}
      onDragEnd={onDragEnd}
    >
      <button
        type="button"
        aria-current={current ? "true" : undefined}
        title="Double-click to rename. Drag to reorder."
        onClick={onSelect}
        onDoubleClick={() => {
          renaming.current = true;
          setDraft(scene.name);
        }}
        className={cn(
          "flex h-14 w-full items-center gap-2 rounded-lg bg-field p-1.5 pr-2.5 text-left hover:bg-line",
          current && "shadow-[inset_0_0_0_1.5px_var(--text)]",
          dropping && "shadow-[inset_0_0_0_1.5px_var(--muted)]",
          dragged && "opacity-50",
        )}
      >
        {thumb}
        <span className="flex min-w-0 flex-col items-start">
          <span className="max-w-full truncate text-[12px] font-medium">{label}</span>
          <span className="text-[11px] text-muted tabular-nums">{(scene.durationMs / 1000).toFixed(1)} s</span>
        </span>
      </button>
    </li>
  );
}

/**
 * The video timeline under the canvas: play and pause, a scrubber, and the scenes in order. While it
 * plays or is scrubbed, `player` (a canvas over the design) shows the video with its transitions;
 * once it stops, the scene at the playhead becomes the one being edited.
 *
 * Keys: K play or pause, J and L back or forward 1 second, Home and End to the start and end,
 * Shift+Left and Shift+Right to the previous or next scene (when no layer is selected, since the
 * arrows nudge layers then).
 */
export function TimelineBar({
  editor,
  doc,
  media,
  player,
  view,
  handle,
  loaded = 0,
}: {
  editor: Editor;
  doc: Doc;
  media: MediaSource;
  /** Counts media loads (see `SceneThumb`). */
  loaded?: number;
  player: RefObject<HTMLCanvasElement | null>;
  view: RefObject<HTMLDivElement | null>;
  handle?: Ref<PlayerHandle>;
}) {
  const video = doc.video!;
  const duration = timelineDuration(video);
  const starts = sceneStarts(video);
  const [t, setT] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [loading, setLoading] = useState(false);
  // Playing or scrubbing: the player canvas is showing.
  const [active, setActive] = useState(false);
  // Loop playback: when on, playing restarts from the beginning at the end. The ref is what the frame loop reads.
  const [looping, setLooping] = useState(false);
  const [muted, setMuted] = useState(false);
  const [speed, setSpeed] = useState<number>(1);
  const [tracksOpen, setTracksOpen] = useState(false);
  const loopOn = useRef(false);
  const mutedRef = useRef(false);
  const speedRef = useRef(1);
  const [drag, setDrag] = useState<Drag | null>(null);
  const time = useRef(0);
  const mode = useRef<"idle" | "playing" | "scrubbing">("idle");
  const wasPlaying = useRef(false);
  const frame = useRef(0);
  const clock = useRef({ from: 0, at: 0 });
  const lastSfxTick = useRef(0);

  const triggerSfxWindow = (fromMs: number, toMs: number, currentDoc: Doc) => {
    if (mutedRef.current) return;
    const cues = currentDoc.video?.sfx;
    if (!cues?.length) return;
    const ctx = getSharedAudioContext();
    if (!ctx) return;
    for (const cue of cues) {
      if (cue.timeMs > fromMs && cue.timeMs <= toMs) {
        playSfxPreset(ctx, cue.preset, cue.volume);
      }
    }
  };

  const paint = () => {
    const canvas = player.current;
    const box = view.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !box || !ctx) return;
    const dpr = window.devicePixelRatio || 1;
    const w = Math.round(box.clientWidth * dpr);
    const h = Math.round(box.clientHeight * dpr);
    if (canvas.width !== w || canvas.height !== h) Object.assign(canvas, { width: w, height: h });
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const v = editor.getState().viewport;
    editor.renderFrame(ctx, time.current, [dpr * v.zoom, 0, 0, dpr * v.zoom, dpr * v.panX, dpr * v.panY], dpr);
  };

  const show = (on: boolean) => {
    if (player.current) player.current.style.visibility = on ? "visible" : "hidden";
  };

  const loop = (now: number) => {
    const doc = editor.core.doc;
    if (!doc.video) return;
    const end = timelineDuration(doc.video);
    if (mode.current === "playing") {
      const prev = lastSfxTick.current;
      const nextTime = Math.min(end, clock.current.from + (now - clock.current.at) * speedRef.current);
      if (nextTime >= end && loopOn.current) {
        time.current = 0;
        clock.current = { from: 0, at: now };
        triggerSfxWindow(-1, 0, doc);
        lastSfxTick.current = 0;
      } else {
        time.current = nextTime;
        triggerSfxWindow(prev, nextTime, doc);
        lastSfxTick.current = nextTime;
      }
      syncClips(doc, time.current, media, true, speedRef.current);
    }
    paint();
    setT(time.current);
    if (mode.current === "playing" && time.current >= end) {
      settle();
      return;
    }
    if (mode.current !== "idle") frame.current = requestAnimationFrame(loop);
  };

  /** Stops at the playhead: that moment's scene becomes the edited one, its clips paused at that frame. */
  function settle() {
    cancelAnimationFrame(frame.current);
    mode.current = "idle";
    setActive(false);
    setPlaying(false);
    const doc = editor.core.doc;
    if (!doc.video) return;
    pauseClips(doc, media);
    const cmd = goToScene(doc, locate(doc.video, time.current).index);
    if (cmd) editor.core.dispatch(cmd);
    syncClips(editor.core.doc, time.current, media, false);
    show(false);
    editor.invalidate();
  }

  const run = (next: "playing" | "scrubbing") => {
    cancelAnimationFrame(frame.current);
    mode.current = next;
    setActive(true);
    clock.current = { from: time.current, at: performance.now() };
    show(true);
    frame.current = requestAnimationFrame(loop);
  };

  async function play() {
    const doc = editor.core.doc;
    if (!doc.video || loading) return;
    editor.core.endTextEdit(true);
    editor.core.select([]);
    if (time.current >= timelineDuration(doc.video) - 1) time.current = 0;
    lastSfxTick.current = time.current === 0 ? -1 : time.current;
    // Warm up shared AudioContext inside user click handler before rAF triggers cues.
    getSharedAudioContext();
    setLoading(true);
    // Clips and photos of other scenes load on demand; wait so playback doesn't start on blanks.
    await media.ready(timelineMedia(doc));
    setLoading(false);
    setPlaying(true);
    run("playing");
  }

  const toggle = () => (mode.current === "playing" ? settle() : void play());

  const toggleLoop = () => {
    loopOn.current = !loopOn.current;
    setLooping(loopOn.current);
  };

  const toggleMute = () => {
    mutedRef.current = !mutedRef.current;
    setMuted(mutedRef.current);
    setPreviewMuted(mutedRef.current);
  };

  const cycleSpeed = () => {
    const speeds = [0.5, 1, 1.5, 2];
    const next = speeds[(speeds.indexOf(speedRef.current) + 1) % speeds.length] ?? 1;
    speedRef.current = next;
    setSpeed(next);
    if (mode.current === "playing") clock.current = { from: time.current, at: performance.now() };
  };

  useImperativeHandle(handle, () => ({
    pause: () => mode.current !== "idle" && settle(),
    seek: (ms: number) => seek(ms),
    timeMs: () => time.current,
  }));

  useEffect(
    () => () => {
      cancelAnimationFrame(frame.current);
      if (editor.core.doc.video) {
        pauseClips(editor.core.doc, media);
      }
      setPreviewMuted(false);
    },
    [editor, media],
  );

  // While nothing plays, the playhead stays inside the scene being edited (it moves with undo too).
  const shown = !active && locate(video, t).index !== video.current ? starts[video.current]! : t;
  useEffect(() => {
    if (!active) time.current = shown;
  }, [active, shown]);

  const dispatch = (cmd: Command | null) => {
    if (mode.current !== "idle") settle();
    if (cmd) editor.core.dispatch(cmd);
  };
  const goTo = (index: number) => {
    if (mode.current !== "idle") settle();
    const cmd = goToScene(editor.core.doc, index);
    if (cmd) editor.core.dispatch(cmd);
    time.current = sceneStarts(editor.core.doc.video!)[index]!;
    setT(time.current);
    syncClips(editor.core.doc, time.current, media, false);
  };
  /** Moves the playhead. While playing it carries on from there; otherwise the scene there becomes the one being edited. */
  const seek = (ms: number) => {
    const v = editor.core.doc.video;
    if (!v) return;
    const next = Math.max(0, Math.min(timelineDuration(v), ms));
    if (mode.current === "playing") {
      time.current = next;
      lastSfxTick.current = next;
      clock.current = { from: next, at: performance.now() };
      syncClips(editor.core.doc, next, media, true, speedRef.current);
      return;
    }
    time.current = next;
    setT(next);
    settle();
  };
  const rename = (index: number, name: string) => dispatch(updateScene(editor.core.doc, index, { name }));
  const drop = (to: number) => {
    const from = drag?.from;
    setDrag(null);
    if (from === undefined || from === to) return;
    dispatch(moveScene(editor.core.doc, from, to));
  };

  // Timeline keys. Ignored while typing, while a text layer is being edited, and with Ctrl, Cmd or Alt held.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || isTyping(e.target)) return;
      const state = editor.getState();
      const v = editor.core.doc.video;
      if (!v || state.editing) return;
      const key = e.key.toLowerCase();
      if (e.shiftKey && (e.key === "ArrowLeft" || e.key === "ArrowRight")) {
        // With layers selected the arrows nudge them, so leave Shift+arrows to the editor then.
        const index = v.current + (e.key === "ArrowRight" ? 1 : -1);
        if (state.selection.length > 0 || index < 0 || index >= v.scenes.length) return;
        goTo(index);
      } else if (e.shiftKey) {
        return;
      } else if (key === "k") {
        if (e.repeat) return;
        toggle();
      } else if (key === "j") seek(time.current - 1000);
      else if (key === "l") seek(time.current + 1000);
      else if (key === "s") {
        if (v.scenes.length < LIMITS.scenes) dispatch(splitScene(editor.core.doc, time.current, newNodeId()));
      } else if (key === "q") dispatch(trimSceneAt(editor.core.doc, time.current, "start"));
      else if (key === "w") dispatch(trimSceneAt(editor.core.doc, time.current, "end"));
      else if (e.key === "Home") seek(0);
      else if (e.key === "End") seek(timelineDuration(v));
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const full = video.scenes.length >= LIMITS.scenes;
  const current = video.current;
  const sceneCount = video.scenes.length;
  const atScene = locate(video, shown);
  const splitTarget = video.scenes[atScene.index]!;
  const canCut = Math.round(atScene.local) >= LIMITS.sceneMsMin && splitTarget.durationMs - Math.round(atScene.local) >= LIMITS.sceneMsMin;
  const canSplit = !full && canCut;

  return (
    <section aria-label="Timeline" className="glass-panel mt-2 flex flex-none flex-col gap-2 rounded-[20px] px-3 py-2.5 text-[13px]">
      <div className="flex items-center gap-2">
        <IconButton label={playing ? "Pause (K)" : loading ? "Loading media" : "Play (K)"} onClick={toggle} disabled={loading}>
          {playing ? <Pause aria-hidden /> : <Play aria-hidden />}
        </IconButton>
        <span className="w-[92px] flex-none text-muted tabular-nums">
          <span className="text-text">{formatTime(shown)}</span> / {formatTime(duration)}
        </span>
        <span className="flex-none text-muted tabular-nums">
          {sceneCount} {sceneCount === 1 ? "scene" : "scenes"}
        </span>
        <div className="relative min-w-0 flex-1">
          <input
            type="range"
            aria-label="Playhead"
            aria-valuetext={formatTime(shown)}
            min={0}
            max={duration}
            step={10}
            value={shown}
            onPointerDown={() => {
              wasPlaying.current = mode.current === "playing";
              run("scrubbing");
            }}
            onChange={(e) => {
              time.current = Number(e.target.value);
              setT(time.current);
              if (mode.current === "scrubbing") syncClips(editor.core.doc, time.current, media, false);
              else if (mode.current === "idle") {
                // Keyboard: jump straight there.
                settle();
              } else clock.current = { from: time.current, at: performance.now() };
            }}
            onPointerUp={() => {
              if (mode.current !== "scrubbing") return;
              if (wasPlaying.current) {
                mode.current = "playing";
                clock.current = { from: time.current, at: performance.now() };
              } else settle();
            }}
            className="block h-4 w-full cursor-pointer accent-(--text)"
          />
          {/* Marks: the scene being edited, and a tick where each later scene starts. */}
          <div aria-hidden className="pointer-events-none absolute inset-0">
            <span
              className="absolute inset-y-0 rounded-sm bg-text/10"
              style={{
                left: trackX(starts[current]! / duration),
                width: `calc((100% - ${2 * THUMB_INSET}px) * ${video.scenes[current]!.durationMs / duration})`,
              }}
            />
            {video.scenes.slice(1).map((scene, i) => (
              <span key={scene.id} className="absolute inset-y-0.5 w-px bg-muted" style={{ left: trackX(starts[i + 1]! / duration) }} />
            ))}
            {(video.markers ?? []).map((m) => (
              <span key={m.id} className="absolute top-0 h-2 w-1 -translate-x-1/2 rounded-b-sm bg-text" style={{ left: trackX(m.timeMs / duration) }} />
            ))}
          </div>
        </div>
        <button
          type="button"
          aria-label={`Playback speed ${speed}x`}
          title="Cycle preview speed"
          onClick={cycleSpeed}
          className="flex h-8 flex-none items-center justify-center rounded-lg px-2 text-[12px] font-medium text-text tabular-nums hover:bg-field"
        >
          {speed}x
        </button>
        <button
          type="button"
          aria-label={muted ? "Unmute preview" : "Mute preview"}
          aria-pressed={muted}
          title={muted ? "Unmute preview" : "Mute preview"}
          onClick={toggleMute}
          className={cn("flex size-8 flex-none items-center justify-center rounded-lg text-text hover:bg-field [&_svg]:size-[18px]", muted && "bg-field text-muted")}
        >
          {muted ? <VolumeX aria-hidden /> : <Volume2 aria-hidden />}
        </button>
        <button
          type="button"
          aria-label="Toggle multi-track view"
          aria-pressed={tracksOpen}
          title="Layer, audio and caption tracks"
          onClick={() => setTracksOpen((v) => !v)}
          className={cn("flex size-8 flex-none items-center justify-center rounded-lg text-text hover:bg-field [&_svg]:size-[18px]", tracksOpen && "bg-field shadow-[inset_0_0_0_1px_var(--text)]")}
        >
          <Layers aria-hidden />
        </button>
        <button
          type="button"
          aria-label="Loop playback"
          aria-pressed={looping}
          title="Loop playback"
          onClick={toggleLoop}
          className={cn("flex size-8 flex-none items-center justify-center rounded-lg text-text hover:bg-field [&_svg]:size-[18px]", looping && "bg-field shadow-[inset_0_0_0_1px_var(--text)]")}
        >
          <Repeat aria-hidden />
        </button>
        <IconButton label="Step back 1 frame" onClick={() => seek(Math.max(0, shown - 33))}>
          <ChevronLeft aria-hidden />
        </IconButton>
        <IconButton label="Step forward 1 frame" onClick={() => seek(Math.min(duration, shown + 33))}>
          <ChevronRight aria-hidden />
        </IconButton>
        <IconButton
          label="Add chapter marker at playhead"
          onClick={() => dispatch(addMarker(editor.core.doc, shown, `Marker ${(video.markers?.length ?? 0) + 1}`))}
          disabled={(video.markers?.length ?? 0) >= LIMITS.markersMax}
        >
          <Flag aria-hidden />
        </IconButton>
        <IconButton
          label={canSplit ? "Split scene at playhead (S)" : "Move playhead inside scene to split"}
          onClick={() => dispatch(splitScene(editor.core.doc, shown, newNodeId()))}
          disabled={!canSplit}
        >
          <Scissors aria-hidden />
        </IconButton>
        <IconButton
          label={canCut ? "Trim scene start to playhead (Q)" : "Move playhead inside scene to trim"}
          onClick={() => dispatch(trimSceneAt(editor.core.doc, shown, "start"))}
          disabled={!canCut}
        >
          <ArrowLeftToLine aria-hidden />
        </IconButton>
        <IconButton
          label={canCut ? "Trim scene end to playhead (W)" : "Move playhead inside scene to trim"}
          onClick={() => dispatch(trimSceneAt(editor.core.doc, shown, "end"))}
          disabled={!canCut}
        >
          <ArrowRightToLine aria-hidden />
        </IconButton>
      </div>

      {tracksOpen && (
        <div className="flex max-h-[136px] flex-col gap-1 overflow-y-auto rounded-xl bg-field/70 p-2 text-[11px]">
          {doc.root.map((id) => {
            const node = doc.nodes[id];
            if (!node) return null;
            const scene = video.scenes[current]!;
            const win = layerWindow(video.layers[id]?.timing, scene.durationMs);
            const leftPct = (win.startMs / scene.durationMs) * 100;
            const widthPct = Math.max(4, (win.durationMs / scene.durationMs) * 100);
            const selected = editor.getState().selection.includes(id);
            const localMs = atScene.index === current ? Math.round(atScene.local) : 0;
            return (
              <div key={id} className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => editor.core.select([id])}
                  className={cn("w-24 flex-none truncate text-left font-medium", selected ? "text-text" : "text-muted hover:text-text")}
                >
                  {node.name}
                </button>
                <div className="relative h-5 min-w-0 flex-1 rounded-md bg-bg/70">
                  <button
                    type="button"
                    onClick={() => editor.core.select([id])}
                    title={`${node.name}: ${(win.startMs / 1000).toFixed(1)}s - ${(win.endMs / 1000).toFixed(1)}s`}
                    className={cn("absolute inset-y-0.5 rounded-sm transition", selected ? "bg-text text-bg" : "bg-text/25 hover:bg-text/40")}
                    style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                  />
                </div>
                <div className="flex flex-none items-center gap-0.5">
                  <button
                    type="button"
                    title="Trim layer start to playhead"
                    onClick={() => dispatch(trimLayerAt(editor.core.doc, id, localMs, "start"))}
                    className="rounded px-1.5 py-0.5 text-[10px] text-muted hover:bg-line hover:text-text"
                  >
                    In
                  </button>
                  <button
                    type="button"
                    title="Split layer at playhead"
                    onClick={() => dispatch(splitLayerAt(editor.core.doc, id, localMs))}
                    className="rounded px-1.5 py-0.5 text-[10px] text-muted hover:bg-line hover:text-text"
                  >
                    Split
                  </button>
                  <button
                    type="button"
                    title="Trim layer end to playhead"
                    onClick={() => dispatch(trimLayerAt(editor.core.doc, id, localMs, "end"))}
                    className="rounded px-1.5 py-0.5 text-[10px] text-muted hover:bg-line hover:text-text"
                  >
                    Out
                  </button>
                </div>
              </div>
            );
          })}
          {(video.audio ?? []).map((track) => {
            const span = audioTrackSpan(editor.core.doc, track);
            return (
              <div key={track.id} className="flex items-center gap-2">
                <span className="flex w-24 flex-none items-center gap-1 truncate text-muted">
                  <Music aria-hidden className="size-3 flex-none" />
                  <span className="truncate">{track.name || "Music"}</span>
                </span>
                <div className="relative h-4 min-w-0 flex-1 rounded-md bg-bg/70">
                  <button
                    type="button"
                    onClick={() => seek(span.startMs)}
                    title={`${track.name || "Music"}: ${formatTime(span.startMs)} to ${formatTime(span.endMs)}`}
                    className="absolute inset-y-0.5 rounded-sm bg-text/35 hover:bg-text/55"
                    style={{ left: `${(span.startMs / duration) * 100}%`, width: `${Math.max(2, ((span.endMs - span.startMs) / duration) * 100)}%` }}
                  />
                </div>
              </div>
            );
          })}
          {(video.captions?.cues.length ?? 0) > 0 && (
            <div className="flex items-center gap-2">
              <span className="flex w-24 flex-none items-center gap-1 truncate text-muted">
                <Subtitles aria-hidden className="size-3 flex-none" />
                <span>Captions</span>
              </span>
              <div className="relative h-4 min-w-0 flex-1 rounded-md bg-bg/70">
                {video.captions!.cues.map((cap) => (
                  <button
                    key={cap.id}
                    type="button"
                    onClick={() => seek(cap.startMs)}
                    title={cap.text}
                    className="absolute inset-y-0.5 rounded-sm bg-text/30 hover:bg-text/55"
                    style={{ left: `${(cap.startMs / duration) * 100}%`, width: `${Math.max(1.5, ((cap.endMs - cap.startMs) / duration) * 100)}%` }}
                  />
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {(video.markers?.length ?? 0) > 0 && (
        <div data-scroll-x className="flex items-center gap-1.5 overflow-x-auto pb-0.5 text-[11px]">
          <span className="flex flex-none items-center gap-1 text-muted">
            <Flag aria-hidden className="size-3.5" />
            Markers
          </span>
          {video.markers!.map((m) => (
            <span key={m.id} className="flex flex-none items-center gap-1 rounded-md bg-field px-2 py-0.5 text-text">
              <button type="button" onClick={() => seek(m.timeMs)} className="hover:underline">
                {m.label} <span className="text-muted tabular-nums">{formatTime(m.timeMs)}</span>
              </button>
              <button type="button" aria-label={`Remove ${m.label}`} onClick={() => dispatch(removeMarker(editor.core.doc, m.id))} className="text-muted hover:text-text">
                <X aria-hidden className="size-3" />
              </button>
            </span>
          ))}
          {video.scenes.length >= 2 && (
            <button
              type="button"
              onClick={() => void planSnapScenesToMarkers(editor.core)}
              className="flex-none rounded-md bg-field px-2 py-0.5 font-medium text-text hover:bg-line"
            >
              Snap scenes
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              const txt = exportMarkersAsYouTubeChapters(video.markers!);
              void navigator.clipboard?.writeText(txt).catch(() => {});
            }}
            className="flex-none rounded-md bg-field px-2 py-0.5 font-medium text-text hover:bg-line"
          >
            Copy chapters
          </button>
        </div>
      )}

      {(video.sfx?.length ?? 0) > 0 && (
        <div data-scroll-x className="flex items-center gap-1.5 overflow-x-auto pb-0.5 text-[11px]">
          <span className="flex flex-none items-center gap-1 text-muted">
            <Volume2 aria-hidden className="size-3.5" />
            Sounds
          </span>
          {video.sfx!.map((cue) => (
            <button
              key={cue.id}
              type="button"
              title={`${cue.name} at ${formatTime(cue.timeMs)}`}
              onClick={() => seek(cue.timeMs)}
              className="flex flex-none items-center gap-1 rounded-md bg-field px-2 py-0.5 text-text hover:bg-line"
            >
              <span>{cue.name}</span>
              <span className="text-muted tabular-nums">{formatTime(cue.timeMs)}</span>
            </button>
          ))}
        </div>
      )}

      {(video.audio?.length ?? 0) > 0 && (
        <div data-scroll-x className="flex items-center gap-1.5 overflow-x-auto pb-0.5 text-[11px]">
          <span className="flex flex-none items-center gap-1 text-muted">
            <Music aria-hidden className="size-3.5" />
            Music
          </span>
          {video.audio!.map((track) => {
            const asset = doc.assets[track.assetId];
            const plays = asset?.kind === "audio" ? (track.trimEndMs ?? asset.durationMs) - track.trimStartMs : 0;
            const end = Math.min(track.startMs + plays, timelineDuration(video));
            const when = track.loop ? `from ${formatTime(track.startMs)}, looping` : `${formatTime(track.startMs)} to ${formatTime(end)}`;
            return (
              <button
                key={track.id}
                type="button"
                title={`${track.name || "Sound"}: ${when}`}
                onClick={() => seek(track.startMs)}
                className="flex max-w-[240px] flex-none items-center gap-1 rounded-md bg-field px-2 py-0.5 text-text hover:bg-line"
              >
                <span className="truncate">{track.name || "Sound"}</span>
                <span className="flex-none text-muted tabular-nums">{when}</span>
              </button>
            );
          })}
        </div>
      )}

      <div className="flex items-center gap-2">
        <ol aria-label="Scenes" data-scroll-x className="flex min-w-0 flex-1 gap-1.5 overflow-x-auto py-0.5">
          {video.scenes.map((scene, i) => (
            <SceneTile
              key={scene.id}
              editor={editor}
              doc={doc}
              index={i}
              scene={scene}
              start={starts[i]!}
              current={i === current}
              loaded={loaded}
              drag={drag}
              onSelect={() => goTo(i)}
              onRename={(name) => rename(i, name)}
              onDragStart={() => setDrag({ from: i, over: i })}
              onDragOver={() => setDrag((d) => (d && d.over !== i ? { ...d, over: i } : d))}
              onDrop={() => drop(i)}
              onDragEnd={() => setDrag(null)}
            />
          ))}
        </ol>
        <button
          type="button"
          disabled={full}
          title={full ? `A video can have up to ${LIMITS.scenes} scenes.` : undefined}
          onClick={() => dispatch(addScene(editor.core.doc, newNodeId()))}
          className="glass-btn glass-secondary flex h-11 flex-none items-center gap-1.5 rounded-lg px-3 text-[13px] font-medium disabled:opacity-50"
        >
          <GlassSurface variant="secondary" />
          <Plus aria-hidden className="size-4" />
          <span className="glass-label">Add scene</span>
        </button>
        <div className="flex flex-none items-center">
          <IconButton label="Move scene earlier" onClick={() => dispatch(moveScene(editor.core.doc, current, current - 1))} disabled={current === 0}>
            <ChevronLeft aria-hidden />
          </IconButton>
          <IconButton label="Move scene later" onClick={() => dispatch(moveScene(editor.core.doc, current, current + 1))} disabled={current === video.scenes.length - 1}>
            <ChevronRight aria-hidden />
          </IconButton>
          <IconButton label="Duplicate scene" onClick={() => dispatch(duplicateScene(editor.core.doc, newNodeId()))} disabled={full}>
            <Copy aria-hidden />
          </IconButton>
          <IconButton label="Delete scene" onClick={() => dispatch(removeScene(editor.core.doc, current))} disabled={video.scenes.length <= 1}>
            <Trash2 aria-hidden />
          </IconButton>
        </div>
      </div>
    </section>
  );
}
