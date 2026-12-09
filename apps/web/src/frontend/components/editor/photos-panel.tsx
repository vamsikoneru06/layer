"use client";

import { photosToScenes, type Editor } from "@vash/engine";
import type { VisualAssetRef } from "@vash/schema";
import { Film, Upload } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { GlassSurface } from "@/frontend/components/ui/glass-surface";
import { ApiError, listPhotos, resolveAssets, UPLOAD_TYPES, type Photo } from "@/frontend/lib/api";
import { cn } from "@/frontend/lib/utils";
import { Segmented } from "./fields";
import { PHOTO_DRAG_TYPE, PHOTOS_UPLOADED, placePhotos, toAssetRef, uploadAll } from "./photo-actions";
import { StockPhotos } from "./stock-photos";

/**
 * The Photos panel: upload photos, then click one to put it in the selected frame (or the next empty
 * one), or drag it onto any frame. In a video design, "Make a video" picks multiple photos in order
 * and creates one full-bleed animated scene per photo. The frame tiles add an empty frame.
 */
export function PhotosPanel({ editor, frameTiles }: { editor: Editor | null; frameTiles: ReactNode }) {
  const [photos, setPhotos] = useState<Photo[] | null>(null);
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [cursor, setCursor] = useState<string | null>(null);
  const [progress, setProgress] = useState<string | null>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const [slideshow, setSlideshow] = useState(false);
  const [picked, setPicked] = useState<string[]>([]);
  const [source, setSource] = useState<"mine" | "pexels">("mine");
  const input = useRef<HTMLInputElement>(null);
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

  async function load(next: string | null) {
    try {
      const page = await listPhotos(next);
      setPhotos((p) => [...(next ? (p ?? []) : []), ...page.items]);
      setCursor(page.nextCursor);
      void show(page.items);
    } catch (err) {
      setPhotos((p) => p ?? []);
      setErrors([err instanceof ApiError ? err.message : "Your photos couldn't be loaded."]);
    }
  }

  useEffect(() => {
    const reload = () => void load(null);
    reload();
    window.addEventListener(PHOTOS_UPLOADED, reload);
    return () => window.removeEventListener(PHOTOS_UPLOADED, reload);
  }, []);

  async function upload(files: File[]) {
    if (!editor || files.length === 0) return;
    setErrors([]);
    const result = await uploadAll(files, (done, total) => setProgress(done < total ? `Uploading ${done + 1} of ${total}…` : null));
    setErrors(result.errors);
    placePhotos(editor, result.photos);
  }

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
          <span className="glass-label">{progress ?? "Upload photos"}</span>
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
        {errors.length > 0 && (
          <ul role="alert" className="flex flex-col gap-1 text-[12px] text-[#c2410c]">
            {errors.map((e) => (
              <li key={e}>{e}</li>
            ))}
          </ul>
        )}
        <p className="text-[12px] text-muted">
          {slideshow
            ? "Pick photos in order. Each becomes a 3 second scene with a slow camera move and a fade."
            : "Click a photo to fill the selected frame, or the next empty one. Drag it onto any frame to put it there."}
        </p>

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
