"use client";

import { insertStickerLayer, type Editor } from "@vash/engine";
import { History, Search, Star } from "lucide-react";
import { useMemo, useState, useSyncExternalStore } from "react";
import { GlassSurface } from "@/frontend/components/ui/glass-surface";
import { clearRecentStickers, rememberSticker, toggleFavouriteSticker, useFavouriteStickers, useRecentStickers } from "@/frontend/lib/sticker-lists";
import { BUNDLED_STICKERS, overlayAspectFor, toStickerRef, type BundledSticker, type StickerKind } from "@/shared/stickers";
import { cn } from "@/frontend/lib/utils";
import { Segmented } from "./fields";
import { YourGraphics } from "./your-graphics";

/** The bundled kinds, then the person's own uploaded graphics. */
type Tab = StickerKind | "yours";
const TABS: readonly { value: Tab; label: string }[] = [
  { value: "static", label: "Still" },
  { value: "animated", label: "Animated" },
  { value: "overlay", label: "Overlays" },
  { value: "yours", label: "Yours" },
];

/** Categories in this order first; any others follow by size. */
const ORDER = ["Doodles", "Social", "Love", "Party", "Faces", "Cute", "Aesthetic", "Badges", "Food", "Nature", "Animals", "Travel", "Business", "Games", "Home", "Tech", "Arrows", "Video", "Accents", "Zodiac", "Objects", "Frames", "Camera", "Light", "Sparkle", "Paper", "Titles", "Retro"];
const PAGE = 60;

const BY_ID = new Map(BUNDLED_STICKERS.map((s) => [s.id, s]));
const FAVOURITES = "Favourites";
const ILLUSTRATED = "Illustrated";
const isHandIllustrated = (s: BundledSticker) => s.id.startsWith("a571c4e0-0000-4000-8000-");
const isPastelFeatured = (s: BundledSticker) => s.slug.startsWith("pastel-") || s.slug.startsWith("occ-");

/** What a star or a recent entry is about: an overlay in any page shape, or one sticker. */
const keyOf = (s: BundledSticker) => s.group ?? s.id;

const subscribe = (editor: Editor | null) => (onChange: () => void) => editor?.core.subscribe(onChange) ?? (() => {});

/**
 * Self-hosted stickers, animated stickers and overlays ready to drop onto any still design or video
 * scene. Overlays cover the whole page, in the file drawn for the page's shape.
 */
