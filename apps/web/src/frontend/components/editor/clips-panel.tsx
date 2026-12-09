"use client";

import type { Editor } from "@vash/engine";
import { Film, Upload } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { GlassSurface } from "@/frontend/components/ui/glass-surface";
import { ApiError, getMe, listClips, uploadVideo, VIDEO_TYPES, type Photo } from "@/frontend/lib/api";
import { formatTime } from "@/frontend/lib/video-playback";
import { PHOTO_DRAG_TYPE, placePhotos, toVideoRef } from "./photo-actions";

/**
 * The Videos panel of a video design: upload short clips, then click one to put it in the selected
 * frame (or the next empty one), or drag it onto a frame. Uploading needs an account.
 */
export function ClipsPanel({ editor }: { editor: Editor | null }) {
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  const [clips, setClips] = useState<Photo[] | null>(null);
  const [cursor, setCursor] = useState<string | null>(null);
  const [progress, setProgress] = useState<string | null>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const input = useRef<HTMLInputElement>(null);

  async function load(next: string | null) {
    try {
      const page = await listClips(next);
      setClips((c) => [...(next ? (c ?? []) : []), ...page.items]);
      setCursor(page.nextCursor);
    } catch (err) {
      setClips((c) => c ?? []);
      setErrors([err instanceof ApiError ? err.message : "Your videos couldn't be loaded."]);
    }
  }

  useEffect(() => {
    void getMe()
      .then((me) => {
        setSignedIn(me !== null);
        if (me) void load(null);
      })
      .catch(() => setSignedIn(false));
  }, []);

  async function upload(files: File[]) {
    if (!editor || files.length === 0) return;
    setErrors([]);
    const failed: string[] = [];
    const placed = [];
    for (const [i, file] of files.entries()) {
      setProgress(`Uploading ${i + 1} of ${files.length}…`);
      try {
        const ref = toVideoRef(await uploadVideo(file));
        if (ref) placed.push(ref);
      } catch (err) {
        failed.push(err instanceof ApiError ? err.message : `${file.name} couldn't be uploaded.`);
      }
    }
    setProgress(null);
    setErrors(failed);
    placePhotos(editor, placed);
    if (placed.length) void load(null);
  }

  const ready = (clips ?? []).filter((c) => toVideoRef(c));

  return (
    <>
      <h2 className="text-[15px] font-semibold">Videos</h2>
      {signedIn === false ? (
        <p className="rounded-xl bg-field p-3 text-[12px] text-muted">
          Uploading video clips needs an account, because clips are stored with it.{" "}
          <Link href="/signin" className="font-medium text-text underline">
            Sign in
          </Link>{" "}
          to add them. You can still use text, shapes and scenes.
        </p>
      ) : (
        <>
          <input
            ref={input}
            type="file"
            multiple
            hidden
            accept={VIDEO_TYPES.join(",")}
            onChange={(e) => {
              void upload([...(e.target.files ?? [])]);
              e.target.value = "";
            }}
          />
          <button
            type="button"
            disabled={!editor || !signedIn || progress !== null}
            onClick={() => input.current?.click()}
            className="glass-btn glass-secondary flex h-9 items-center justify-center gap-2 rounded-xl text-[13px] font-medium disabled:opacity-60"
          >
            <GlassSurface variant="secondary" />
            <Upload aria-hidden className="size-4" />
            <span className="glass-label">{progress ?? "Upload videos"}</span>
          </button>
          <p className="text-[12px] text-muted">MP4 or WebM, up to 60 seconds and 50 MB each. Clips play with their sound (turn it down or off under Video clip) and loop if shorter than their scene.</p>
          {errors.length > 0 && (
            <ul role="alert" className="flex flex-col gap-1 text-[12px] text-danger">
              {errors.map((e) => (
                <li key={e}>{e}</li>
              ))}
            </ul>
          )}
          {clips === null ? (
            <div className="grid grid-cols-2 gap-2" aria-hidden>
              {[0, 1].map((i) => (
                <div key={i} className="aspect-video animate-pulse rounded-lg bg-field" />
              ))}
            </div>
          ) : ready.length === 0 ? (
            <p className="rounded-xl bg-field p-3 text-[12px] text-muted">No videos yet. Upload a clip to add it to this scene.</p>
          ) : (
            <ul className="grid grid-cols-2 gap-2" aria-label="Your videos">
              {ready.map((c) => (
                <li key={c.id}>
                  <button
                    type="button"
                    draggable
                    aria-label={`Use this video (${formatTime(c.durationMs ?? 0)})`}
                    onDragStart={(e) => {
                      e.dataTransfer.setData(PHOTO_DRAG_TYPE, JSON.stringify(toVideoRef(c)));
                      e.dataTransfer.effectAllowed = "copy";
                    }}
                    onClick={() => editor && placePhotos(editor, [toVideoRef(c)!])}
                    className="flex aspect-video w-full flex-col items-center justify-center gap-1 rounded-lg bg-field text-muted transition hover:bg-line hover:text-text active:scale-[.97]"
                  >
                    <Film aria-hidden className="size-5" strokeWidth={1.75} />
                    <span className="text-[11px] tabular-nums">
                      {c.width} × {c.height} · {formatTime(c.durationMs ?? 0)}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          {cursor && (
            <button type="button" onClick={() => void load(cursor)} className="self-start text-[13px] font-medium hover:underline">
              Show more
            </button>
          )}
        </>
      )}
    </>
  );
}
