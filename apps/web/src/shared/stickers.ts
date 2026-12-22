import type { ImageAssetRef } from "@vash/schema";
import { ANIMATED_ICONS, LIBRARY_CATEGORIES, OVERLAYS, STATIC_ICONS } from "./sticker-library";
import { libraryStickerId } from "./sticker-ids";

export type StickerKind = "static" | "animated" | "overlay";
export type OverlayAspect = "tall" | "portrait" | "square" | "wide";

export interface BundledSticker {
  id: string;
  /** Path under `/stickers`, without `.svg`. */
  slug: string;
  name: string;
  kind: StickerKind;
  category: string;
  width: number;
  height: number;
  url: string;
  /** Animated stickers are sprite sheets: `frames` pictures side by side, played at `fps`. */
  frames: number;
  fps: number;
  /** Overlays come in one file per aspect; `group` names the overlay they belong to. */
  group?: string;
  aspect?: OverlayAspect;
}

/** The hand-drawn stickers (`/stickers/<slug>.svg`). */
const RAW: readonly { n: string; slug: string; name: string; category: string; w?: number; h?: number; frames?: number; fps?: number }[] = [
  { n: "01", slug: "arrow-right", name: "Arrow right", category: "Arrows" },
  { n: "02", slug: "arrow-curved", name: "Curved arrow", category: "Arrows" },
  { n: "03", slug: "arrow-up-right", name: "Diagonal arrow", category: "Arrows" },
  { n: "04", slug: "cursor-pointer", name: "Pointer", category: "Arrows" },
  { n: "05", slug: "star-burst", name: "Starburst", category: "Badges" },
  { n: "06", slug: "seal-badge", name: "Seal badge", category: "Badges" },
  { n: "07", slug: "check-badge", name: "Verified check", category: "Badges" },
  { n: "08", slug: "crown", name: "Crown", category: "Badges" },
  { n: "09", slug: "ribbon-banner", name: "Banner", category: "Badges", w: 280, h: 120 },
  { n: "10", slug: "bolt", name: "Bolt", category: "Badges" },
  { n: "11", slug: "play-badge", name: "Play button", category: "Video" },
  { n: "12", slug: "rec-badge", name: "REC indicator", category: "Video", w: 240, h: 100 },
  { n: "13", slug: "live-tag", name: "Live tag", category: "Video", w: 220, h: 100 },
  { n: "14", slug: "megaphone", name: "Announcement", category: "Video" },
  { n: "15", slug: "bookmark", name: "Bookmark", category: "Video" },
  { n: "16", slug: "heart-outline", name: "Heart", category: "Video" },
  { n: "17", slug: "sparkle-four", name: "Sparkle", category: "Accents" },
  { n: "18", slug: "sparkles-duo", name: "Sparkles duo", category: "Accents" },
  { n: "19", slug: "quote-marks", name: "Quote marks", category: "Accents" },
  { n: "20", slug: "bracket-frame", name: "Viewfinder", category: "Accents" },
  { n: "21", slug: "underline-wave", name: "Wave underline", category: "Accents", w: 280, h: 80 },
  { n: "22", slug: "highlight-circle", name: "Hand-drawn circle", category: "Accents" },
  { n: "23", slug: "sunburst", name: "Sunburst", category: "Accents" },
  { n: "24", slug: "dot-grid", name: "Dot grid", category: "Accents" },
  { n: "25", slug: "cute-cloud", name: "Smiling cloud", category: "Cute" },
  { n: "26", slug: "cute-bear", name: "Blush bear", category: "Cute" },
  { n: "27", slug: "cute-cat", name: "Cozy cat", category: "Cute" },
  { n: "28", slug: "cute-bunny", name: "Sweet bunny", category: "Cute" },
  { n: "29", slug: "cute-sprout", name: "Happy sprout", category: "Cute" },
  { n: "30", slug: "cute-strawberry", name: "Berry cutie", category: "Cute" },
  { n: "31", slug: "cute-toast", name: "Sunny toast", category: "Cute" },
  { n: "32", slug: "cute-matcha", name: "Iced matcha", category: "Cute" },
  { n: "33", slug: "cute-ghost", name: "Friendly ghost", category: "Cute" },
  { n: "34", slug: "cute-star", name: "Chubby star", category: "Cute" },
  { n: "35", slug: "cute-duck", name: "Duckling", category: "Cute" },
  { n: "36", slug: "cute-frog", name: "Peeking frog", category: "Cute" },
  { n: "37", slug: "aesth-bow", name: "Ribbon bow", category: "Aesthetic" },
  { n: "38", slug: "aesth-tulip", name: "Line tulip", category: "Aesthetic" },
  { n: "39", slug: "aesth-crescent", name: "Crescent moon", category: "Aesthetic" },
  { n: "40", slug: "aesth-filmstrip", name: "35mm frame", category: "Aesthetic", w: 240, h: 160 },
  { n: "41", slug: "aesth-stamp", name: "Postage stamp", category: "Aesthetic" },
  { n: "42", slug: "aesth-vinyl", name: "Vinyl record", category: "Aesthetic" },
  { n: "43", slug: "aesth-polaroid", name: "Instant photo", category: "Aesthetic", w: 200, h: 220 },
  { n: "44", slug: "aesth-butterflies", name: "Butterflies", category: "Aesthetic" },
  { n: "45", slug: "aesth-cherries", name: "Twin cherries", category: "Aesthetic" },
  { n: "46", slug: "aesth-checker", name: "Checker badge", category: "Aesthetic" },
  { n: "47", slug: "aesth-compass", name: "Celestial star", category: "Aesthetic" },
  { n: "48", slug: "aesth-washi", name: "Washi tape", category: "Aesthetic", w: 260, h: 90 },
  { n: "49", slug: "speech-bubble", name: "Speech bubble", category: "Social" },
  { n: "50", slug: "thought-bubble", name: "Thought bubble", category: "Social" },
  { n: "51", slug: "subscribe-tag", name: "Subscribe tag", category: "Social", w: 260, h: 100 },
  { n: "52", slug: "bell", name: "Notification bell", category: "Social" },
  { n: "53", slug: "heart-filled", name: "Red heart", category: "Social" },
  { n: "54", slug: "location-pin", name: "Location pin", category: "Social" },
  { n: "55", slug: "link-below", name: "Link below", category: "Social", w: 260, h: 100 },
  { n: "56", slug: "price-tag", name: "Price tag", category: "Badges" },
  { n: "57", slug: "sale-tag", name: "Sale tag", category: "Badges", w: 240, h: 110 },
  { n: "58", slug: "new-tag", name: "New tag", category: "Badges", w: 200, h: 100 },
  { n: "59", slug: "yes-check", name: "Yes", category: "Badges" },
  { n: "60", slug: "no-cross", name: "No", category: "Badges" },
  { n: "61", slug: "alarm-clock", name: "Alarm clock", category: "Video" },
  { n: "62", slug: "camera", name: "Camera", category: "Video" },
  { n: "63", slug: "music-notes", name: "Music notes", category: "Accents" },
  { n: "64", slug: "emphasis-lines", name: "Emphasis lines", category: "Accents" },
  { n: "65", slug: "lightbulb", name: "Idea bulb", category: "Accents" },
  { n: "66", slug: "flame", name: "Flame", category: "Accents" },
  { n: "67", slug: "sun", name: "Sun", category: "Aesthetic" },
  { n: "68", slug: "push-pin", name: "Push pin", category: "Aesthetic" },
  { n: "69", slug: "coffee-cup", name: "Coffee cup", category: "Cute" },
  { n: "70", slug: "rainbow", name: "Rainbow", category: "Cute" },
  { n: "71", slug: "gift-box", name: "Gift box", category: "Badges" },
  { n: "72", slug: "cupcake", name: "Cupcake", category: "Cute" },
  { n: "73", slug: "trophy", name: "Trophy", category: "Badges" },
  { n: "74", slug: "rocket", name: "Rocket", category: "Accents" },
  { n: "75", slug: "potted-plant", name: "Potted plant", category: "Aesthetic" },
  { n: "76", slug: "envelope", name: "Envelope", category: "Social" },
  { n: "77", slug: "calendar", name: "Calendar", category: "Social" },
  { n: "78", slug: "shopping-bag", name: "Shopping bag", category: "Social" },
  { n: "79", slug: "hashtag", name: "Hashtag", category: "Social" },
  { n: "80", slug: "question-bubble", name: "Question", category: "Accents" },
  { n: "81", slug: "magic-wand", name: "Magic wand", category: "Accents" },
  { n: "82", slug: "planet", name: "Planet", category: "Aesthetic" },
  { n: "83", slug: "diamond", name: "Diamond", category: "Badges" },
  { n: "84", slug: "paper-plane", name: "Paper plane", category: "Aesthetic" },
  { n: "85", slug: "anim-heart-beat", name: "Beating heart", category: "Doodles", frames: 12, fps: 12 },
  { n: "86", slug: "anim-sparkles", name: "Twinkling sparkles", category: "Doodles", frames: 12, fps: 12 },
  { n: "87", slug: "anim-bell", name: "Ringing bell", category: "Doodles", frames: 12, fps: 12 },
  { n: "88", slug: "anim-arrow-down", name: "Bouncing arrow", category: "Doodles", frames: 12, fps: 12 },
  { n: "89", slug: "anim-star-spin", name: "Spinning star", category: "Doodles", frames: 12, fps: 12 },
  { n: "90", slug: "anim-typing", name: "Typing dots", category: "Doodles", frames: 12, fps: 12 },
  { n: "91", slug: "anim-flame", name: "Flickering flame", category: "Doodles", frames: 12, fps: 12 },
  { n: "92", slug: "anim-rec", name: "Blinking REC", category: "Doodles", w: 240, h: 100, frames: 12, fps: 12 },
  { n: "93", slug: "anim-loading", name: "Loading ring", category: "Doodles", frames: 12, fps: 12 },
  { n: "94", slug: "anim-wow", name: "WOW burst", category: "Doodles", frames: 12, fps: 12 },
  { n: "95", slug: "anim-confetti", name: "Confetti pop", category: "Doodles", frames: 12, fps: 12 },
  { n: "96", slug: "anim-click", name: "Click", category: "Doodles", frames: 12, fps: 12 },
  { n: "97", slug: "anim-swipe-up", name: "Swipe up", category: "Doodles", frames: 12, fps: 12 },
  { n: "98", slug: "anim-sun", name: "Sunny spin", category: "Doodles", frames: 12, fps: 12 },
  { n: "99", slug: "anim-music", name: "Floating notes", category: "Doodles", frames: 12, fps: 12 },
  { n: "100", slug: "pastel-daisy", name: "Pastel daisy", category: "Nature" },
  { n: "101", slug: "pastel-sunflower", name: "Pastel sunflower", category: "Nature" },
  { n: "102", slug: "pastel-sakura", name: "Cherry blossom", category: "Aesthetic" },
  { n: "103", slug: "pastel-lavender", name: "Blush lavender", category: "Aesthetic" },
  { n: "104", slug: "pastel-monstera", name: "Monstera leaf", category: "Nature" },
  { n: "105", slug: "pastel-cactus", name: "Potted cactus", category: "Cute" },
  { n: "106", slug: "pastel-mushroom", name: "Woodland mushroom", category: "Cute" },
  { n: "107", slug: "occ-rings", name: "Wedding rings", category: "Love" },
  { n: "108", slug: "occ-wax-letter", name: "Wax seal invite", category: "Love" },
  { n: "109", slug: "occ-champagne", name: "Champagne toast", category: "Party" },
  { n: "110", slug: "occ-dove", name: "Peace dove", category: "Love" },
  { n: "111", slug: "occ-floral-heart", name: "Floral heart", category: "Love" },
  { n: "112", slug: "occ-tier-cake", name: "Celebration cake", category: "Party" },
  { n: "113", slug: "occ-balloons", name: "Pastel balloons", category: "Party" },
  { n: "114", slug: "occ-popper", name: "Confetti popper", category: "Party" },
  { n: "115", slug: "occ-party-hat", name: "Party cone hat", category: "Party" },
  { n: "116", slug: "occ-wrapped-gift", name: "Blush gift box", category: "Party" },
  { n: "117", slug: "occ-bunting", name: "Festive bunting", category: "Party" },
  { n: "118", slug: "occ-grad-cap", name: "Graduation cap", category: "Badges" },
  { n: "119", slug: "occ-diploma", name: "Honor diploma", category: "Badges" },
  { n: "120", slug: "occ-rosette", name: "Award rosette", category: "Badges" },
  { n: "121", slug: "occ-diya", name: "Festival diya lamp", category: "Party" },
  { n: "122", slug: "occ-lantern", name: "Warm lantern", category: "Party" },
  { n: "123", slug: "occ-mandala", name: "Lotus mandala", category: "Aesthetic" },
  { n: "124", slug: "occ-rattle", name: "Baby rattle", category: "Cute" },
  { n: "125", slug: "occ-onesie", name: "Baby onesie", category: "Cute" },
  { n: "126", slug: "pastel-croissant", name: "Morning croissant", category: "Food" },
  { n: "127", slug: "pastel-boba", name: "Boba milk tea", category: "Food" },
  { n: "128", slug: "pastel-teapot", name: "Matcha teapot", category: "Food" },
  { n: "129", slug: "pastel-suitcase", name: "Holiday suitcase", category: "Travel" },
  { n: "130", slug: "pastel-palette", name: "Artist palette", category: "Aesthetic" },
  { n: "131", slug: "pastel-headphones", name: "Studio headphones", category: "Aesthetic" },
];