export function StickersPanel({ editor }: { editor: Editor | null }) {
  const [tab, setTab] = useState<Tab>("static");
  const kind: StickerKind = tab === "yours" ? "static" : tab;
  const [chosenCategory, setCategory] = useState("All");
  const [query, setQuery] = useState("");
  const [shown, setShown] = useState(PAGE);
  const artboard = useSyncExternalStore(
    useMemo(() => subscribe(editor), [editor]),
    () => (editor ? `${editor.core.doc.artboard.width}x${editor.core.doc.artboard.height}` : "1080x1920"),
    () => "1080x1920",
  );
  const aspect = useMemo(() => {
    const [w = 1080, h = 1920] = artboard.split("x").map(Number);
    return overlayAspectFor(w, h);
  }, [artboard]);

  // One entry per overlay: the file for this page's shape, showcasing pastel/illustrated stickers near the top.
  const ofKind = useMemo(() => {
    const base = BUNDLED_STICKERS.filter((s) => s.kind === kind && (kind !== "overlay" || s.aspect === aspect));
    if (kind !== "static") return base;
    return [...base].sort((a, b) => Number(isPastelFeatured(b)) - Number(isPastelFeatured(a)));
  }, [kind, aspect]);
  // Saved ids of this kind as stickers on show; an overlay saved on another page shape shows as the file for this shape.
  const recentIds = useRecentStickers();
  const favouriteIds = useFavouriteStickers();
  const onShow = useMemo(() => {
    const byKey = new Map(ofKind.map((s) => [keyOf(s), s]));
    return (ids: readonly string[]) => {
      const out = new Set<BundledSticker>();
      for (const id of ids) {
        const saved = BY_ID.get(id);
        const here = saved && saved.kind === kind ? byKey.get(keyOf(saved)) : undefined;
        if (here) out.add(here);
      }
      return [...out];
    };
  }, [ofKind, kind]);
  const recent = useMemo(() => onShow(recentIds), [onShow, recentIds]);
  const favourites = useMemo(() => onShow(favouriteIds), [onShow, favouriteIds]);
  const starredKeys = useMemo(() => new Set(favouriteIds.flatMap((id) => (BY_ID.get(id) ? [keyOf(BY_ID.get(id)!)] : []))), [favouriteIds]);
  const toggleStar = (s: BundledSticker) => toggleFavouriteSticker(favouriteIds.find((id) => BY_ID.get(id) && keyOf(BY_ID.get(id)!) === keyOf(s)) ?? s.id);

  // Un-starring the last favourite while viewing Favourites falls back to All.
  const category = chosenCategory === FAVOURITES && favourites.length === 0 ? "All" : chosenCategory;
  const categories = useMemo(() => {
    const counts = new Map<string, number>();
    for (const s of ofKind) counts.set(s.category, (counts.get(s.category) ?? 0) + 1);
    const rank = (c: string) => (ORDER.includes(c) ? ORDER.indexOf(c) : ORDER.length);
    return [
      "All",
      ...(kind === "static" ? [ILLUSTRATED] : []),
      ...(favourites.length ? [FAVOURITES] : []),
      ...[...counts.keys()].sort((a, b) => rank(a) - rank(b) || counts.get(b)! - counts.get(a)!),
    ];
  }, [ofKind, favourites.length, kind]);
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const pool = category === FAVOURITES ? favourites : category === ILLUSTRATED ? ofKind.filter(isHandIllustrated) : ofKind;
    return pool.filter((s) => (category === "All" || category === FAVOURITES || category === ILLUSTRATED || s.category === category) && (!q || s.name.toLowerCase().includes(q) || s.category.toLowerCase().includes(q)));
  }, [ofKind, favourites, category, query]);

  const reset = () => setShown(PAGE);
  const add = (s: BundledSticker) => {
    if (!editor) return;
    insertStickerLayer(editor.core, toStickerRef(s), s.name, { cover: s.kind === "overlay" });
    rememberSticker(s.id);
  };

  return (
    <>
      <h2 className="text-[15px] font-semibold">Stickers</h2>
      <Segmented
        name="Sticker type"
        value={tab}
        options={TABS}
        onChange={(k) => {
          setTab(k);
          setCategory("All");
          reset();
        }}
      />
      {tab === "yours" && <YourGraphics editor={editor} />}
      {tab !== "yours" && (
        <>
          <label className="flex h-8 items-center gap-2 rounded-lg bg-field px-2.5 text-[13px] text-muted focus-within:outline-2 focus-within:outline-offset-1 focus-within:outline-text">
            <Search aria-hidden className="size-3.5 flex-none" />
            <input
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                reset();
              }}
              placeholder={kind === "overlay" ? "Search overlays" : "Search stickers"}
              aria-label={kind === "overlay" ? "Search overlays" : "Search stickers"}
              className="min-w-0 flex-1 bg-transparent text-text outline-none placeholder:text-muted"
            />
          </label>
          <div role="group" aria-label="Sticker category" className="flex flex-wrap gap-1">
            {categories.map((c) => (
              <button
                key={c}
                type="button"
                aria-pressed={category === c}
                onClick={() => {
                  setCategory(c);
                  reset();
                }}
                className={cn(
                  "h-7 rounded-lg px-2 text-[11px] font-medium transition",
                  category === c ? "bg-text text-bg" : "bg-field text-muted hover:bg-line hover:text-text",
                )}
              >
                {c}
              </button>
            ))}
          </div>
          {recent.length > 0 && !query.trim() && category === "All" && (
            <section aria-labelledby="recent-stickers" className="flex flex-col gap-2">
              <div className="flex items-center gap-1.5 text-[12px] text-muted">
                <History aria-hidden className="size-3.5" />
                <h3 id="recent-stickers" className="flex-1 font-medium">
                  Recent
                </h3>
                <button type="button" onClick={clearRecentStickers} className="rounded-md px-1.5 py-0.5 hover:bg-field hover:text-text">
                  Clear
                </button>
              </div>
              <ul className="grid grid-cols-4 gap-1.5" aria-label="Recent stickers">
                {recent.map((s) => (
                  <li key={s.id}>
                    <StickerTile sticker={s} disabled={!editor} onAdd={add} small />
                  </li>
                ))}
              </ul>
            </section>
          )}
          {kind === "overlay" && <p className="text-[12px] text-muted">Overlays cover the whole page. Each one is drawn for this page&apos;s shape.</p>}
          {filtered.length === 0 ? (
            <p className="rounded-xl bg-field p-3 text-[12px] text-muted">No stickers match that search.</p>
          ) : (
            <>
              <ul className="grid grid-cols-3 gap-2" aria-label={kind === "overlay" ? "Overlays" : "Stickers"}>
                {filtered.slice(0, shown).map((s) => (
                  <li key={s.id}>
                    <StickerTile sticker={s} disabled={!editor} onAdd={add} starred={starredKeys.has(keyOf(s))} onStar={toggleStar} />
                  </li>
                ))}
              </ul>
              {filtered.length > shown && (
                <button type="button" onClick={() => setShown((n) => n + PAGE)} className="glass-btn glass-secondary h-8 rounded-xl text-[12px] font-medium">
                  <GlassSurface variant="secondary" />
                  <span className="glass-label">Show more ({filtered.length - shown} left)</span>
                </button>
              )}
            </>
          )}
        </>
      )}
    </>
  );
}

