"use client";

import { insertStickerLayer, type Editor } from "@vash/engine";
import type { ImageMime } from "@vash/schema";
import { Upload } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { GlassSurface } from "@/frontend/components/ui/glass-surface";
import { ApiError, listGraphics, resolveAssets, uploadPhoto, UPLOAD_TYPES, type Photo } from "@/frontend/lib/api";

/**
 * The person's own graphics (logos, cut-outs, stickers they uploaded), placed as free layers like the
 * bundled stickers rather than inside a photo frame. They need an account, like photo uploads: a guest
 * sees a sign-in link instead.
 */
export function YourGraphics({ editor }: { editor: Editor | null }) {
  const input = useRef<HTMLInputElement>(null);
  const [items, setItems] = useState<Photo[] | null>(null);
  const [cursor, setCursor] = useState<string | null>(null);
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [guest, setGuest] = useState(false);

  async function showUrls(list: Photo[]) {
    if (list.length === 0) return;
    try {
      const { assets } = await resolveAssets(list.map((p) => p.id));
      setUrls((prev) => ({ ...prev, ...Object.fromEntries(assets.map((a) => [a.id, a.url])) }));
    } catch {
      // Tiles stay blank; adding still works, the canvas resolves its own copy.
    }
  }

  useEffect(() => {
    let live = true;
    listGraphics().then(
      (page) => {
        if (!live) return;
        setItems(page.items);
        setCursor(page.nextCursor);
        void showUrls(page.items);
      },
      (err: unknown) => {
        if (!live) return;
        if (err instanceof ApiError && err.status === 401) setGuest(true);
        else setError(err instanceof Error ? err.message : "Your graphics couldn't be loaded.");
      },
    );
    return () => {
      live = false;
    };
  }, []);

  async function more() {
    if (!cursor) return;
    const page = await listGraphics(cursor);
    setItems((prev) => [...(prev ?? []), ...page.items]);
    setCursor(page.nextCursor);
    void showUrls(page.items);
  }

  async function upload(files: FileList) {
    setError(null);
    for (const file of [...files]) {
      setBusy((n) => n + 1);
      try {
        const asset = await uploadPhoto(file, "sticker");
        setItems((prev) => [asset, ...(prev ?? [])]);
        void showUrls([asset]);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Upload failed.");
      } finally {
        setBusy((n) => n - 1);
      }
    }
  }

  function add(g: Photo) {
    if (!editor || !g.width || !g.height) return;
    insertStickerLayer(editor.core, { id: g.id, kind: "sticker", mime: g.mime as ImageMime, width: g.width, height: g.height }, "Graphic");
  }

  if (guest) {
    return (
      <p className="rounded-xl bg-field p-3 text-[12px] text-muted">
        <Link href="/signin" className="font-medium text-text underline underline-offset-2">
          Sign in
        </Link>{" "}
        to upload your own logos, cut-outs and stickers and use them here.
      </p>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={() => input.current?.click()}
        disabled={busy > 0}
        className="glass-btn glass-secondary flex h-9 items-center justify-center gap-1.5 rounded-xl text-[13px] font-medium disabled:opacity-60"
      >
        <GlassSurface variant="secondary" />
        <Upload aria-hidden className="glass-label size-4" />
        <span className="glass-label">{busy > 0 ? "Uploading…" : "Upload graphics"}</span>
      </button>
      <input
        ref={input}
        type="file"
        accept={UPLOAD_TYPES.join(",")}
        multiple
        hidden
        onChange={(e) => {
          if (e.target.files) void upload(e.target.files);
          e.target.value = "";
        }}
      />
      <p className="text-[12px] text-muted">PNG or WebP keeps transparent edges. Each graphic goes on the page as its own layer.</p>
      {error && (
        <p role="alert" className="text-[12px] text-danger">
          {error}
        </p>
      )}
      {items === null && !error ? (
        <ul className="grid grid-cols-3 gap-2" aria-hidden>
          {Array.from({ length: 6 }, (_, i) => (
            <li key={i} className="aspect-square animate-[shimmer_1.4s_ease-in-out_infinite] rounded-xl bg-field" />
          ))}
        </ul>
      ) : items && items.length === 0 ? (
        <p className="rounded-xl bg-field p-3 text-[12px] text-muted">No graphics yet. Upload one here or on the Media page.</p>
      ) : (
        <ul className="grid grid-cols-3 gap-2" aria-label="Your graphics">
          {items?.map((g) => (
            <li key={g.id}>
              <button
                type="button"
                aria-label="Add this graphic"
                disabled={!editor}
                onClick={() => add(g)}
                className="flex aspect-square w-full items-center justify-center rounded-xl bg-[repeating-conic-gradient(#e4e4e7_0%_25%,#f4f4f5_0%_50%)] bg-[length:12px_12px] p-2 transition hover:brightness-95 active:scale-[.96] disabled:opacity-50 dark:bg-[repeating-conic-gradient(#3f3f46_0%_25%,#27272a_0%_50%)] dark:hover:brightness-110"
              >
                {urls[g.id] ? <img src={urls[g.id]} alt="" loading="lazy" className="max-h-full max-w-full object-contain" /> : null}
              </button>
            </li>
          ))}
        </ul>
      )}
      {cursor && (
        <button type="button" onClick={() => void more()} className="glass-btn glass-secondary h-8 rounded-xl text-[12px] font-medium">
          <GlassSurface variant="secondary" />
          <span className="glass-label">Show more</span>
        </button>
      )}
      <Link href="/media" className="text-[12px] text-muted underline underline-offset-2 hover:text-text">
        Manage your graphics in Media
      </Link>
    </>
  );
}