const handDrawn: BundledSticker[] = RAW.map((s) => ({
  id: `a571c4e0-0000-4000-8000-${s.n.padStart(12, "0")}`,
  slug: s.slug,
  name: s.name,
  kind: (s.frames ?? 1) > 1 ? "animated" : "static",
  category: s.category,
  width: s.w ?? 200,
  height: s.h ?? 200,
  url: `/stickers/${s.slug}.svg`,
  frames: s.frames ?? 1,
  fps: s.fps ?? 12,
}));

const nameOf = (slug: string) => {
  const s = slug.replace(/-/g, " ");
  return s.charAt(0).toUpperCase() + s.slice(1);
};

function icons(list: string, kind: "static" | "animated"): BundledSticker[] {
  return list.split(",").map((entry) => {
    const [slug = "", cat = ""] = entry.split(":");
    const path = `${kind === "static" ? "s" : "a"}/${slug}`;
    return {
      id: libraryStickerId(path),
      slug: path,
      name: nameOf(slug),
      kind,
      category: LIBRARY_CATEGORIES[Number(cat)] ?? "Objects",
      width: 200,
      height: 200,
      url: `/stickers/${path}.svg`,
      frames: kind === "static" ? 1 : 12,
      fps: 12,
    };
  });
}

/** Full-size file per aspect; animated overlays are drawn at half size per frame. */
const ASPECT_SIZES: Record<OverlayAspect, [number, number]> = { tall: [1080, 1920], portrait: [1080, 1512], square: [1080, 1080], wide: [1920, 1080] };
const ASPECTS = Object.keys(ASPECT_SIZES) as OverlayAspect[];

