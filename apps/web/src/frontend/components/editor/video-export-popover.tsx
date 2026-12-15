"use client";

import { sceneStarts, timelineAudio, timelineDuration, timelineMedia, type Editor } from "@vash/engine";
import type { Doc } from "@vash/schema";
import { ChevronDown, Download } from "lucide-react";
import Link from "next/link";
import { useEffect, useId, useRef, useState, type RefObject } from "react";
import { Button, buttonClass } from "@/frontend/components/ui/button";
import { GlassSurface } from "@/frontend/components/ui/glass-surface";
import { getMe } from "@/frontend/lib/api";
import { exportVideoName } from "@/frontend/lib/export-name";
import { cn } from "@/frontend/lib/utils";
import { formatTime, hasSound, pauseClips, pickRecorderType, recordVideo, syncClips, whenClipsPlaying } from "@/frontend/lib/video-playback";
import type { MediaSource, PlayerHandle } from "./timeline-bar";

const SCALES = [
  { value: 1, label: "Full" },
  { value: 0.5, label: "Half" },
] as const;

function save(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = Object.assign(document.createElement("a"), { href: url, download: name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** Even pixel sizes: most video encoders refuse odd ones. */
const even = (n: number) => Math.max(2, Math.round(n / 2) * 2);

/**
 * Exports a video design as MP4 (or WebM where the browser can't record MP4). The browser records
 * it while it plays once in real time; nothing is uploaded. Exporting needs an account.
 */
export function VideoExportPopover({
  editor,
  doc,
  media,
  player,
  open,
  onOpenChange,
}: {
  editor: Editor | null;
  doc: Doc;
  media: MediaSource | null;
  player: RefObject<PlayerHandle | null>;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  const [scale, setScale] = useState<number>(1);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const abort = useRef<AbortController | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const id = useId();
  const recording = progress !== null;

  useEffect(() => {
    if (!open || signedIn !== null) return;
    getMe()
      .then((me) => setSignedIn(me !== null))
      .catch(() => setSignedIn(false));
  }, [open, signedIn]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!recording && !root.current?.contains(e.target as Node)) onOpenChange(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || recording) return;
      e.stopPropagation();
      onOpenChange(false);
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey, true);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey, true);
    };
  }, [open, recording, onOpenChange]);

  // Clips and sound effects give the file a sound track.
  const sound = hasSound(doc);
  const type = typeof MediaRecorder === "undefined" ? null : pickRecorderType((m) => MediaRecorder.isTypeSupported(m), sound);
  const duration = doc.video ? timelineDuration(doc.video) : 0;
  const width = even(doc.artboard.width * scale);
  const height = even(doc.artboard.height * scale);

  async function exportVideo() {
    if (!editor || !media || !type || !doc.video) return;
    setError(null);
    setDone(false);
    player.current?.pause();
    const controller = new AbortController();
    abort.current = controller;
    setProgress(0);
    try {
      await media.ready([...timelineMedia(editor.core.doc), ...timelineAudio(editor.core.doc)]);
      const s = width / doc.artboard.width;
      const blob = await recordVideo({
        width,
        height,
        durationMs: duration,
        type,
        sfxCues: editor.core.doc.video?.sfx,
        clipSound: Object.values(editor.core.doc.assets).some((a) => a.kind === "video" || a.kind === "audio"),
        signal: controller.signal,
        onFrame: (t) => {
          syncClips(editor.core.doc, t, media, true);
          setProgress(t);
        },
        ready: () => whenClipsPlaying(editor.core.doc, media),
        paint: (ctx, t) => editor.renderFrame(ctx, t, [s, 0, 0, s, 0, 0], s),
      });
      save(blob, exportVideoName(doc.meta.title, type.ext));
      setDone(true);
    } catch (e) {
      if (!(e instanceof DOMException && e.name === "AbortError")) setError(e instanceof Error ? e.message : "Export failed. Try again.");
    } finally {
      abort.current = null;
      setProgress(null);
      // Put the clips back where the edited scene shows them.
      const now = editor.core.doc;
      if (now.video) {
        pauseClips(now, media);
        syncClips(now, sceneStarts(now.video)[now.video.current]!, media, false);
      }
      editor.invalidate();
    }
  }

  return (
    <div ref={root} className="relative">
      <button type="button" className={buttonClass("primary", "sm")} aria-haspopup="dialog" aria-expanded={open} aria-controls={id} onClick={() => onOpenChange(!open)}>
        <GlassSurface variant="primary" />
        <span className="glass-label">Export</span>
        <ChevronDown aria-hidden className="size-3.5" />
      </button>
      {open && (
        <div
          id={id}
          role="dialog"
          aria-label="Export video"
          className="absolute top-full right-0 z-40 mt-1.5 flex w-[300px] flex-col gap-4 rounded-2xl bg-bg p-4 shadow-[0_0_0_.5px_var(--line),0_12px_32px_rgba(0,0,0,.16)]"
        >
          <div className="flex items-baseline justify-between">
            <h2 className="text-sm font-semibold">Export video</h2>
            <span className="text-[13px] text-muted">{type ? type.ext.toUpperCase() : "Video"}</span>
          </div>

          {signedIn === false ? (
            <p className="text-[13px] text-muted">
              Exporting videos needs an account.{" "}
              <Link href="/signin" className="font-medium text-text underline">
                Sign in
              </Link>{" "}
              and this design comes with you.
            </p>
          ) : !type ? (
            <p role="alert" className="text-[13px] text-danger">
              This browser can&apos;t record video. Try a recent Chrome, Edge, Firefox or Safari.
            </p>
          ) : (
            <>
              <div className="flex flex-col gap-2">
                <span id={`${id}-size`} className="text-[13px] font-medium">
                  Size
                </span>
                <div role="radiogroup" aria-labelledby={`${id}-size`} className="flex rounded-[10px] bg-field p-[3px]">
                  {SCALES.map((o) => (
                    <button
                      key={o.value}
                      type="button"
                      role="radio"
                      aria-checked={scale === o.value}
                      disabled={recording}
                      onClick={() => setScale(o.value)}
                      className={cn(
                        "flex h-[44px] flex-1 flex-col items-center justify-center rounded-[7px] text-muted hover:text-text",
                        scale === o.value && "bg-(--seg) text-text shadow-(--segsh)",
                      )}
                    >
                      <span className="text-[13px] font-medium">{o.label}</span>
                      <span className="text-[11px] tabular-nums">
                        {even(doc.artboard.width * o.value)} × {even(doc.artboard.height * o.value)}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
              <p className="text-[12px] text-muted">
                The video plays once while it records, so this takes {formatTime(duration)}. Keep this tab open and in view. The file includes the sound of clips, sound effects and music.
              </p>
              {recording && (
                <div className="flex flex-col gap-1.5" aria-live="polite">
                  <div className="h-1.5 overflow-hidden rounded-sm bg-field" role="progressbar" aria-valuemin={0} aria-valuemax={duration} aria-valuenow={Math.round(progress)} aria-label="Recording">
                    <div className="h-full bg-text" style={{ width: `${duration ? (progress / duration) * 100 : 0}%` }} />
                  </div>
                  <span className="text-[12px] text-muted tabular-nums">
                    Recording {formatTime(progress)} of {formatTime(duration)}
                  </span>
                </div>
              )}
              {error && (
                <p role="alert" className="text-[13px] text-danger">
                  {error}
                </p>
              )}
              {recording ? (
                <Button variant="secondary" onClick={() => abort.current?.abort()}>
                  Cancel
                </Button>
              ) : (
                <Button onClick={() => void exportVideo()} disabled={!editor || !media || signedIn !== true} icon={<Download aria-hidden className="size-4" />}>
                  {done ? "Downloaded. Export again" : "Export video"}
                </Button>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