/** One sticker button (an animated sprite or a still image), with a star to keep it in Favourites. */
function StickerTile({
  sticker: s,
  disabled,
  onAdd,
  small = false,
  starred = false,
  onStar,
}: {
  sticker: BundledSticker;
  disabled: boolean;
  onAdd: (s: BundledSticker) => void;
  small?: boolean;
  starred?: boolean;
  onStar?: (s: BundledSticker) => void;
}) {
  return (
    <div className="group relative">
      <button
        type="button"
        title={s.name}
        aria-label={`Add ${s.name}`}
        disabled={disabled}
        onClick={() => onAdd(s)}
        className={cn(
          "flex aspect-square w-full items-center justify-center transition active:scale-[.96] disabled:opacity-50",
          small ? "rounded-lg p-1.5" : "rounded-xl p-2.5",
          s.kind === "overlay" ? "bg-gradient-to-b from-[#9aa3ad] to-[#5b6470] p-1.5 hover:brightness-110" : "bg-field hover:bg-line dark:bg-white/90 dark:hover:bg-white",
        )}
      >
        {s.frames > 1 ? (
          <span
            aria-hidden
            className={cn("sticker-sprite block", s.width >= s.height ? "w-full" : "h-full")}
            style={{ aspectRatio: `${s.width} / ${s.height}`, backgroundImage: `url(${s.url})`, ["--frames" as string]: s.frames, ["--loop" as string]: `${s.frames / s.fps}s` }}
          />
        ) : (
          <img src={s.url} alt="" loading="lazy" className="max-h-full max-w-full object-contain" />
        )}
      </button>
      {onStar && (
        <button
          type="button"
          aria-label={starred ? `Remove ${s.name} from favourites` : `Add ${s.name} to favourites`}
          aria-pressed={starred}
          title={starred ? "Remove from favourites" : "Add to favourites"}
          onClick={() => onStar(s)}
          className={cn(
            "absolute top-1 right-1 flex size-6 items-center justify-center rounded-md bg-bg/85 text-text shadow-[0_0_0_.5px_var(--line)] transition-opacity",
            "focus-visible:opacity-100 group-hover:opacity-100 pointer-coarse:opacity-100",
            starred ? "opacity-100" : "opacity-0",
          )}
        >
          <Star aria-hidden className="size-3.5" fill={starred ? "currentColor" : "none"} />
        </button>
      )}
    </div>
  );
}