function overlays(): BundledSticker[] {
  return OVERLAYS.split(";").flatMap((entry) => {
    const [slug = "", name = "", cat = "", animated = ""] = entry.split("|");
    const frames = animated === "1" ? 12 : 1;
    return ASPECTS.map((aspect) => {
      const path = `o/${slug}-${aspect}`;
      const [w, h] = ASPECT_SIZES[aspect];
      const k = frames > 1 ? 0.5 : 1;
      return {
        id: libraryStickerId(path),
        slug: path,
        name,
        kind: "overlay" as const,
        category: LIBRARY_CATEGORIES[Number(cat)] ?? "Frames",
        width: w * k,
        height: h * k,
        url: `/stickers/${path}.svg`,
        frames,
        fps: 12,
        group: `o/${slug}`,
        aspect,
      };
    });
  });
}

/**
 * Self-hosted SVG stickers under `/public/stickers`. Each has a deterministic v4-formatted UUID so
 * documents reference only an ID (never a URL) and `/api/assets/resolve` accepts it. The hand-drawn
 * ones are listed above; the library (icon stickers from Lucide, ISC licence, and overlays) is made by
 * `scripts/build-stickers.ts`.
 */
export const BUNDLED_STICKERS: readonly BundledSticker[] = [...handDrawn, ...icons(STATIC_ICONS, "static"), ...icons(ANIMATED_ICONS, "animated"), ...overlays()];

const BY_ID = new Map(BUNDLED_STICKERS.map((s) => [s.id, s]));

export const bundledStickerById = (id: string): BundledSticker | undefined => BY_ID.get(id.toLowerCase());

/** The aspect whose file fits a `width` x `height` page best. */
export function overlayAspectFor(width: number, height: number): OverlayAspect {
  const r = Math.log(width / height);
  let best: OverlayAspect = "tall";
  for (const a of ASPECTS) {
    const [w, h] = ASPECT_SIZES[a];
    if (Math.abs(Math.log(w / h) - r) < Math.abs(Math.log(ASPECT_SIZES[best][0] / ASPECT_SIZES[best][1]) - r)) best = a;
  }
  return best;
}

export const toStickerRef = (s: BundledSticker): ImageAssetRef => ({
  id: s.id,
  kind: "sticker",
  mime: "image/svg+xml",
  width: s.width,
  height: s.height,
});
