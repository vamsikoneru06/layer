"use client";

import { photosToScenes, type Editor } from "@vash/engine";
import type { VisualAssetRef } from "@vash/schema";
import { Film, RotateCw, Upload } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { GlassSurface } from "@/frontend/components/ui/glass-surface";
import { ApiError, listPhotos, resolveAssets, UPLOAD_TYPES, type Photo } from "@/frontend/lib/api";
import { localPhotos } from "@/frontend/lib/local-photos";
import { cn } from "@/frontend/lib/utils";
import { Segmented } from "./fields";
import { PHOTO_DRAG_TYPE, PHOTOS_UPLOADED, placePhotos, toAssetRef, uploadAll, type UploadResult } from "./photo-actions";
import { StockPhotos } from "./stock-photos";

/**
 * The Photos panel: upload photos, then click one to put it in the selected frame (or the next empty
 * one), or drag it onto any frame. In a video design, "Make a video" picks multiple photos in order
 * and creates one full-bleed animated scene per photo. The frame tiles add an empty frame. With `local` (a design
 * kept in this browser) the photos are the ones on this device, shown from their stored files.
 */
export function PhotosPanel({ editor, frameTiles, local = false }: { editor: Editor | null; frameTiles: ReactNode; local?: boolean }) {
  const [photos, setPhotos] = useState<Photo[] | null>(null);
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [cursor, setCursor] = useState<string | null>(null);
  const [progress, setProgress] = useState<string | null>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const [slideshow, setSlideshow] = useState(false);
  const [picked, setPicked] = useState<string[]>([]);
  const [source, setSource] = useState<"mine" | "pexels">("mine");
  // Why the photo list couldn't load. Kept apart from upload errors so a load never hides them.
  const [loadError, setLoadError] = useState<string | null>(null);
  // What the last upload couldn't do: files worth another try, and whether storage is full.
  const [failed, setFailed] = useState<Pick<UploadResult, "retry" | "full">>({ retry: [], full: false });
  const input = useRef<HTMLInputElement>(null);
  const objectUrls = useRef<string[]>([]);
  const isVideo = Boolean(editor?.core.doc.video);

  async function show(list: Photo[]) {
    if (list.length === 0) return;
    try {
      const { assets } = await resolveAssets(list.map((p) => p.id));
      setUrls((u) => ({ ...u, ...Object.fromEntries(assets.map((a) => [a.id, a.url])) }));
    } catch {
      // Thumbnails stay blank; the photos still work.
    }
  }

  async function loadLocal() {
    try {
      const list = (await localPhotos.list()).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      objectUrls.current.forEach((u) => URL.revokeObjectURL(u));
      objectUrls.current = list.map((p) => URL.createObjectURL(p.blob));
      setUrls(Object.fromEntries(list.map((p, i) => [p.id, objectUrls.current[i]!])));
      setPhotos(list.map((p) => ({ id: p.id, kind: "photo", mime: p.mime, bytes: p.blob.size, width: p.width, height: p.height, createdAt: p.createdAt })));
      setLoadError(null);
    } catch (err) {
      setPhotos((p) => p ?? []);
      setLoadError(err instanceof Error ? err.message : "Photos on this device couldn't be read.");
    }
  }

  async function load(next: string | null) {
    if (local) return loadLocal();
    try {
      const page = await listPhotos(next);
      setPhotos((p) => [...(next ? (p ?? []) : []), ...page.items]);
      setCursor(page.nextCursor);
      setLoadError(null);
      void show(page.items);
    } catch (err) {
      setPhotos((p) => p ?? []);
      setLoadError(err instanceof ApiError ? err.message : "Your photos couldn't be loaded.");
    }
  }

  useEffect(() => {
    const reload = () => void load(null);
    reload();
    window.addEventListener(PHOTOS_UPLOADED, reload);
    return () => {
      window.removeEventListener(PHOTOS_UPLOADED, reload);
      objectUrls.current.forEach((u) => URL.revokeObjectURL(u));
    };
  }, []);

  async function upload(files: File[]) {
    if (!editor || files.length === 0) return;
    setErrors([]);
    setFailed({ retry: [], full: false });
    const result = await uploadAll(files, (done, total) => setProgress(done < total ? `${local ? "Adding" : "Uploading"} ${done + 1} of ${total}…` : null), local);
    setErrors(result.errors);
    setFailed(result);
    placePhotos(editor, result.photos);
  }

  const alerts = [...(loadError ? [loadError] : []), ...errors];
  const ready = (photos ?? []).filter((p) => toAssetRef(p));

  const togglePick = (id: string) => {
    setPicked((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const makeVideo = () => {
    if (!editor || picked.length === 0) return;
    const refs = picked
      .map((id) => ready.find((p) => p.id === id))
      .map((p) => (p ? toAssetRef(p) : null))
      .filter((r): r is VisualAssetRef => r !== null);
    if (refs.length === 0) return;
    const { command, count } = photosToScenes(editor.core.doc, refs);
    if (!command || count === 0) {
      editor.core.setChrome({ notice: "Couldn't add scenes. Your video may be at the scene or length limit." });
      return;
    }
    editor.core.dispatch(command);
    if (count < refs.length) {
      editor.core.setChrome({ notice: `Added ${count} of ${refs.length} photos (reached video limit).` });
    }
    setPicked([]);
    setSlideshow(false);
  };

  return (
    <>
      <h2 className="text-[15px] font-semibold">Photos</h2>
      <Segmented
        name="Photo source"
        value={source}
        options={[
          { value: "mine", label: "Your photos" },
          { value: "pexels", label: "Pexels" },
        ]}
        onChange={setSource}
      />
      {source === "pexels" ? (
        <StockPhotos editor={editor} />
      ) : (
        <>
        <input
          ref={input}
          type="file"
          multiple
          hidden
          accept={UPLOAD_TYPES.join(",")}
          onChange={(e) => {
            void upload([...(e.target.files ?? [])]);
            e.target.value = "";
          }}
        />
        <button
          type="button"
          disabled={!editor || progress !== null}
          onClick={() => input.current?.click()}
          className="glass-btn glass-secondary flex h-9 items-center justify-center gap-2 rounded-xl text-[13px] font-medium disabled:opacity-60"
        >
          <GlassSurface variant="secondary" />
          <Upload aria-hidden className="size-4" />
          <span className="glass-label">{progress ?? (local ? "Add photos" : "Upload photos")}</span>
        </button>
        {isVideo && ready.length > 0 && (
          <button
            type="button"
            aria-pressed={slideshow}
            onClick={() => {
              setSlideshow((v) => !v);
              setPicked([]);
            }}
            className={cn(
              "flex h-9 items-center justify-center gap-2 rounded-xl px-3 text-[13px] font-medium transition",
              slideshow ? "bg-text text-bg" : "bg-field text-text hover:bg-line",
            )}
          >
            <Film aria-hidden className="size-4" />
            <span>{slideshow ? "Cancel video builder" : "Make a video"}</span>
          </button>
        )}
        {alerts.length > 0 && (
          <ul role="alert" className="flex flex-col gap-1 text-[12px] text-[#c2410c]">
            {alerts.map((e) => (
              <li key={e}>{e}</li>
            ))}
          </ul>
        )}
        {(failed.retry.length > 0 || failed.full) && progress === null && (
          <div className="flex gap-2">
            {failed.retry.length > 0 && (
              <button
                type="button"
                onClick={() => void upload(failed.retry)}
                className="glass-btn glass-secondary flex h-8 items-center gap-1.5 rounded-xl px-3 text-[12px] font-medium"
              >
                <GlassSurface variant="secondary" />
                <RotateCw aria-hidden className="size-3.5" />
                <span className="glass-label">{failed.retry.length > 1 ? `Try ${failed.retry.length} again` : "Try again"}</span>
              </button>
            )}
            {failed.full && (
              <Link href="/media" className="glass-btn glass-secondary flex h-8 items-center rounded-xl px-3 text-[12px] font-medium">
                <GlassSurface variant="secondary" />
                <span className="glass-label">Manage photos</span>
              </Link>
            )}
          </div>
        )}
        <p className="text-[12px] text-muted">
          {slideshow
            ? "Pick photos in order. Each becomes a 3 second scene with a slow camera move and a fade."
            : "Click a photo to fill the selected frame, or the next empty one. Drag it onto any frame to put it there."}
        </p>
        {local && <p className="text-[12px] text-muted">Photos stay on this device until you save the design to an account.</p>}

        {photos === null ? (
          <div className="grid grid-cols-2 gap-2" aria-hidden>
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="aspect-square animate-pulse rounded-lg bg-field" />
            ))}
          </div>
        ) : ready.length === 0 ? (
          <p className="rounded-xl bg-field p-3 text-[12px] text-muted">No photos yet. Upload some, or drop files onto the design.</p>
        ) : (
          <ul className="grid grid-cols-2 gap-2" aria-label="Your photos">
            {ready.map((p) => {
              const order = slideshow ? picked.indexOf(p.id) : -1;
              const isPicked = order >= 0;
              return (
                <li key={p.id}>
                  <button
                    type="button"
                    draggable={!slideshow}
                    aria-label={slideshow ? (isPicked ? `Deselect photo ${order + 1}` : "Select photo for video") : "Use this photo"}
                    aria-pressed={slideshow ? isPicked : undefined}
                    onDragStart={(e) => {
                      if (slideshow) return;
                      e.dataTransfer.setData(PHOTO_DRAG_TYPE, JSON.stringify(toAssetRef(p)));
                      e.dataTransfer.effectAllowed = "copy";
                    }}
                    onClick={() => {
                      if (!editor) return;
                      if (slideshow) togglePick(p.id);
                      else placePhotos(editor, [toAssetRef(p)!]);
                    }}
                    className={cn(
                      "relative block aspect-square w-full overflow-hidden rounded-lg bg-field transition hover:opacity-85 active:scale-[.97]",
                      isPicked && "ring-2 ring-text ring-offset-1 ring-offset-bg",
                    )}
                  >
                    {urls[p.id] && <img src={urls[p.id]} alt="" draggable={false} className="size-full object-cover" />}
                    {isPicked && (
                      <span className="absolute top-1.5 right-1.5 flex size-5 items-center justify-center rounded-md bg-text text-[11px] font-semibold text-bg tabular-nums">
                        {order + 1}
                      </span>
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
        {slideshow && (
          <button
            type="button"
            disabled={!editor || picked.length === 0}
            onClick={makeVideo}
            className="glass-btn glass-secondary h-9 rounded-xl text-[13px] font-medium disabled:opacity-45"
          >
            <GlassSurface variant="secondary" />
            <span className="glass-label">{picked.length === 0 ? "Pick photos above" : `Add ${picked.length} ${picked.length === 1 ? "scene" : "scenes"}`}</span>
          </button>
        )}
        {cursor && (
          <button type="button" onClick={() => void load(cursor)} className="self-start text-[13px] font-medium hover:underline">
            Show more
          </button>
        )}
        </>
      )}

      <h3 className="pt-1 text-[13px] font-semibold">Empty frames</h3>
      {frameTiles}
    </>
  );
}
