"use client";

import type { Doc } from "@vash/schema";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { listPages } from "@/frontend/lib/api";
import { designPhotoLookup } from "@/frontend/lib/collab";
import { editorJpegRenderer, type PageJpegRenderer } from "@/frontend/lib/export-pages";
import { presentScale, slideForKey } from "@/frontend/lib/present";
import { IconButton } from "./icon-button";

/** The id the API gives a design's first page (its own document). */
const MAIN_PAGE = "main";

type Slide = { url: string } | { error: string };

/**
 * The design's pages as a slideshow, one page at a time on black, full screen where the browser allows it.
 * Arrow keys, Space, Page Up and Page Down, Home and End move between slides; clicking the left third goes back
 * and anywhere else goes forward. Escape closes it. Each slide is drawn by the export path, so it looks exactly
 * like the downloaded file; the next and previous slides are drawn ahead so moving is instant.
 */
export function PresentView({ doc, designId, pageId, onClose }: { doc: Doc; designId?: string; pageId: string; onClose: () => void }) {
  const root = useRef<HTMLDivElement>(null);
  const [docs, setDocs] = useState<Doc[] | null>(null);
  const [index, setIndex] = useState(0);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [slides, setSlides] = useState<Record<number, Slide>>({});
  const [chrome, setChrome] = useState(true);
  const renderer = useRef<PageJpegRenderer | null>(null);
  const started = useRef(new Set<number>());
  const urls = useRef<string[]>([]);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  // The pages, with the open page's live document in place of its saved copy. A design kept in this browser has one.
  // The slides are a snapshot taken when presenting starts, so this runs once.
  useEffect(() => {
    let current = true;
    const only = () => {
      if (current) setDocs([doc]);
    };
    if (!designId) {
      only();
    } else {
      listPages(designId).then((pages) => {
        if (!current) return;
        const list = pages.map((p) => (p.id === pageId ? doc : p.doc));
        setDocs(list.length ? list : [doc]);
        setIndex(Math.max(0, pages.findIndex((p) => p.id === (pageId || MAIN_PAGE))));
      }, only);
    }
    return () => {
      current = false;
    };
  }, []);

  // Draw the current slide first, then its neighbours.
  useEffect(() => {
    if (!docs) return;
    renderer.current ??= editorJpegRenderer(designId ? designPhotoLookup(designId) : undefined);
    const draw = renderer.current;
    let cancelled = false;
    void (async () => {
      for (const i of [index, index + 1, index - 1]) {
        const page = docs[i];
        if (!page || started.current.has(i) || cancelled) continue;
        started.current.add(i);
        const scale = presentScale(page.artboard, { width: window.screen.width, height: window.screen.height }, window.devicePixelRatio || 1);
        try {
          const blob = await draw(page, { scale, bleed: 0, cropMarks: false, quality: 0.92 });
          const url = URL.createObjectURL(blob);
          urls.current.push(url);
          setSlides((s) => ({ ...s, [i]: { url } }));
        } catch (e) {
          setSlides((s) => ({ ...s, [i]: { error: e instanceof Error ? e.message : "This slide could not be shown." } }));
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [docs, index, designId]);

  useEffect(() => () => urls.current.forEach((u) => URL.revokeObjectURL(u)), []);

  // Full screen for the slideshow itself. Leaving full screen (the browser's own Escape) ends the show.
  useEffect(() => {
    const el = root.current;
    let entered = false;
    if (el && document.fullscreenEnabled && !document.fullscreenElement) {
      el.requestFullscreen().then(
        () => {
          entered = true;
        },
        () => {},
      );
    }
    const onChange = () => {
      if (entered && !document.fullscreenElement) closeRef.current();
    };
    document.addEventListener("fullscreenchange", onChange);
    return () => {
      document.removeEventListener("fullscreenchange", onChange);
      if (entered && document.fullscreenElement === el) void document.exitFullscreen().catch(() => {});
    };
  }, []);

  const count = docs?.length ?? 0;

  // Keys in the capture phase, so the editor underneath never moves or deletes a layer.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        closeRef.current();
        return;
      }
      if (e.target instanceof HTMLButtonElement && (e.key === " " || e.key === "Enter")) return;
      const next = slideForKey(e.key, index, count);
      if (next === null) return;
      e.preventDefault();
      e.stopPropagation();
      setIndex(next);
    };
    document.addEventListener("keydown", onKey, true);
    return () => document.removeEventListener("keydown", onKey, true);
  }, [index, count]);

  // The controls show while the pointer moves and fade after it rests.
  useEffect(() => {
    if (!chrome) return;
    const t = setTimeout(() => setChrome(false), 2500);
    return () => clearTimeout(t);
  }, [chrome, index]);

  useEffect(() => {
    root.current?.focus();
    const timer = window.setInterval(() => setElapsedSec((s) => s + 1), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const slide = slides[index];

  return (
    <div
      ref={root}
      role="dialog"
      aria-modal="true"
      aria-label="Presenting"
      tabIndex={-1}
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black outline-none"
      onPointerMove={() => setChrome(true)}
      onClick={(e) => {
        if (!count) return;
        const r = e.currentTarget.getBoundingClientRect();
        setIndex((i) => (e.clientX - r.left < r.width / 3 ? Math.max(0, i - 1) : Math.min(count - 1, i + 1)));
      }}
    >
      {slide && "url" in slide && (
        // A blob URL drawn moments ago: next/image would add nothing here.
        <img src={slide.url} alt={`Slide ${index + 1} of ${count}`} className="max-h-full max-w-full object-contain select-none" draggable={false} />
      )}
      {slide && "error" in slide && <p className="max-w-md px-6 text-center text-sm text-white/80">{slide.error}</p>}
      {!slide && <p className="text-sm text-white/60">{docs ? "Preparing slide…" : "Loading pages…"}</p>}

      <div
        className={`glass-panel absolute bottom-6 left-1/2 flex -translate-x-1/2 items-center gap-1 rounded-xl p-1 transition-opacity duration-300 ${chrome ? "opacity-100" : "pointer-events-none opacity-0"}`}
        onClick={(e) => e.stopPropagation()}
      >
        <IconButton label="Previous slide" onClick={() => setIndex((i) => Math.max(0, i - 1))} disabled={index === 0}>
          <ChevronLeft aria-hidden />
        </IconButton>
        <span className="min-w-14 text-center text-sm tabular-nums" aria-live="polite">
          {count ? `${index + 1} / ${count}` : ""}
        </span>
        <button
          type="button"
          title="Click to reset presenter timer"
          onClick={() => setElapsedSec(0)}
          className="rounded-md px-2 py-0.5 text-xs text-muted tabular-nums hover:bg-field hover:text-text"
        >
          {String(Math.floor(elapsedSec / 60)).padStart(2, "0")}:{String(elapsedSec % 60).padStart(2, "0")}
        </button>
        <IconButton label="Next slide" onClick={() => setIndex((i) => Math.min(count - 1, i + 1))} disabled={index >= count - 1}>
          <ChevronRight aria-hidden />
        </IconButton>
        <span aria-hidden className="mx-1 h-5 w-px bg-line" />
        <IconButton label="Stop presenting (Esc)" onClick={() => closeRef.current()}>
          <X aria-hidden />
        </IconButton>
      </div>
    </div>
  );
}
