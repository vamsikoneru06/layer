/**
 * The seed templates, authored in code until Author Mode exists (spec §8.3). Photo frames start
 * with bundled sample photos (templates/samples.ts) that users replace with their own.
 * Original designs; style cues only from current editorial / social trends — no copied artwork.
 * `pnpm --filter @vash/web templates:build` writes them to templates/seed/*.json.
 */
import {
  defaultCaptionStyle,
  defaultLayerFx,
  FORMATS,
  VIDEO_FORMATS,
  type AssetRef,
  type CameraKind,
  type CaptionCue,
  type CaptionStyle,
  type Doc,
  type Fill,
  type FrameNode,
  type LayerAnimation,
  type LayerFx,
  type LayerKeyframe,
  type LayerSettings,
  type LayerTiming,
  type Lock,
  type Node,
  type Scene,
  type SfxCue,
  type StickerNode,
  type Transition,
  type VideoFormatKey,
} from "@vash/schema";
import { BUNDLED_STICKERS, toStickerRef } from "../src/shared/stickers";
import { sampleAssetRef } from "./samples";

import {
  ASTERISK_PATH,
  PEN_ARROW_PATH,
  PEN_CIRCLE_PATH,
  SCRIBBLE_PATH,
  SPARKLE_PATH,
  TICKET_PATH,
  TORN_STRIP_PATH,
  WASHI_PATH,
} from "../src/frontend/lib/collage-catalog";
import { collageLibrary } from "./collage-library";
import { editorialLibrary } from "./editorial-library";
import { studioLibrary } from "./studio-library";
import { ARCH, base, ellipse, linear, path, photo, piece, polygon, rect, solid, template, text, textureLayer, treated, type Box } from "./builders";


/**
 * A rotated polaroid: white card, photo inset near the top, handwritten caption below.
 * Each layer rotates about its own centre, so the inner centres are rotated about the card's.
 */
function polaroid(prefix: string, cx: number, cy: number, rotation: number, caption: string): Node[] {
  const w = 520;
  const h = 600;
  const inset = 30;
  const photoSize = w - inset * 2;
  const rad = (rotation * Math.PI) / 180;
  const place = (dy: number) => ({ x: cx - dy * Math.sin(rad), y: cy + dy * Math.cos(rad) });
  const photoCentre = place(-h / 2 + inset + photoSize / 2);
  const captionCentre = place(h / 2 - 55);
  return [
    rect(`${prefix}-card`, "Polaroid card", { x: cx - w / 2, y: cy - h / 2, w, h, rotation }, solid("#FFFFFF")),
    photo(`${prefix}-photo`, "Photo", { x: photoCentre.x - photoSize / 2, y: photoCentre.y - photoSize / 2, w: photoSize, h: photoSize, rotation }),
    text(`${prefix}-caption`, "Caption", caption, { x: captionCentre.x - 220, y: captionCentre.y - 30, w: 440, h: 60, rotation }, {
      family: "Caveat",
      weight: 700,
      size: 48,
      color: "#2B2B2B",
      align: "center",
      maxChars: 24,
    }),
  ];
}

const STICKER_BY_SLUG = new Map(BUNDLED_STICKERS.map((s) => [s.slug, s]));

function sticker(id: string, name: string, slug: string, b: Box, lock: Lock = "free"): StickerNode {
  const found = STICKER_BY_SLUG.get(slug);
  if (!found) throw new Error(`unknown bundled sticker "${slug}"`);
  return { ...base(id, name, b, lock), type: "sticker", assetId: found.id };
}

interface SceneDef {
  id: string;
  name: string;
  durationMs: number;
  background: Fill;
  enter?: Transition;
  exit?: Transition;
  nodes: Node[];
  photos?: Record<string, string>;
  fx?: LayerFx;
}

interface VideoDefinition {
  id: string;
  title: string;
  format: VideoFormatKey;
  category: string;
  tags: string[];
  scenes: SceneDef[];
  layers?: Record<string, { animation?: LayerAnimation | null; camera?: { kind: CameraKind; amount: number } | null; timing?: LayerTiming | null; keyframes?: LayerKeyframe[] }>;
  fx?: Record<string, LayerFx>;
  sfx?: SfxCue[];
  captions?: CaptionCue[];
  captionStyle?: CaptionStyle;
}

function fx(kind: LayerFx["kind"], intensity: number, secondary = 0.45, color = "#FFFFFF"): LayerFx {
  return { ...defaultLayerFx(), kind, intensity, secondary, color };
}

function videoTemplate(d: VideoDefinition): Doc {
  const size = VIDEO_FORMATS[d.format];
  const assets: Record<string, AssetRef> = {};
  const allNodes: Record<string, Node> = {};
  const timelineFx: Record<string, LayerFx> = { ...(d.fx ?? {}) };

  const scenes: Scene[] = d.scenes.map((s, idx) => {
    const photos = s.photos ?? {};
    const mapped = s.nodes.map((n) => {
      if (n.type === "frame") {
        const key = photos[n.id];
        if (!key) return n;
        const ref = sampleAssetRef(key);
        assets[ref.id] = ref;
        return { ...n, content: { assetId: ref.id, offsetX: 0, offsetY: 0, scale: 1 } } satisfies FrameNode;
      }
      if (n.type === "sticker") {
        const found = BUNDLED_STICKERS.find((b) => b.id === n.assetId);
        if (!found) throw new Error(`${d.id}: missing bundled sticker ${n.assetId}`);
        assets[found.id] = toStickerRef(found);
      }
      return n;
    });
    for (const node of mapped) {
      if (allNodes[node.id]) throw new Error(`${d.id}: duplicate node id ${node.id}`);
      allNodes[node.id] = node;
    }
    if (s.fx) timelineFx[s.id] = s.fx;
    return {
      id: s.id,
      name: s.name,
      durationMs: s.durationMs,
      root: idx === 0 ? [] : mapped.map((n) => n.id),
      background: idx === 0 ? null : s.background,
      enter: s.enter ?? { kind: "none" },
      exit: s.exit ?? { kind: "none" },
    };
  });

  const layers: Record<string, LayerSettings> = {};
  for (const [id, cfg] of Object.entries(d.layers ?? {})) {
    layers[id] = {
      animation: cfg.animation ?? null,
      clip: null,
      ...(cfg.camera ? { camera: cfg.camera } : {}),
      ...(cfg.timing ? { timing: cfg.timing } : {}),
      ...(cfg.keyframes ? { keyframes: cfg.keyframes } : {}),
    };
  }

  return {
    schemaVersion: 3,
    id: d.id,
    kind: "template",
    meta: { title: d.title, category: d.category, tags: d.tags, format: d.format },
    artboard: { width: size.width, height: size.height, background: d.scenes[0]!.background },
    root: d.scenes[0]!.nodes.map((n) => n.id),
    nodes: allNodes,
    assets,
    video: {
      scenes,
      current: 0,
      layers,
      fx: timelineFx,
      sfx: d.sfx ?? [],
      ...(d.captions ? { captions: { style: d.captionStyle ?? defaultCaptionStyle(size.width), cues: d.captions } } : {}),
    },
  };
}
const RUST = "#BC361B";

/** The 4:5 portrait post and its 12-column grid: 72 px margins, 24 px gutters, 56 px columns. */
const PORTRAIT = { w: FORMATS["ig-portrait"].width, h: FORMATS["ig-portrait"].height };
const col = (i: number) => 72 + i * 80;
const span = (n: number) => n * 80 - 24;

export function seedTemplates(): Doc[] {
  return [
    // ── Instagram post (1080 × 1080) ─────────────────────────────────────────
    template({
      id: "post-editorial-bloom",
      photos: ["arch-window"],
      title: "Editorial Bloom",
      format: "ig-post",
      category: "photo-posts",
      tags: ["editorial", "arch", "neutral", "spring"],
      background: solid("#F4F1EC"),
      nodes: [
        photo("photo", "Arch photo", { x: 90, y: 150, w: 440, h: 700 }, "arch"),
        rect("accent", "Accent line", { x: 590, y: 240, w: 80, h: 6 }, solid(RUST)),
        text("eyebrow", "Eyebrow", "VOL. 04 · SPRING EDIT", { x: 590, y: 270, w: 400, h: 40 }, { family: "Inter", weight: 600, size: 22, letterSpacing: 4, color: "#6B6259", maxChars: 40 }),
        text("headline", "Headline", "Slow mornings, soft light", { x: 590, y: 330, w: 420, h: 330 }, { family: "DM Serif Display", size: 76, lineHeight: 1.05, color: "#1E1B18", maxChars: 60 }),
        text("body", "Body", "A small collection of quiet places and the people who make them feel like home.", { x: 590, y: 690, w: 390, h: 120 }, { family: "Inter", size: 24, lineHeight: 1.4, color: "#4A433C", maxChars: 160 }),
        text("handle", "Handle", "@yourstudio", { x: 590, y: 890, w: 300, h: 36 }, { family: "Inter", weight: 500, size: 20, color: RUST }),
      ],
    }),
    template({
      id: "post-confetti-birthday",
      photos: ["birthday-child"],
      title: "Confetti Birthday",
      format: "ig-post",
      category: "celebrations",
      tags: ["birthday", "confetti", "pastel", "party"],
      background: linear(135, "#FFD6E0", "#FFE9C7"),
      nodes: [
        ellipse("confetti-1", "Confetti", { x: 110, y: 120, w: 36, h: 36 }, solid("#FF7AA2")),
        polygon("confetti-2", "Confetti", { x: 900, y: 150, w: 44, h: 44, rotation: 20 }, 3, solid("#6C63FF")),
        rect("confetti-3", "Confetti", { x: 180, y: 880, w: 24, h: 60, rotation: -30 }, solid("#FFB020"), { radius: 12 }),
        ellipse("confetti-4", "Confetti", { x: 930, y: 860, w: 28, h: 28 }, solid("#3DD6B5")),
        polygon("confetti-5", "Confetti", { x: 850, y: 520, w: 30, h: 30, opacity: 0.8 }, 6, solid("#FF7AA2")),
        ellipse("confetti-6", "Confetti", { x: 70, y: 560, w: 22, h: 22 }, solid("#6C63FF")),
        ellipse("ring", "Photo ring", { x: 330, y: 150, w: 420, h: 420 }, solid("#FFFFFF")),
        photo("photo", "Birthday photo", { x: 350, y: 170, w: 380, h: 380 }, "ellipse"),
        text("title", "Title", "Happy Birthday", { x: 90, y: 600, w: 900, h: 150 }, { family: "Pacifico", size: 92, color: "#E23E70", align: "center", maxChars: 24 }),
        text("name", "Name", "Maya turns 25", { x: 140, y: 760, w: 800, h: 64 }, { family: "Poppins", weight: 600, size: 44, color: "#3B2F5B", align: "center", maxChars: 32 }),
        text("details", "Details", "Saturday · 7 PM · Rooftop", { x: 140, y: 840, w: 800, h: 44 }, { family: "Poppins", weight: 500, size: 28, color: "#6B5B7B", align: "center", maxChars: 48 }),
      ],
    }),
    template({
      id: "post-chefs-special",
      photos: ["plated-dish"],
      title: "Chef's Special",
      format: "ig-post",
      category: "menus",
      tags: ["menu", "restaurant", "dark", "special"],
      background: solid("#1F3A2E"),
      nodes: [
        photo("photo", "Dish photo", { x: 60, y: 60, w: 620, h: 960 }, "rect", 32),
        text("eyebrow", "Eyebrow", "CHEF'S SPECIAL", { x: 720, y: 110, w: 320, h: 36 }, { family: "Inter", weight: 700, size: 22, letterSpacing: 6, color: "#E9C46A" }),
        text("dish", "Dish name", "Roasted tomato & basil pasta", { x: 720, y: 170, w: 320, h: 330 }, { family: "Playfair Display", weight: 700, size: 58, lineHeight: 1.1, color: "#F7F3E8", maxChars: 60 }),
        rect("divider", "Divider", { x: 720, y: 530, w: 60, h: 4 }, solid("#E9C46A")),
        text("description", "Description", "Slow-roasted tomatoes, garden basil, parmesan and a squeeze of lemon.", { x: 720, y: 560, w: 320, h: 170 }, { family: "Inter", size: 22, lineHeight: 1.45, color: "#CFD8CF", maxChars: 140 }),
        ellipse("badge", "Price badge", { x: 780, y: 790, w: 200, h: 200 }, solid("#E9C46A")),
        text("price", "Price", "₹249", { x: 780, y: 855, w: 200, h: 70 }, { family: "Archivo Black", size: 54, color: "#1F3A2E", align: "center", maxChars: 8 }),
      ],
    }),
    template({
      id: "post-loud-quote",
      title: "Loud Quote",
      format: "ig-post",
      category: "quotes-tips",
      tags: ["quote", "bold", "typography", "motivation"],
      background: solid("#111111"),
      nodes: [
        text("mark", "Quote mark", "“", { x: 80, y: 40, w: 200, h: 260 }, { family: "DM Serif Display", size: 260, color: "#F2C94C", maxChars: 2 }),
        text("quote", "Quote", "DONE IS BETTER THAN PERFECT", { x: 80, y: 290, w: 920, h: 450 }, { family: "Bebas Neue", size: 150, lineHeight: 0.95, color: "#F2C94C", maxChars: 60 }),
        rect("line", "Line", { x: 80, y: 800, w: 120, h: 6 }, solid("#F2C94C")),
        text("attribution", "Attribution", "Notes to self", { x: 80, y: 830, w: 700, h: 44 }, { family: "Inter", weight: 500, size: 30, color: "#BDBDBD", maxChars: 40 }),
        text("handle", "Handle", "@yourhandle", { x: 680, y: 960, w: 320, h: 36 }, { family: "Inter", weight: 500, size: 24, color: "#7A7A7A", align: "right" }),
      ],
    }),

    // ── Instagram story (1080 × 1920) ────────────────────────────────────────
    template({
      id: "story-weekend-dump",
      photos: ["beach-day", "golden-hour", "sea-swim"],
      title: "Weekend Photo Dump",
      format: "ig-story",
      category: "photo-posts",
      tags: ["photo dump", "polaroid", "collage", "weekend"],
      background: solid("#EDE6DA"),
      nodes: [
        text("title", "Title", "weekend dump", { x: 90, y: 110, w: 900, h: 140 }, { family: "Caveat", weight: 700, size: 110, color: "#2B2B2B", align: "center", maxChars: 30 }),
        ...polaroid("p1", 400, 640, -6, "day one"),
        ...polaroid("p2", 700, 1100, 5, "golden hour"),
        ...polaroid("p3", 430, 1480, -3, "last swim"),
        text("dates", "Dates", "JUNE 14–16", { x: 290, y: 1800, w: 500, h: 44 }, { family: "Inter", weight: 700, size: 30, letterSpacing: 6, color: "#2B2B2B", align: "center" }),
      ],
    }),
    template({
      id: "story-flash-sale",
      photos: ["sneakers"],
      title: "Flash Sale Drop",
      format: "ig-story",
      category: "sales",
      tags: ["sale", "discount", "gradient", "shop"],
      background: linear(160, "#FF5A36", "#FFB020"),
      nodes: [
        text("eyebrow", "Eyebrow", "NEW DROP · 48 HOURS ONLY", { x: 90, y: 160, w: 900, h: 44 }, { family: "Inter", weight: 700, size: 30, letterSpacing: 5, color: "#FFFFFF", align: "center", maxChars: 40 }),
        text("offer", "Offer", "50% OFF", { x: 60, y: 240, w: 960, h: 220 }, { family: "Archivo Black", size: 190, lineHeight: 0.95, color: "#FFFFFF", align: "center", maxChars: 12 }),
        photo("photo", "Product photo", { x: 140, y: 540, w: 800, h: 900 }, "rect", 48),
        polygon("burst", "Burst", { x: 760, y: 470, w: 240, h: 240, rotation: 12 }, 12, solid("#FFE14D")),
        text("burst-label", "Burst label", "EVERYTHING", { x: 760, y: 565, w: 240, h: 50, rotation: 12 }, { family: "Archivo Black", size: 26, color: "#1A1A1A", align: "center", maxChars: 12 }),
        rect("cta-pill", "Button", { x: 290, y: 1560, w: 500, h: 120 }, solid("#FFFFFF"), { radius: 60 }),
        text("cta", "Button label", "Shop the sale", { x: 290, y: 1590, w: 500, h: 60 }, { family: "Poppins", weight: 700, size: 44, color: "#E0431F", align: "center", maxChars: 20 }),
        text("hint", "Hint", "Link in bio", { x: 290, y: 1730, w: 500, h: 40 }, { family: "Inter", weight: 500, size: 28, color: "#FFF1E0", align: "center" }),
      ],
    }),
    template({
      id: "story-countdown",
      photos: ["speaker"],
      title: "Event Countdown",
      format: "ig-story",
      category: "events",
      tags: ["countdown", "event", "dark", "meetup"],
      background: solid("#0E0E12"),
      nodes: [
        ellipse("ring", "Ring", { x: 270, y: 200, w: 540, h: 540 }, null, { stroke: { color: "#FF5A36", width: 6 } }),
        photo("photo", "Speaker photo", { x: 290, y: 220, w: 500, h: 500 }, "ellipse"),
        text("days", "Days left", "03", { x: 140, y: 780, w: 800, h: 420 }, { family: "Bebas Neue", size: 420, lineHeight: 1, color: "#FF5A36", align: "center", maxChars: 3 }),
        text("label", "Label", "days to go", { x: 140, y: 1200, w: 800, h: 80 }, { family: "Space Grotesk", weight: 500, size: 64, color: "#FFFFFF", align: "center" }),
        rect("divider", "Divider", { x: 490, y: 1330, w: 100, h: 4 }, solid("#FF5A36")),
        text("event", "Event name", "Indie Makers Meetup", { x: 90, y: 1380, w: 900, h: 140 }, { family: "Space Grotesk", weight: 700, size: 56, lineHeight: 1.1, color: "#FFFFFF", align: "center", maxChars: 40 }),
        text("details", "Details", "Sat 12 Oct · Hyderabad", { x: 90, y: 1540, w: 900, h: 50 }, { family: "Inter", weight: 500, size: 34, color: "#A0A0AA", align: "center" }),
      ],
    }),
    template({
      id: "story-soft-quote",
      title: "Soft Gradient Quote",
      format: "ig-story",
      category: "quotes-tips",
      tags: ["quote", "pastel", "gradient", "self-care"],
      background: linear(180, "#FDE2E4", "#CDE7F0"),
      nodes: [
        ellipse("blob-1", "Blob", { x: -120, y: 180, w: 520, h: 520, opacity: 0.35 }, solid("#FFFFFF")),
        ellipse("blob-2", "Blob", { x: 700, y: 1350, w: 500, h: 500, opacity: 0.35 }, solid("#FFFFFF")),
        text("quote", "Quote", "Be gentle with yourself. You’re growing.", { x: 110, y: 640, w: 860, h: 520 }, { family: "Lora", italic: true, size: 88, lineHeight: 1.25, color: "#2E2A3B", align: "center", maxChars: 90 }),
        rect("line", "Line", { x: 490, y: 1220, w: 100, h: 3, opacity: 0.5 }, solid("#2E2A3B")),
        text("note", "Note", "a note for today", { x: 190, y: 1260, w: 700, h: 50 }, { family: "Inter", weight: 500, size: 32, letterSpacing: 3, color: "#5A5470", align: "center" }),
        text("handle", "Handle", "@yourhandle", { x: 290, y: 1760, w: 500, h: 40 }, { family: "Inter", weight: 500, size: 28, color: "#5A5470", align: "center" }),
      ],
    }),

    // ── YouTube thumbnail (1280 × 720) ───────────────────────────────────────
    template({
      id: "thumb-three-tips",
      photos: ["presenter"],
      title: "Three Tips",
      format: "yt-thumbnail",
      category: "thumbnails",
      tags: ["youtube", "tips", "productivity", "bold"],
      background: solid("#F5F5F0"),
      nodes: [
        photo("photo", "Presenter photo", { x: 0, y: 0, w: 600, h: 720 }),
        rect("highlight", "Highlight", { x: 648, y: 150, w: 560, h: 90 }, solid("#FFE14D")),
        text("number", "Headline", "3 TIPS", { x: 660, y: 90, w: 580, h: 170 }, { family: "Archivo Black", size: 110, color: "#111111", maxChars: 10 }),
        text("subject", "Subject", "to double your focus", { x: 660, y: 300, w: 580, h: 220 }, { family: "Montserrat", weight: 800, size: 64, lineHeight: 1.05, color: "#111111", maxChars: 40 }),
        rect("badge", "Badge", { x: 660, y: 560, w: 260, h: 70 }, solid("#111111"), { radius: 35 }),
        text("badge-label", "Badge label", "NEW VIDEO", { x: 660, y: 578, w: 260, h: 34 }, { family: "Inter", weight: 800, size: 28, letterSpacing: 3, color: "#FFFFFF", align: "center", maxChars: 14 }),
      ],
    }),
    template({
      id: "thumb-48-hours",
      photos: ["city-street"],
      title: "48 Hours In",
      format: "yt-thumbnail",
      category: "thumbnails",
      tags: ["vlog", "travel", "youtube", "beach"],
      background: solid("#000000"),
      nodes: [
        photo("photo", "Destination photo", { x: 0, y: 0, w: 1280, h: 720 }),
        rect("shade", "Shade", { x: 0, y: 0, w: 760, h: 720 }, linear(90, "#000000CC", "#00000000")),
        text("kicker", "Kicker", "48 HOURS IN", { x: 70, y: 180, w: 640, h: 70 }, { family: "Montserrat", weight: 800, size: 56, letterSpacing: 4, color: "#FFFFFF", maxChars: 20 }),
        text("place", "Place", "GOA", { x: 60, y: 240, w: 640, h: 300 }, { family: "Bebas Neue", size: 300, lineHeight: 0.9, color: "#FFD23F", maxChars: 12 }),
        text("topics", "Topics", "beaches · food · hidden spots", { x: 70, y: 560, w: 640, h: 44 }, { family: "Inter", weight: 600, size: 32, color: "#FFFFFF", maxChars: 40 }),
      ],
    }),
    template({
      id: "thumb-quick-recipe",
      photos: ["pasta-bowl"],
      title: "Quick Recipe",
      format: "yt-thumbnail",
      category: "thumbnails",
      tags: ["recipe", "cooking", "youtube", "warm"],
      background: solid("#FFF4E0"),
      nodes: [
        ellipse("blob", "Blob", { x: -80, y: 420, w: 380, h: 380, opacity: 0.5 }, solid("#FFB347")),
        photo("photo", "Dish photo", { x: 620, y: 0, w: 660, h: 720 }),
        text("time", "Time", "15-min", { x: 70, y: 110, w: 520, h: 110 }, { family: "Caveat", weight: 700, size: 96, color: "#E0602F", maxChars: 12 }),
        text("dish", "Dish", "Creamy Garlic Pasta", { x: 70, y: 220, w: 520, h: 300 }, { family: "Playfair Display", weight: 800, size: 96, lineHeight: 1, color: "#2A1E14", maxChars: 30 }),
        text("note", "Note", "one pan · 5 ingredients", { x: 70, y: 560, w: 520, h: 44 }, { family: "Inter", weight: 600, size: 30, color: "#6A5646", maxChars: 36 }),
      ],
    }),
    template({
      id: "thumb-versus",
      photos: ["coffee-cup", "tea-cup"],
      title: "Head to Head",
      format: "yt-thumbnail",
      category: "thumbnails",
      tags: ["comparison", "versus", "review", "youtube"],
      background: solid("#111827"),
      nodes: [
        photo("left", "Left photo", { x: 40, y: 40, w: 580, h: 640 }, "rect", 24),
        photo("right", "Right photo", { x: 660, y: 40, w: 580, h: 640 }, "rect", 24),
        ellipse("vs-circle", "VS circle", { x: 530, y: 250, w: 220, h: 220 }, solid("#EF4444"), { stroke: { color: "#FFFFFF", width: 8 } }),
        text("vs", "VS", "VS", { x: 530, y: 305, w: 220, h: 110 }, { family: "Archivo Black", size: 96, color: "#FFFFFF", align: "center", maxChars: 4 }),
        rect("label-left-bg", "Label", { x: 70, y: 580, w: 260, h: 70 }, solid("#FFFFFF"), { radius: 12 }),
        text("label-left", "Left label", "OPTION A", { x: 70, y: 597, w: 260, h: 36 }, { family: "Montserrat", weight: 800, size: 30, color: "#111827", align: "center", maxChars: 14 }),
        rect("label-right-bg", "Label", { x: 950, y: 580, w: 260, h: 70 }, solid("#FFFFFF"), { radius: 12 }),
        text("label-right", "Right label", "OPTION B", { x: 950, y: 597, w: 260, h: 36 }, { family: "Montserrat", weight: 800, size: 30, color: "#111827", align: "center", maxChars: 14 }),
      ],
    }),

    // ── Poster (1240 × 1754) ─────────────────────────────────────────────────
    template({
      id: "poster-design-week",
      photos: ["modern-building"],
      title: "Design Week",
      format: "poster",
      category: "events",
      tags: ["swiss", "poster", "design", "exhibition"],
      background: solid("#F2F0EA"),
      nodes: [
        ellipse("sun", "Red circle", { x: 520, y: 140, w: 900, h: 900 }, solid("#E63322")),
        photo("photo", "Photo", { x: 90, y: 700, w: 620, h: 620 }),
        text("title-1", "Title", "DESIGN", { x: 90, y: 110, w: 800, h: 190 }, { family: "Space Grotesk", weight: 700, size: 200, lineHeight: 0.9, letterSpacing: -6, color: "#111111", maxChars: 12 }),
        text("title-2", "Title", "WEEK", { x: 90, y: 300, w: 800, h: 190 }, { family: "Space Grotesk", weight: 700, size: 200, lineHeight: 0.9, letterSpacing: -6, color: "#111111", maxChars: 12 }),
        text("dates", "Dates", "OCT 14–18", { x: 760, y: 1120, w: 400, h: 80 }, { family: "Space Grotesk", weight: 700, size: 64, color: "#111111", maxChars: 16 }),
        text("blurb", "Blurb", "Talks, workshops and open studios across the city.", { x: 760, y: 1220, w: 400, h: 170 }, { family: "Inter", weight: 500, size: 30, lineHeight: 1.4, color: "#333333", maxChars: 120 }),
        rect("band", "Band", { x: 0, y: 1604, w: 1240, h: 150 }, solid("#111111")),
        text("footer", "Footer", "Free entry · Register online", { x: 90, y: 1655, w: 1060, h: 50 }, { family: "Space Grotesk", weight: 600, size: 40, color: "#F2F0EA", maxChars: 60 }),
      ],
    }),
    template({
      id: "poster-now-open",
      photos: ["cafe-interior"],
      title: "Now Open",
      format: "poster",
      category: "announcements",
      tags: ["cafe", "opening", "arch", "warm"],
      background: solid("#F7EFE5"),
      nodes: [
        text("kicker", "Kicker", "NOW OPEN", { x: 170, y: 120, w: 900, h: 50 }, { family: "Inter", weight: 700, size: 34, letterSpacing: 10, color: "#8C5A3C", align: "center" }),
        photo("photo", "Arch photo", { x: 270, y: 220, w: 700, h: 880 }, "arch"),
        text("name", "Business name", "Little Fig Café", { x: 70, y: 1150, w: 1100, h: 150 }, { family: "DM Serif Display", size: 120, color: "#2F2A26", align: "center", maxChars: 30 }),
        text("when", "When", "Grand opening · Saturday, 9 AM", { x: 120, y: 1320, w: 1000, h: 60 }, { family: "Inter", weight: 500, size: 40, color: "#5A4A3F", align: "center", maxChars: 50 }),
        text("offer", "Offer", "First coffee on us", { x: 220, y: 1420, w: 800, h: 100, rotation: -3 }, { family: "Caveat", weight: 700, size: 72, color: "#C0613B", align: "center", maxChars: 30 }),
        text("where", "Where", "12 Lake View Road", { x: 220, y: 1600, w: 800, h: 44 }, { family: "Inter", weight: 500, size: 30, color: "#8C5A3C", align: "center", maxChars: 50 }),
      ],
    }),
    template({
      id: "poster-midnight-gig",
      photos: ["concert"],
      title: "Midnight Gig",
      format: "poster",
      category: "events",
      tags: ["music", "concert", "night", "gig"],
      background: linear(180, "#1B0B3A", "#07030F"),
      nodes: [
        ellipse("glow", "Glow", { x: 120, y: 180, w: 1000, h: 1000, opacity: 0.35 }, solid("#7B2FF7")),
        text("kicker", "Kicker", "LIVE TONIGHT", { x: 170, y: 150, w: 900, h: 50 }, { family: "Inter", weight: 700, size: 36, letterSpacing: 12, color: "#C9B6FF", align: "center" }),
        photo("photo", "Artist photo", { x: 270, y: 330, w: 700, h: 700 }, "ellipse"),
        text("title", "Title", "MIDNIGHT FREQUENCIES", { x: 70, y: 1080, w: 1100, h: 300 }, { family: "Bebas Neue", size: 150, lineHeight: 0.95, color: "#FFFFFF", align: "center", maxChars: 30 }),
        text("lineup", "Lineup", "Aria · The Low Tides · DJ Kavi", { x: 70, y: 1400, w: 1100, h: 60 }, { family: "Space Grotesk", weight: 500, size: 40, color: "#E4DBFF", align: "center", maxChars: 60 }),
        text("details", "Details", "Fri 8 PM · Warehouse 9 · Tickets at the door", { x: 70, y: 1600, w: 1100, h: 44 }, { family: "Inter", weight: 500, size: 30, color: "#A99BD6", align: "center", maxChars: 70 }),
      ],
    }),
    template({
      id: "poster-still-life",
      photos: ["flowers-vase"],
      title: "Still Life",
      format: "poster",
      category: "events",
      tags: ["exhibition", "gallery", "minimal", "art"],
      background: solid("#FAFAF7"),
      nodes: [
        text("number", "Number", "N° 07", { x: 220, y: 120, w: 300, h: 40 }, { family: "Inter", weight: 600, size: 26, color: "#6B6B6B" }),
        photo("photo", "Photo", { x: 220, y: 200, w: 800, h: 1100 }),
        text("title", "Title", "Still Life", { x: 220, y: 1350, w: 740, h: 130 }, { family: "Playfair Display", italic: true, size: 110, color: "#1A1A1A", maxChars: 30 }),
        ellipse("dot", "Dot", { x: 980, y: 1392, w: 40, h: 40 }, solid(RUST)),
        text("subtitle", "Subtitle", "Photographs 2019–2025", { x: 220, y: 1490, w: 800, h: 44 }, { family: "Inter", weight: 500, size: 30, letterSpacing: 2, color: "#6B6B6B", maxChars: 40 }),
        text("venue", "Venue", "Gallery 3 · Opens 4 Nov", { x: 620, y: 1640, w: 400, h: 40 }, { family: "Inter", weight: 500, size: 26, color: "#1A1A1A", align: "right", maxChars: 40 }),
      ],
    }),

    // ── Invitation (1500 × 2100) ─────────────────────────────────────────────
    template({
      id: "invite-arch-wedding",
      photos: ["wedding-couple"],
      title: "Arch Wedding",
      format: "invitation",
      category: "invitations",
      tags: ["wedding", "invitation", "arch", "elegant"],
      background: solid("#FBF7F0"),
      nodes: [
        rect("border", "Border", { x: 60, y: 60, w: 1380, h: 1980 }, null, { stroke: { color: "#C8A96A", width: 3 } }),
        text("intro", "Intro", "Together with their families", { x: 250, y: 160, w: 1000, h: 60 }, { family: "Lora", italic: true, size: 40, color: "#7A6A58", align: "center", maxChars: 50 }),
        photo("photo", "Couple photo", { x: 400, y: 280, w: 700, h: 900 }, "arch"),
        text("names", "Names", "Ananya & Rohan", { x: 100, y: 1230, w: 1300, h: 200 }, { family: "Dancing Script", weight: 700, size: 150, color: "#5B4636", align: "center", maxChars: 36 }),
        text("request", "Request", "request the pleasure of your company", { x: 200, y: 1450, w: 1100, h: 60 }, { family: "Lora", size: 42, color: "#7A6A58", align: "center", maxChars: 60 }),
        rect("divider", "Divider", { x: 690, y: 1550, w: 120, h: 3 }, solid("#C8A96A")),
        text("date", "Date", "Sunday, 14 December", { x: 150, y: 1600, w: 1200, h: 80 }, { family: "Playfair Display", weight: 700, size: 56, color: "#3E3228", align: "center", maxChars: 40 }),
        text("venue", "Venue", "The Palms Garden · 6:30 in the evening", { x: 150, y: 1700, w: 1200, h: 60 }, { family: "Lora", size: 40, color: "#7A6A58", align: "center", maxChars: 60 }),
        text("rsvp", "RSVP", "RSVP by 1 December", { x: 400, y: 1860, w: 700, h: 44 }, { family: "Inter", weight: 600, size: 30, letterSpacing: 6, color: "#C8A96A", align: "center", maxChars: 40 }),
      ],
    }),
    template({
      id: "invite-balloon-party",
      photos: ["kid-balloons"],
      title: "Balloon Party",
      format: "invitation",
      category: "invitations",
      tags: ["kids", "birthday", "balloons", "pastel"],
      background: linear(180, "#E0F4FF", "#FFE9F3"),
      nodes: [
        rect("string-1", "String", { x: 309, y: 500, w: 3, h: 200 }, solid("#9A8FA8")),
        rect("string-2", "String", { x: 499, y: 420, w: 3, h: 240 }, solid("#9A8FA8")),
        rect("string-3", "String", { x: 989, y: 420, w: 3, h: 240 }, solid("#9A8FA8")),
        rect("string-4", "String", { x: 1189, y: 520, w: 3, h: 200 }, solid("#9A8FA8")),
        ellipse("balloon-1", "Balloon", { x: 180, y: 180, w: 260, h: 320 }, solid("#FF8FB1")),
        ellipse("balloon-2", "Balloon", { x: 380, y: 120, w: 240, h: 300 }, solid("#8FD3FF")),
        ellipse("balloon-3", "Balloon", { x: 880, y: 140, w: 220, h: 280 }, solid("#B8A6FF")),
        ellipse("balloon-4", "Balloon", { x: 1060, y: 200, w: 260, h: 320 }, solid("#FFD27A")),
        text("title", "Title", "You're invited!", { x: 100, y: 720, w: 1300, h: 180 }, { family: "Pacifico", size: 130, color: "#E0527E", align: "center", maxChars: 30 }),
        photo("photo", "Birthday photo", { x: 500, y: 930, w: 500, h: 500 }, "ellipse"),
        text("who", "Who", "Kabir is turning 5", { x: 100, y: 1480, w: 1300, h: 110 }, { family: "Poppins", weight: 700, size: 80, color: "#2C2A4A", align: "center", maxChars: 40 }),
        text("when", "When", "Sunday, 3 PM · Sunshine Play Café", { x: 100, y: 1620, w: 1300, h: 64 }, { family: "Poppins", weight: 500, size: 44, color: "#5B587A", align: "center", maxChars: 60 }),
        text("fun", "Fun line", "Games, cake and lots of balloons", { x: 100, y: 1760, w: 1300, h: 90 }, { family: "Caveat", weight: 700, size: 64, color: "#E0527E", align: "center", maxChars: 50 }),
      ],
    }),
    template({
      id: "invite-supper-club",
      photos: ["dinner-table"],
      title: "Supper Club",
      format: "invitation",
      category: "invitations",
      tags: ["dinner", "supper club", "elegant", "dark"],
      background: solid("#23291F"),
      nodes: [
        rect("border", "Border", { x: 80, y: 80, w: 1340, h: 1940 }, null, { stroke: { color: "#D4B06A", width: 2 } }),
        text("kicker", "Kicker", "SUPPER CLUB", { x: 250, y: 200, w: 1000, h: 50 }, { family: "Inter", weight: 700, size: 36, letterSpacing: 14, color: "#D4B06A", align: "center" }),
        text("title", "Title", "An evening of slow food", { x: 150, y: 300, w: 1200, h: 260 }, { family: "Playfair Display", italic: true, size: 110, lineHeight: 1.1, color: "#F3EEDF", align: "center", maxChars: 40 }),
        photo("photo", "Table photo", { x: 250, y: 620, w: 1000, h: 700 }, "rect", 8),
        text("menu", "Menu", "Burrata & heirloom tomato · Wood-fired lamb · Saffron poached pear", { x: 200, y: 1390, w: 1100, h: 220 }, { family: "Lora", size: 44, lineHeight: 1.6, color: "#E5DDC8", align: "center", maxChars: 160 }),
        text("when", "When", "Saturday, 7:30 PM", { x: 200, y: 1680, w: 1100, h: 80 }, { family: "Playfair Display", weight: 700, size: 60, color: "#D4B06A", align: "center", maxChars: 40 }),
        text("notes", "Notes", "Dress: garden formal · Bring a friend", { x: 200, y: 1800, w: 1100, h: 50 }, { family: "Inter", weight: 500, size: 34, color: "#BFB7A2", align: "center", maxChars: 60 }),
      ],
    }),
    template({
      id: "invite-festive-greetings",
      photos: ["family-lights"],
      title: "Festive Greetings",
      format: "invitation",
      category: "invitations",
      tags: ["festive", "greetings", "telugu", "family"],
      background: linear(160, "#7A1F3D", "#3B0D1E"),
      nodes: [
        ellipse("ring-outer", "Ring", { x: 250, y: 250, w: 1000, h: 1000, opacity: 0.6 }, null, { stroke: { color: "#E9B949", width: 4 } }),
        ellipse("ring-inner", "Ring", { x: 330, y: 330, w: 840, h: 840, opacity: 0.4 }, null, { stroke: { color: "#E9B949", width: 2 } }),
        polygon("mandala", "Mandala", { x: 450, y: 450, w: 600, h: 600, opacity: 0.15 }, 12, solid("#E9B949")),
        photo("photo", "Family photo", { x: 500, y: 500, w: 500, h: 500 }, "ellipse"),
        text("greeting", "Greeting", "శుభాకాంక్షలు", { x: 100, y: 1300, w: 1300, h: 160 }, { family: "Noto Sans Telugu", weight: 700, size: 110, color: "#F7D774", align: "center", maxChars: 30 }),
        text("wishes", "Wishes", "Warm wishes to you and your family", { x: 150, y: 1480, w: 1200, h: 90 }, { family: "Playfair Display", italic: true, size: 60, color: "#FCEBD0", align: "center", maxChars: 50 }),
        text("invite", "Invite", "Join us for dinner · Saturday, 7 PM", { x: 150, y: 1640, w: 1200, h: 60 }, { family: "Inter", weight: 600, size: 40, color: "#F2D9A8", align: "center", maxChars: 50 }),
        text("from", "From", "With love, the Reddy family", { x: 150, y: 1780, w: 1200, h: 90 }, { family: "Caveat", weight: 700, size: 64, color: "#F7D774", align: "center", maxChars: 50 }),
      ],
    }),
    // ── More Instagram posts ────────────────────────────────────────────────
    template({
      id: "post-travel-postcard",
      photos: ["mountain-lake"],
      title: "Travel Postcard",
      format: "ig-post",
      category: "photo-posts",
      tags: ["travel", "postcard", "mountains", "holiday"],
      background: solid("#F7F2E8"),
      nodes: [
        photo("photo", "Photo", { x: 60, y: 60, w: 960, h: 720 }, "rect", 24),
        text("greeting", "Greeting", "greetings from", { x: 60, y: 800, w: 960, h: 80 }, { family: "Caveat", weight: 700, size: 64, color: "#2B2B2B", align: "center", maxChars: 30 }),
        text("place", "Place", "THE MOUNTAINS", { x: 60, y: 870, w: 960, h: 130 }, { family: "Bebas Neue", size: 124, color: "#1F3A2E", align: "center", maxChars: 20 }),
        text("handle", "Handle", "@yourhandle", { x: 60, y: 1005, w: 960, h: 36 }, { family: "Inter", weight: 500, size: 22, color: "#6B6259", align: "center" }),
      ],
    }),
    template({
      id: "post-new-arrivals",
      photos: ["fashion-model", "clothes-rack"],
      title: "New Arrivals",
      format: "ig-post",
      category: "sales",
      tags: ["fashion", "new in", "shop", "dark"],
      background: solid("#111111"),
      nodes: [
        photo("left", "Left photo", { x: 40, y: 40, w: 490, h: 760 }, "rect", 20),
        photo("right", "Right photo", { x: 550, y: 40, w: 490, h: 760 }, "rect", 20),
        text("title", "Title", "NEW ARRIVALS", { x: 40, y: 830, w: 1000, h: 110 }, { family: "Archivo Black", size: 96, color: "#FFFFFF", maxChars: 20 }),
        text("subtitle", "Subtitle", "The autumn edit, in store and online now", { x: 40, y: 950, w: 800, h: 44 }, { family: "Inter", size: 28, color: "#BDBDBD", maxChars: 60 }),
        text("cta", "Call to action", "SHOP", { x: 880, y: 955, w: 160, h: 40 }, { family: "Inter", weight: 700, size: 26, letterSpacing: 6, color: "#FFE14D", align: "right", maxChars: 10 }),
      ],
    }),
    template({
      id: "post-hiring",
      photos: ["team-office"],
      title: "We're Hiring",
      format: "ig-post",
      category: "announcements",
      tags: ["hiring", "jobs", "team", "careers"],
      background: solid("#0F2A4A"),
      nodes: [
        photo("photo", "Team photo", { x: 0, y: 0, w: 1080, h: 560 }),
        text("title", "Title", "WE'RE HIRING", { x: 70, y: 620, w: 940, h: 100 }, { family: "Archivo Black", size: 88, color: "#FFFFFF", maxChars: 24 }),
        text("role", "Role", "Product designer · Full time · Bengaluru or remote", { x: 70, y: 735, w: 940, h: 90 }, { family: "Inter", size: 30, lineHeight: 1.4, color: "#C9D6E8", maxChars: 90 }),
        rect("button", "Button", { x: 70, y: 880, w: 380, h: 90 }, solid("#4FD1C5"), { radius: 16 }),
        text("button-label", "Button label", "Apply via link in bio", { x: 70, y: 905, w: 380, h: 40 }, { family: "Poppins", weight: 600, size: 28, color: "#0F2A4A", align: "center", maxChars: 26 }),
        text("handle", "Handle", "@yourcompany", { x: 640, y: 990, w: 370, h: 36 }, { family: "Inter", size: 22, color: "#7F95B2", align: "right" }),
      ],
    }),
    template({
      id: "post-anniversary",
      photos: ["couple-sunset"],
      title: "Anniversary",
      format: "ig-post",
      category: "celebrations",
      tags: ["anniversary", "love", "couple", "warm"],
      background: linear(180, "#FFE8D6", "#FFD1BA"),
      nodes: [
        ellipse("ring", "Photo ring", { x: 300, y: 100, w: 480, h: 480 }, solid("#FFFFFF")),
        photo("photo", "Couple photo", { x: 320, y: 120, w: 440, h: 440 }, "ellipse"),
        text("title", "Title", "5 years", { x: 90, y: 620, w: 900, h: 150 }, { family: "Pacifico", size: 110, color: "#C8553D", align: "center", maxChars: 20 }),
        text("subtitle", "Subtitle", "and counting, with you", { x: 90, y: 780, w: 900, h: 64 }, { family: "Playfair Display", italic: true, size: 44, color: "#7A3E2E", align: "center", maxChars: 40 }),
        text("since", "Since", "SINCE JUNE 2021", { x: 90, y: 880, w: 900, h: 40 }, { family: "Inter", weight: 600, size: 26, letterSpacing: 6, color: "#7A3E2E", align: "center", maxChars: 30 }),
      ],
    }),
    template({
      id: "post-minimal-portrait",
      photos: ["portrait-bw"],
      title: "Minimal Portrait",
      format: "ig-post",
      category: "photo-posts",
      tags: ["portrait", "black and white", "photography", "series"],
      background: solid("#EDEDED"),
      nodes: [
        photo("photo", "Portrait", { x: 80, y: 80, w: 560, h: 920 }),
        text("title", "Title", "Portraits", { x: 680, y: 120, w: 340, h: 130 }, { family: "DM Serif Display", italic: true, size: 96, color: "#1A1A1A", maxChars: 16 }),
        text("body", "Body", "A series on light, stillness and faces.", { x: 680, y: 280, w: 340, h: 150 }, { family: "Inter", size: 26, lineHeight: 1.45, color: "#555555", maxChars: 90 }),
        rect("line", "Line", { x: 680, y: 900, w: 60, h: 3 }, solid("#1A1A1A")),
        text("handle", "Handle", "@yourname", { x: 680, y: 925, w: 340, h: 36 }, { family: "Inter", weight: 500, size: 22, color: "#1A1A1A" }),
      ],
    }),
    template({
      id: "post-morning-quote",
      photos: ["sunrise-mountains"],
      title: "Morning Quote",
      format: "ig-post",
      category: "quotes-tips",
      tags: ["quote", "morning", "sunrise", "calm"],
      background: solid("#000000"),
      nodes: [
        photo("photo", "Background photo", { x: 0, y: 0, w: 1080, h: 1080 }),
        rect("card", "Text backing", { x: 120, y: 330, w: 840, h: 440 }, solid("#00000073"), { radius: 24 }),
        text("quote", "Quote", "Start where you are.", { x: 160, y: 380, w: 760, h: 260 }, { family: "DM Serif Display", size: 104, lineHeight: 1.05, color: "#FFFFFF", align: "center", maxChars: 60 }),
        text("greeting", "Greeting", "good morning", { x: 160, y: 660, w: 760, h: 80 }, { family: "Caveat", weight: 700, size: 60, color: "#FFE4B5", align: "center", maxChars: 30 }),
        text("handle", "Handle", "@yourhandle", { x: 90, y: 1000, w: 900, h: 36 }, { family: "Inter", weight: 500, size: 24, color: "#FFFFFF", align: "center" }),
      ],
    }),
    template({
      id: "post-photo-grid",
      photos: ["forest-trail", "ocean-waves", "desert-dunes", "snowy-peaks"],
      title: "Year in Places",
      format: "ig-post",
      category: "photo-posts",
      tags: ["grid", "recap", "travel", "collage"],
      background: solid("#FFFFFF"),
      nodes: [
        photo("p1", "Photo 1", { x: 30, y: 30, w: 500, h: 500 }, "rect", 16),
        photo("p2", "Photo 2", { x: 550, y: 30, w: 500, h: 500 }, "rect", 16),
        photo("p3", "Photo 3", { x: 30, y: 550, w: 500, h: 500 }, "rect", 16),
        photo("p4", "Photo 4", { x: 550, y: 550, w: 500, h: 500 }, "rect", 16),
        ellipse("badge", "Badge", { x: 400, y: 400, w: 280, h: 280 }, solid("#FFFFFF")),
        text("title", "Title", "2026 in places", { x: 420, y: 480, w: 240, h: 120 }, { family: "Poppins", weight: 700, size: 44, lineHeight: 1.1, color: "#1A1A1A", align: "center", maxChars: 24 }),
      ],
    }),

    // ── More stories ────────────────────────────────────────────────────────
    template({
      id: "story-coffee-morning",
      photos: ["latte-art"],
      title: "Coffee Morning",
      format: "ig-story",
      category: "menus",
      tags: ["coffee", "cafe", "morning", "warm"],
      background: linear(180, "#F3E9DC", "#E6D3BD"),
      nodes: [
        text("title", "Title", "slow mornings", { x: 90, y: 90, w: 900, h: 140 }, { family: "Caveat", weight: 700, size: 110, color: "#5B3A29", align: "center", maxChars: 30 }),
        photo("photo", "Coffee photo", { x: 120, y: 260, w: 840, h: 1100 }, "arch"),
        text("body", "Body", "Oat latte, fresh bread and nowhere to be.", { x: 140, y: 1420, w: 800, h: 110 }, { family: "Inter", size: 34, lineHeight: 1.35, color: "#6F4E37", align: "center", maxChars: 80 }),
        rect("divider", "Divider", { x: 490, y: 1570, w: 100, h: 4 }, solid("#6F4E37")),
        text("details", "Details", "OPEN 7 AM · 12 BAKER STREET", { x: 90, y: 1610, w: 900, h: 40 }, { family: "Inter", weight: 600, size: 26, letterSpacing: 4, color: "#5B3A29", align: "center", maxChars: 50 }),
      ],
    }),
    template({
      id: "story-workout",
      photos: ["workout"],
      title: "Workout Plan",
      format: "ig-story",
      category: "quotes-tips",
      tags: ["fitness", "workout", "gym", "plan"],
      background: solid("#0B0B0B"),
      nodes: [
        photo("photo", "Photo", { x: 0, y: 0, w: 1080, h: 1200 }),
        text("eyebrow", "Eyebrow", "TODAY'S WORKOUT", { x: 80, y: 1250, w: 920, h: 44 }, { family: "Inter", weight: 700, size: 30, letterSpacing: 6, color: "#C6FF3D", maxChars: 30 }),
        text("title", "Title", "Upper body\npush day", { x: 80, y: 1310, w: 920, h: 240 }, { family: "Archivo Black", size: 104, lineHeight: 1.05, color: "#FFFFFF", maxChars: 40 }),
        text("plan", "Plan", "Bench press 4 × 8\nShoulder press 3 × 10\nPush-ups 3 × 15", { x: 80, y: 1590, w: 920, h: 190 }, { family: "Inter", size: 36, lineHeight: 1.5, color: "#BDBDBD", maxChars: 140 }),
      ],
    }),
    template({
      id: "story-plant-sale",
      photos: ["plants"],
      title: "Plant Sale",
      format: "ig-story",
      category: "sales",
      tags: ["plants", "sale", "green", "shop"],
      background: solid("#E7F0E4"),
      nodes: [
        text("title", "Title", "PLANT SALE", { x: 60, y: 160, w: 960, h: 160 }, { family: "Archivo Black", size: 140, color: "#1F4D2B", align: "center", maxChars: 16 }),
        text("offer", "Offer", "Up to 30% off indoor plants", { x: 90, y: 340, w: 900, h: 64 }, { family: "Poppins", weight: 600, size: 44, color: "#2F6B3D", align: "center", maxChars: 40 }),
        photo("photo", "Plant photo", { x: 140, y: 470, w: 800, h: 1060 }, "arch"),
        text("details", "Details", "This weekend only · Green Corner Nursery", { x: 90, y: 1600, w: 900, h: 50 }, { family: "Inter", size: 32, color: "#1F4D2B", align: "center", maxChars: 60 }),
        rect("button", "Button", { x: 290, y: 1700, w: 500, h: 110 }, solid("#1F4D2B"), { radius: 24 }),
        text("button-label", "Button label", "Visit the shop", { x: 290, y: 1727, w: 500, h: 56 }, { family: "Poppins", weight: 700, size: 40, color: "#FFFFFF", align: "center", maxChars: 20 }),
      ],
    }),

    // ── More thumbnails ─────────────────────────────────────────────────────
    template({
      id: "thumb-podcast",
      photos: ["podcast-mic"],
      title: "Podcast Episode",
      format: "yt-thumbnail",
      category: "thumbnails",
      tags: ["podcast", "episode", "dark", "interview"],
      background: solid("#16161A"),
      nodes: [
        photo("photo", "Photo", { x: 760, y: 0, w: 520, h: 720 }),
        text("episode", "Episode", "EP. 12", { x: 70, y: 90, w: 500, h: 40 }, { family: "Inter", weight: 700, size: 30, letterSpacing: 6, color: "#FF5A36", maxChars: 12 }),
        text("title", "Title", "Why small brands win", { x: 70, y: 150, w: 640, h: 320 }, { family: "Archivo Black", size: 88, lineHeight: 1.0, color: "#FFFFFF", maxChars: 40 }),
        rect("line", "Line", { x: 70, y: 510, w: 120, h: 8 }, solid("#FF5A36")),
        text("guest", "Guest", "with Priya Nair", { x: 70, y: 545, w: 640, h: 50 }, { family: "Poppins", weight: 500, size: 36, color: "#CFCFD6", maxChars: 40 }),
      ],
    }),
    template({
      id: "thumb-road-trip",
      photos: ["road-trip"],
      title: "Road Trip",
      format: "yt-thumbnail",
      category: "thumbnails",
      tags: ["road trip", "travel", "vlog", "adventure"],
      background: solid("#000000"),
      nodes: [
        photo("photo", "Photo", { x: 0, y: 0, w: 1280, h: 720 }),
        rect("shade", "Shade", { x: 0, y: 420, w: 1280, h: 300 }, linear(180, "#00000000", "#000000CC")),
        text("title", "Title", "ROAD TRIP", { x: 60, y: 440, w: 1100, h: 170 }, { family: "Archivo Black", size: 150, color: "#FFFFFF", maxChars: 16 }),
        text("subtitle", "Subtitle", "5 days · 1,200 km · 1 tiny car", { x: 60, y: 620, w: 1100, h: 60 }, { family: "Poppins", weight: 600, size: 40, color: "#FFE14D", maxChars: 50 }),
      ],
    }),

    // ── More posters ────────────────────────────────────────────────────────
    template({
      id: "poster-book-club",
      photos: ["books"],
      title: "Book Club",
      format: "poster",
      category: "events",
      tags: ["books", "reading", "club", "community"],
      background: solid("#F4EDE1"),
      nodes: [
        text("title", "Title", "BOOK CLUB", { x: 90, y: 90, w: 1060, h: 230 }, { family: "Bebas Neue", size: 220, color: "#3A2E25", align: "center", maxChars: 16 }),
        photo("photo", "Photo", { x: 220, y: 360, w: 800, h: 900 }, "rect", 12),
        text("book", "This month", "This month: The Remains of the Day", { x: 120, y: 1320, w: 1000, h: 150 }, { family: "Playfair Display", weight: 700, size: 56, lineHeight: 1.15, color: "#3A2E25", align: "center", maxChars: 70 }),
        text("when", "When", "Last Thursday of the month · 7 PM · Corner Café", { x: 120, y: 1500, w: 1000, h: 50 }, { family: "Inter", size: 30, color: "#6B5B4E", align: "center", maxChars: 70 }),
        text("welcome", "Welcome", "Everyone welcome. Bring a friend.", { x: 120, y: 1580, w: 1000, h: 50 }, { family: "Inter", weight: 600, size: 30, color: "#A0522D", align: "center", maxChars: 50 }),
      ],
    }),
    template({
      id: "poster-farmers-market",
      photos: ["vegetables", "fruit"],
      title: "Farmers' Market",
      format: "poster",
      category: "announcements",
      tags: ["market", "local", "fresh", "weekend"],
      background: solid("#FFF8E7"),
      nodes: [
        text("title", "Title", "Farmers' Market", { x: 90, y: 100, w: 1060, h: 180 }, { family: "DM Serif Display", size: 140, color: "#2F5D31", align: "center", maxChars: 24 }),
        text("tagline", "Tagline", "FRESH · LOCAL · SEASONAL", { x: 90, y: 300, w: 1060, h: 50 }, { family: "Inter", weight: 700, size: 34, letterSpacing: 8, color: "#D0782A", align: "center", maxChars: 40 }),
        photo("left", "Left photo", { x: 90, y: 400, w: 520, h: 760 }, "rect", 24),
        photo("right", "Right photo", { x: 630, y: 400, w: 520, h: 760 }, "rect", 24),
        text("when", "When", "Every Saturday · 8 AM to 1 PM", { x: 90, y: 1240, w: 1060, h: 70 }, { family: "Poppins", weight: 600, size: 48, color: "#2F5D31", align: "center", maxChars: 50 }),
        text("where", "Where", "Town Square Park", { x: 90, y: 1330, w: 1060, h: 50 }, { family: "Inter", size: 36, color: "#5A6B4E", align: "center", maxChars: 40 }),
      ],
    }),

    // ── More invitations ────────────────────────────────────────────────────
    template({
      id: "invite-graduation",
      photos: ["graduate"],
      title: "Graduation Party",
      format: "invitation",
      category: "invitations",
      tags: ["graduation", "party", "celebration", "navy"],
      background: solid("#0E1B2E"),
      nodes: [
        text("eyebrow", "Eyebrow", "CLASS OF 2026", { x: 150, y: 180, w: 1200, h: 60 }, { family: "Inter", weight: 700, size: 40, letterSpacing: 10, color: "#E9C46A", align: "center", maxChars: 24 }),
        photo("photo", "Graduate photo", { x: 400, y: 320, w: 700, h: 900 }, "arch"),
        text("title", "Title", "Graduation party", { x: 150, y: 1290, w: 1200, h: 150 }, { family: "DM Serif Display", size: 120, color: "#FFFFFF", align: "center", maxChars: 30 }),
        text("name", "Name", "Join us to celebrate Aarav", { x: 150, y: 1460, w: 1200, h: 70 }, { family: "Poppins", weight: 500, size: 48, color: "#D8DEE9", align: "center", maxChars: 40 }),
        rect("divider", "Divider", { x: 700, y: 1580, w: 100, h: 4 }, solid("#E9C46A")),
        text("details", "Details", "Sunday, 14 June · 6 PM\nThe Garden Hall", { x: 150, y: 1630, w: 1200, h: 150 }, { family: "Inter", size: 40, lineHeight: 1.5, color: "#D8DEE9", align: "center", maxChars: 70 }),
      ],
    }),
    template({
      id: "invite-baby-shower",
      photos: ["baby-toys"],
      title: "Baby Shower",
      format: "invitation",
      category: "invitations",
      tags: ["baby shower", "soft", "pastel", "celebration"],
      background: linear(180, "#EAF4F4", "#FDF1E7"),
      nodes: [
        text("title", "Title", "Oh baby!", { x: 150, y: 170, w: 1200, h: 220 }, { family: "Pacifico", size: 150, color: "#5C8D89", align: "center", maxChars: 20 }),
        ellipse("ring", "Photo ring", { x: 430, y: 450, w: 640, h: 640 }, solid("#FFFFFF")),
        photo("photo", "Photo", { x: 450, y: 470, w: 600, h: 600 }, "ellipse"),
        text("name", "Name", "Baby shower for Meera", { x: 150, y: 1170, w: 1200, h: 110 }, { family: "Playfair Display", weight: 700, size: 80, color: "#3D5A58", align: "center", maxChars: 40 }),
        text("details", "Details", "Saturday, 20 July · 4 PM\n24 Lake View Road", { x: 150, y: 1320, w: 1200, h: 150 }, { family: "Inter", size: 44, lineHeight: 1.5, color: "#5C6B6A", align: "center", maxChars: 70 }),
        text("rsvp", "RSVP", "RSVP by 10 July", { x: 150, y: 1540, w: 1200, h: 56 }, { family: "Inter", weight: 600, size: 36, color: "#C98A5A", align: "center", maxChars: 30 }),
      ],
    }),

    // ── Presentation (1920 × 1080) ───────────────────────────────────────────
    template({
      id: "slides-quarterly-review",
      photos: ["team-office"],
      title: "Quarterly Review",
      format: "presentation",
      category: "presentations",
      tags: ["slides", "title slide", "business", "team"],
      background: solid("#F7F5F0"),
      nodes: [
        photo("photo", "Team photo", { x: 1020, y: 0, w: 900, h: 1080 }),
        rect("accent", "Accent line", { x: 120, y: 300, w: 96, h: 8 }, solid("#1F6F5C")),
        text("eyebrow", "Eyebrow", "QUARTERLY REVIEW", { x: 120, y: 330, w: 800, h: 50 }, { family: "Inter", weight: 600, size: 30, letterSpacing: 5, color: "#5B6B66", maxChars: 40 }),
        text("headline", "Headline", "Where we are and where we go next", { x: 120, y: 400, w: 820, h: 340 }, { family: "DM Serif Display", size: 96, lineHeight: 1.05, color: "#1B1F1E", maxChars: 70 }),
        text("subtitle", "Subtitle", "Team update for October", { x: 120, y: 780, w: 800, h: 50 }, { family: "Inter", size: 34, color: "#4A5552", maxChars: 50 }),
        text("presenter", "Presenter", "Presented by your name", { x: 120, y: 960, w: 800, h: 44 }, { family: "Inter", weight: 500, size: 26, color: "#1F6F5C", maxChars: 50 }),
      ],
    }),
    template({
      id: "slides-next-chapter",
      photos: ["mountain-lake"],
      title: "The Next Chapter",
      format: "presentation",
      category: "presentations",
      tags: ["slides", "keynote", "dark", "strategy"],
      background: solid("#0E0F11"),
      nodes: [
        photo("photo", "Background photo", { x: 0, y: 0, w: 1920, h: 1080 }),
        rect("shade", "Shade", { x: 0, y: 0, w: 1920, h: 1080 }, linear(90, "#000000E6", "#00000033")),
        text("title", "Title", "THE NEXT CHAPTER", { x: 140, y: 380, w: 1100, h: 220 }, { family: "Bebas Neue", size: 200, lineHeight: 0.95, color: "#FFFFFF", maxChars: 30 }),
        text("subtitle", "Subtitle", "Strategy for the year ahead", { x: 150, y: 620, w: 1000, h: 60 }, { family: "Montserrat", weight: 600, size: 44, color: "#E5E7EB", maxChars: 50 }),
        text("footer", "Footer", "COMPANY ALL-HANDS", { x: 150, y: 940, w: 800, h: 44 }, { family: "Inter", weight: 500, size: 28, letterSpacing: 3, color: "#9CA3AF", maxChars: 40 }),
      ],
    }),
    template({
      id: "slides-agenda",
      title: "Agenda",
      format: "presentation",
      category: "presentations",
      tags: ["slides", "agenda", "meeting", "navy"],
      background: solid("#FFFFFF"),
      nodes: [
        rect("band", "Side band", { x: 0, y: 0, w: 560, h: 1080 }, solid("#1E3A5F")),
        text("title", "Title", "Agenda", { x: 100, y: 120, w: 400, h: 140 }, { family: "Playfair Display", weight: 700, size: 110, color: "#FFFFFF", maxChars: 20 }),
        text("note", "Note", "Today's session", { x: 100, y: 280, w: 400, h: 50 }, { family: "Inter", size: 32, color: "#C7D2E0", maxChars: 40 }),
        ...["Where we are", "What we learned", "What comes next", "Questions"].flatMap((label, i) => {
          const y = 190 + i * 200;
          const n = String(i + 1).padStart(2, "0");
          return [
            text(`num-${n}`, `Number ${n}`, n, { x: 680, y, w: 160, h: 110 }, { family: "Archivo Black", size: 80, color: "#1E3A5F", maxChars: 3 }),
            text(`item-${n}`, `Item ${n}`, label, { x: 860, y: y + 20, w: 940, h: 80 }, { family: "Montserrat", weight: 600, size: 56, color: "#1B1F24", maxChars: 40 }),
            rect(`rule-${n}`, `Rule ${n}`, { x: 680, y: y + 150, w: 1120, h: 2 }, solid("#E2E8F0")),
          ];
        }),
      ],
    }),
    template({
      id: "slides-metrics",
      title: "Key Numbers",
      format: "presentation",
      category: "presentations",
      tags: ["slides", "metrics", "stats", "dark"],
      background: solid("#11161C"),
      nodes: [
        rect("accent", "Accent line", { x: 120, y: 130, w: 96, h: 6 }, solid("#E9B44C")),
        text("eyebrow", "Eyebrow", "QUARTER RESULTS", { x: 120, y: 155, w: 900, h: 44 }, { family: "Inter", weight: 600, size: 28, letterSpacing: 5, color: "#9CA3AF", maxChars: 36 }),
        text("title", "Title", "How the release landed", { x: 120, y: 210, w: 1400, h: 110 }, { family: "DM Serif Display", size: 88, color: "#FFFFFF", maxChars: 48 }),
        ...[
          { stat: "48%", label: "Faster load time across pages" },
          { stat: "2.4x", label: "More templates opened weekly" },
          { stat: "99.9%", label: "Uptime through launch month" },
        ].flatMap((m, i) => {
          const x = 120 + i * 570;
          return [
            rect(`card-${i}`, `Card ${i + 1}`, { x, y: 400, w: 520, h: 480 }, solid("#1A222B"), { radius: 24 }),
            text(`stat-${i}`, `Stat ${i + 1}`, m.stat, { x: x + 48, y: 470, w: 424, h: 170 }, { family: "Bebas Neue", size: 164, color: "#E9B44C", maxChars: 10 }),
            rect(`rule-${i}`, `Rule ${i + 1}`, { x: x + 48, y: 660, w: 80, h: 4 }, solid("#334155")),
            text(`label-${i}`, `Label ${i + 1}`, m.label, { x: x + 48, y: 700, w: 424, h: 120 }, { family: "Inter", weight: 500, size: 34, lineHeight: 1.3, color: "#E2E8F0", maxChars: 60 }),
          ];
        }),
      ],
    }),
    template({
      id: "slides-product-feature",
      photos: ["modern-building"],
      title: "Architecture Brief",
      format: "presentation",
      category: "presentations",
      tags: ["slides", "architecture", "editorial", "split"],
      background: solid("#F6F4EF"),
      nodes: [
        photo("photo", "Building photo", { x: 960, y: 80, w: 860, h: 920 }, "rect", 24),
        text("eyebrow", "Eyebrow", "CASE STUDY · SECTION 02", { x: 120, y: 200, w: 760, h: 40 }, { family: "Inter", weight: 600, size: 26, letterSpacing: 4, color: "#73706B", maxChars: 36 }),
        text("title", "Title", "Built with light and timber", { x: 120, y: 270, w: 760, h: 240 }, { family: "Space Grotesk", weight: 700, size: 84, lineHeight: 1.05, color: "#191918", maxChars: 56 }),
        text("body", "Body", "Daylight enters through high clerestory openings, cutting artificial lighting needs in half across work hours.", { x: 120, y: 560, w: 740, h: 200 }, { family: "Lora", size: 34, lineHeight: 1.45, color: "#44423E", maxChars: 150 }),
        text("caption", "Caption", "North wing courtyard · May completion", { x: 120, y: 920, w: 740, h: 40 }, { family: "Inter", weight: 500, size: 26, color: "#73706B", maxChars: 50 }),
      ],
    }),
    template({
      id: "slides-team-quote",
      photos: ["presenter"],
      title: "Team Spotlight",
      format: "presentation",
      category: "presentations",
      tags: ["slides", "quote", "team", "portrait"],
      background: solid("#EFEAE0"),
      nodes: [
        photo("photo", "Portrait", { x: 160, y: 140, w: 620, h: 800 }, "arch"),
        text("mark", "Quote mark", "“", { x: 880, y: 190, w: 120, h: 120 }, { family: "DM Serif Display", size: 150, color: RUST, maxChars: 2 }),
        text("quote", "Quote", "Simple tools hold together best when the people who build them use them every day.", { x: 880, y: 310, w: 880, h: 340 }, { family: "Playfair Display", weight: 700, size: 64, lineHeight: 1.2, color: "#1F1B18", maxChars: 110 }),
        rect("rule", "Rule", { x: 880, y: 700, w: 84, h: 5 }, solid(RUST)),
        text("author", "Author", "Rohan Mehta", { x: 880, y: 730, w: 840, h: 50 }, { family: "Poppins", weight: 600, size: 36, color: "#1F1B18", maxChars: 40 }),
        text("role", "Role", "Lead Product Engineer", { x: 880, y: 785, w: 840, h: 44 }, { family: "Inter", size: 28, color: "#6B6259", maxChars: 48 }),
      ],
    }),

    // ── YouTube channel banner (2560 × 1440; text inside the 1546 × 423 centre every device shows) ──
    template({
      id: "banner-yt-studio-notes",
      photos: ["podcast-mic"],
      title: "Studio Notes",
      format: "yt-banner",
      category: "banners",
      tags: ["youtube", "podcast", "channel art", "dark"],
      background: linear(90, "#101418", "#1F2A30"),
      nodes: [
        photo("photo", "Microphone photo", { x: 0, y: 0, w: 960, h: 1440 }),
        rect("fade", "Fade", { x: 560, y: 0, w: 400, h: 1440 }, linear(90, "#10141800", "#101418")),
        rect("accent", "Accent line", { x: 990, y: 530, w: 120, h: 8 }, solid("#E9B44C")),
        text("name", "Channel name", "Studio Notes", { x: 980, y: 560, w: 1060, h: 200 }, { family: "DM Serif Display", size: 160, color: "#F5F1E8", maxChars: 30 }),
        text("tagline", "Tagline", "New episodes every Tuesday", { x: 990, y: 780, w: 1050, h: 70 }, { family: "Inter", weight: 500, size: 54, color: "#A7B4BA", maxChars: 50 }),
      ],
    }),
    template({
      id: "banner-yt-wander-weekly",
      photos: ["road-trip"],
      title: "Wander Weekly",
      format: "yt-banner",
      category: "banners",
      tags: ["youtube", "travel", "channel art", "road trip"],
      background: solid("#000000"),
      nodes: [
        photo("photo", "Travel photo", { x: 0, y: 0, w: 2560, h: 1440 }),
        rect("shade", "Shade", { x: 0, y: 0, w: 2560, h: 1440 }, solid("#00000059")),
        text("title", "Channel name", "WANDER WEEKLY", { x: 530, y: 560, w: 1500, h: 230 }, { family: "Bebas Neue", size: 230, color: "#FFFFFF", align: "center", maxChars: 24 }),
        text("tagline", "Tagline", "Travel films from slow places", { x: 530, y: 800, w: 1500, h: 80 }, { family: "Montserrat", weight: 600, size: 58, color: "#F3F4F6", align: "center", maxChars: 50 }),
      ],
    }),
    template({
      id: "banner-yt-sunday-kitchen",
      photos: ["pasta-bowl", "vegetables"],
      title: "Sunday Kitchen",
      format: "yt-banner",
      category: "banners",
      tags: ["youtube", "cooking", "channel art", "warm"],
      background: solid("#FFF4E0"),
      nodes: [
        photo("left", "Dish photo", { x: 120, y: 420, w: 600, h: 600 }, "ellipse"),
        photo("right", "Ingredients photo", { x: 1840, y: 420, w: 600, h: 600 }, "ellipse"),
        text("title", "Channel name", "Sunday Kitchen", { x: 760, y: 560, w: 1040, h: 190 }, { family: "Playfair Display", weight: 800, size: 140, color: "#2A1E14", align: "center", maxChars: 30 }),
        text("tagline", "Tagline", "Easy recipes every weekend", { x: 760, y: 770, w: 1040, h: 70 }, { family: "Inter", weight: 600, size: 52, color: "#E0602F", align: "center", maxChars: 50 }),
      ],
    }),
    template({
      id: "banner-yt-desk-builds",
      photos: ["modern-building"],
      title: "Desk Builds",
      format: "yt-banner",
      category: "banners",
      tags: ["youtube", "setup", "channel art", "minimal"],
      background: solid("#0F1115"),
      nodes: [
        photo("photo", "Background photo", { x: 0, y: 0, w: 2560, h: 1440 }),
        rect("shade", "Shade", { x: 0, y: 0, w: 2560, h: 1440 }, solid("#0F111599")),
        rect("rule", "Rule", { x: 1180, y: 530, w: 200, h: 8 }, solid("#F59E0B")),
        text("title", "Channel name", "DESK BUILDS", { x: 580, y: 560, w: 1400, h: 180 }, { family: "Space Grotesk", weight: 700, size: 152, letterSpacing: 6, color: "#FFFFFF", align: "center", maxChars: 24 }),
        text("tagline", "Tagline", "Clean setups, tools and small workshops", { x: 580, y: 760, w: 1400, h: 70 }, { family: "Inter", weight: 500, size: 50, color: "#E5E7EB", align: "center", maxChars: 50 }),
      ],
    }),
    template({
      id: "banner-yt-field-notes",
      photos: ["arch-window", "sunrise-mountains"],
      title: "Field Notes",
      format: "yt-banner",
      category: "banners",
      tags: ["youtube", "essays", "channel art", "editorial"],
      background: solid("#F5EFE6"),
      nodes: [
        photo("left", "Left photo", { x: 0, y: 0, w: 480, h: 1440 }),
        photo("right", "Right photo", { x: 2080, y: 0, w: 480, h: 1440 }),
        text("title", "Channel name", "Field Notes", { x: 640, y: 560, w: 1280, h: 180 }, { family: "DM Serif Display", size: 164, color: "#231F1A", align: "center", maxChars: 24 }),
        text("tagline", "Tagline", "Essays on cities, buildings and walks", { x: 640, y: 770, w: 1280, h: 70 }, { family: "Inter", weight: 500, size: 48, color: "#6B5E52", align: "center", maxChars: 50 }),
      ],
    }),
    template({
      id: "banner-yt-home-roast",
      photos: ["latte-art"],
      title: "Home Roast",
      format: "yt-banner",
      category: "banners",
      tags: ["youtube", "coffee", "channel art", "warm"],
      background: solid("#1A130F"),
      nodes: [
        photo("photo", "Coffee photo", { x: 0, y: 0, w: 940, h: 1440 }),
        rect("fade", "Fade", { x: 540, y: 0, w: 400, h: 1440 }, linear(90, "#1A130F00", "#1A130F")),
        text("title", "Channel name", "Home Roast", { x: 980, y: 550, w: 1020, h: 185 }, { family: "Abril Fatface", size: 152, color: "#F8F1E7", maxChars: 24 }),
        text("tagline", "Tagline", "Pour-over guides every Friday", { x: 985, y: 760, w: 1015, h: 70 }, { family: "Poppins", weight: 500, size: 48, color: "#D6B79A", maxChars: 48 }),
      ],
    }),

    // ── LinkedIn banner (1584 × 396; the profile photo covers the lower left, so text sits right) ──
    template({
      id: "banner-li-product-help",
      title: "Product Help",
      format: "linkedin-banner",
      category: "banners",
      tags: ["linkedin", "consultant", "profile", "blue"],
      background: solid("#0B3B5B"),
      nodes: [
        ellipse("circle", "Circle", { x: -120, y: -160, w: 520, h: 520, opacity: 0.15 }, solid("#5FB3D9")),
        text("headline", "Headline", "Helping small teams ship better products", { x: 620, y: 110, w: 900, h: 120 }, { family: "Montserrat", weight: 700, size: 50, lineHeight: 1.1, color: "#FFFFFF", maxChars: 60 }),
        text("services", "Services", "Product design · Research · Workshops", { x: 620, y: 250, w: 900, h: 44 }, { family: "Inter", weight: 500, size: 28, color: "#BFDCEB", maxChars: 60 }),
      ],
    }),
    template({
      id: "banner-li-portraits",
      photos: ["forest-trail"],
      title: "Portraits and Events",
      format: "linkedin-banner",
      category: "banners",
      tags: ["linkedin", "photographer", "profile", "nature"],
      background: solid("#000000"),
      nodes: [
        photo("photo", "Background photo", { x: 0, y: 0, w: 1584, h: 396 }),
        rect("shade", "Shade", { x: 600, y: 0, w: 984, h: 396 }, linear(90, "#00000000", "#000000B3")),
        text("headline", "Headline", "Portraits, weddings and events", { x: 700, y: 120, w: 820, h: 80 }, { family: "Playfair Display", weight: 700, size: 56, color: "#FFFFFF", align: "right", maxChars: 50 }),
        text("note", "Note", "Booking for next season", { x: 700, y: 220, w: 820, h: 44 }, { family: "Inter", weight: 500, size: 30, color: "#E5E7EB", align: "right", maxChars: 40 }),
      ],
    }),
    template({
      id: "banner-li-essays",
      title: "Essays",
      format: "linkedin-banner",
      category: "banners",
      tags: ["linkedin", "writer", "profile", "neutral"],
      background: solid("#F4F1EC"),
      nodes: [
        rect("edge", "Edge", { x: 0, y: 0, w: 24, h: 396 }, solid(RUST)),
        rect("accent", "Accent line", { x: 620, y: 110, w: 80, h: 6 }, solid(RUST)),
        text("headline", "Headline", "Writing about design systems and accessibility", { x: 620, y: 140, w: 900, h: 130 }, { family: "DM Serif Display", size: 52, lineHeight: 1.1, color: "#1E1B18", maxChars: 70 }),
        text("note", "Note", "A new essay every month", { x: 620, y: 290, w: 900, h: 40 }, { family: "Inter", weight: 500, size: 26, color: "#6B6259", maxChars: 40 }),
      ],
    }),
    template({
      id: "banner-li-architecture",
      photos: ["arch-window"],
      title: "Calm Buildings",
      format: "linkedin-banner",
      category: "banners",
      tags: ["linkedin", "architecture", "profile", "warm"],
      background: solid("#FAF7F2"),
      nodes: [
        photo("photo", "Architecture photo", { x: 1120, y: 0, w: 464, h: 396 }),
        text("headline", "Headline", "Designing calm public spaces", { x: 540, y: 120, w: 540, h: 115 }, { family: "Playfair Display", weight: 700, size: 50, lineHeight: 1.1, color: "#1E1B18", maxChars: 48 }),
        text("note", "Note", "Architecture · Civic studios · Urban parks", { x: 540, y: 255, w: 540, h: 40 }, { family: "Inter", weight: 500, size: 24, color: "#6B6259", maxChars: 54 }),
      ],
    }),
    template({
      id: "banner-li-engineering",
      title: "Systems Builder",
      format: "linkedin-banner",
      category: "banners",
      tags: ["linkedin", "engineering", "profile", "green"],
      background: solid("#0E2F26"),
      nodes: [
        rect("stripe-1", "Stripe 1", { x: 1360, y: 0, w: 224, h: 396 }, solid("#144236")),
        text("headline", "Headline", "Building fast tools for careful teams", { x: 580, y: 110, w: 920, h: 120 }, { family: "Space Grotesk", weight: 700, size: 52, lineHeight: 1.1, color: "#F3F7F5", maxChars: 54 }),
        text("note", "Note", "Backend systems · Developer tools · Notes", { x: 580, y: 250, w: 920, h: 42 }, { family: "Inter", weight: 500, size: 26, color: "#A7C7BD", maxChars: 54 }),
      ],
    }),
    template({
      id: "banner-li-workshops",
      photos: ["speaker"],
      title: "Team Workshops",
      format: "linkedin-banner",
      category: "banners",
      tags: ["linkedin", "workshops", "coaching", "profile"],
      background: solid("#EFECE6"),
      nodes: [
        photo("photo", "Portrait", { x: 1220, y: 0, w: 364, h: 396 }),
        rect("bar", "Bar", { x: 540, y: 100, w: 68, h: 6 }, solid("#1D1D1F")),
        text("headline", "Headline", "Practical workshops for growing product teams", { x: 540, y: 125, w: 640, h: 120 }, { family: "Montserrat", weight: 700, size: 44, lineHeight: 1.15, color: "#1D1D1F", maxChars: 60 }),
        text("note", "Note", "Facilitated sprints · Team clinics", { x: 540, y: 265, w: 640, h: 40 }, { family: "Inter", weight: 500, size: 24, color: "#5F5B55", maxChars: 48 }),
      ],
    }),

    // ── X header (1500 × 500; the profile photo covers the lower left) ──────
    template({
      id: "banner-x-coast",
      photos: ["ocean-waves"],
      title: "Notes from the Coast",
      format: "x-header",
      category: "banners",
      tags: ["x", "twitter", "header", "ocean"],
      background: solid("#000000"),
      nodes: [
        photo("photo", "Background photo", { x: 0, y: 0, w: 1500, h: 500 }),
        rect("shade", "Shade", { x: 0, y: 0, w: 1500, h: 500 }, solid("#0000004D")),
        text("title", "Title", "Notes from the coast", { x: 520, y: 170, w: 900, h: 100 }, { family: "Playfair Display", weight: 700, size: 72, color: "#FFFFFF", align: "right", maxChars: 40 }),
        text("note", "Note", "Photos and short stories", { x: 520, y: 280, w: 900, h: 44 }, { family: "Inter", weight: 500, size: 30, color: "#F3F4F6", align: "right", maxChars: 40 }),
      ],
    }),
    template({
      id: "banner-x-make-daily",
      title: "Make Small Things",
      format: "x-header",
      category: "banners",
      tags: ["x", "twitter", "header", "bold", "yellow"],
      background: solid("#FFD23F"),
      nodes: [
        rect("bar", "Bar", { x: 480, y: 96, w: 120, h: 10 }, solid("#111111")),
        text("title", "Title", "MAKE SMALL THINGS DAILY", { x: 480, y: 120, w: 960, h: 200 }, { family: "Archivo Black", size: 84, lineHeight: 1, color: "#111111", maxChars: 40 }),
        text("note", "Note", "Sketches, side projects and notes", { x: 480, y: 340, w: 960, h: 48 }, { family: "Inter", weight: 600, size: 32, color: "#111111", maxChars: 50 }),
      ],
    }),
    template({
      id: "banner-x-book-a-week",
      photos: ["books"],
      title: "One Book a Week",
      format: "x-header",
      category: "banners",
      tags: ["x", "twitter", "header", "books", "dark"],
      background: solid("#1E1B18"),
      nodes: [
        photo("photo", "Books photo", { x: 1000, y: 0, w: 500, h: 500 }),
        text("title", "Title", "One book a week", { x: 440, y: 170, w: 520, h: 100 }, { family: "DM Serif Display", size: 64, color: "#F4F1EC", maxChars: 30 }),
        text("note", "Note", "Short reviews every Sunday", { x: 440, y: 280, w: 520, h: 44 }, { family: "Inter", size: 28, color: "#BDB5AA", maxChars: 40 }),
      ],
    }),
    template({
      id: "banner-x-morning-light",
      photos: ["sunrise-mountains"],
      title: "Morning Light",
      format: "x-header",
      category: "banners",
      tags: ["x", "twitter", "header", "mountains", "travel"],
      background: solid("#0E141B"),
      nodes: [
        photo("photo", "Mountains photo", { x: 0, y: 0, w: 1500, h: 500 }),
        rect("shade", "Shade", { x: 0, y: 0, w: 1500, h: 500 }, linear(90, "#0000001A", "#000000A6")),
        text("title", "Title", "Morning light", { x: 480, y: 155, w: 940, h: 110 }, { family: "Lora", weight: 700, size: 78, color: "#FFFFFF", align: "right", maxChars: 30 }),
        text("note", "Note", "Mountains, trails and quiet towns", { x: 480, y: 280, w: 940, h: 46 }, { family: "Inter", weight: 500, size: 30, color: "#E5E7EB", align: "right", maxChars: 44 }),
      ],
    }),
    template({
      id: "banner-x-open-studio",
      title: "Open Studio Notes",
      format: "x-header",
      category: "banners",
      tags: ["x", "twitter", "header", "minimal", "studio"],
      background: solid("#F9F8F6"),
      nodes: [
        rect("rule", "Rule", { x: 480, y: 130, w: 96, h: 8 }, solid("#161616")),
        text("title", "Title", "OPEN STUDIO NOTES", { x: 480, y: 155, w: 940, h: 130 }, { family: "Bebas Neue", size: 112, color: "#161616", maxChars: 28 }),
        text("note", "Note", "Making small software tools in public", { x: 480, y: 295, w: 940, h: 48 }, { family: "Inter", weight: 500, size: 32, color: "#57534E", maxChars: 50 }),
      ],
    }),
    template({
      id: "banner-x-roast-log",
      photos: ["cafe-interior"],
      title: "Roast Log",
      format: "x-header",
      category: "banners",
      tags: ["x", "twitter", "header", "coffee", "warm"],
      background: solid("#1A1512"),
      nodes: [
        photo("photo", "Cafe photo", { x: 980, y: 0, w: 520, h: 500 }),
        rect("fade", "Fade", { x: 980, y: 0, w: 220, h: 500 }, linear(90, "#1A1512", "#1A151200")),
        text("title", "Title", "Roast log", { x: 440, y: 155, w: 500, h: 100 }, { family: "Abril Fatface", size: 74, color: "#F5EDE4", maxChars: 24 }),
        text("note", "Note", "Small batches and brewing notes", { x: 440, y: 270, w: 500, h: 48 }, { family: "Poppins", weight: 500, size: 28, color: "#CBB8A6", maxChars: 44 }),
      ],
    }),

    // ── Facebook cover (1640 × 624; the profile photo covers the lower left on computers) ──
    template({
      id: "banner-fb-corner-cafe",
      photos: ["cafe-interior"],
      title: "Corner Cafe",
      format: "fb-cover",
      category: "banners",
      tags: ["facebook", "cafe", "cover", "business"],
      background: solid("#F6EFE6"),
      nodes: [
        photo("photo", "Cafe photo", { x: 900, y: 0, w: 740, h: 624 }),
        rect("accent", "Accent line", { x: 80, y: 120, w: 90, h: 8 }, solid(RUST)),
        text("name", "Name", "The Corner Cafe", { x: 80, y: 150, w: 760, h: 120 }, { family: "Playfair Display", weight: 800, size: 92, color: "#2A1E14", maxChars: 30 }),
        text("hours", "Hours", "Open 8 to 8, every day", { x: 80, y: 290, w: 760, h: 56 }, { family: "Inter", weight: 600, size: 40, color: "#7A5C45", maxChars: 40 }),
      ],
    }),
    template({
      id: "banner-fb-run-club",
      photos: ["workout"],
      title: "Sunday Run Club",
      format: "fb-cover",
      category: "banners",
      tags: ["facebook", "fitness", "cover", "community"],
      background: solid("#000000"),
      nodes: [
        photo("photo", "Background photo", { x: 0, y: 0, w: 1640, h: 624 }),
        rect("shade", "Shade", { x: 0, y: 0, w: 1640, h: 624 }, linear(90, "#00000000", "#000000CC")),
        text("title", "Title", "SUNDAY RUN CLUB", { x: 800, y: 180, w: 780, h: 150 }, { family: "Bebas Neue", size: 150, color: "#FFFFFF", align: "right", maxChars: 30 }),
        text("details", "Details", "Meet at the park gate, 6:30 AM", { x: 800, y: 340, w: 780, h: 56 }, { family: "Montserrat", weight: 600, size: 38, color: "#F3F4F6", align: "right", maxChars: 50 }),
      ],
    }),
    template({
      id: "banner-fb-florist",
      photos: ["flowers-vase", "plants"],
      title: "Fresh Flowers",
      format: "fb-cover",
      category: "banners",
      tags: ["facebook", "florist", "cover", "pink"],
      background: solid("#F7E1DC"),
      nodes: [
        photo("left", "Flowers photo", { x: 1080, y: 40, w: 260, h: 544 }, "rect", 24),
        photo("right", "Plants photo", { x: 1360, y: 40, w: 240, h: 544 }, "rect", 24),
        text("title", "Title", "Fresh flowers, delivered", { x: 80, y: 160, w: 940, h: 120 }, { family: "DM Serif Display", size: 86, color: "#5A2A27", maxChars: 40 }),
        text("note", "Note", "Bouquets for birthdays, weddings and Sundays", { x: 80, y: 300, w: 940, h: 56 }, { family: "Inter", weight: 500, size: 36, color: "#8C5A55", maxChars: 60 }),
      ],
    }),
    template({
      id: "banner-fb-pottery",
      photos: ["tea-cup", "coffee-cup"],
      title: "Clay Workshop",
      format: "fb-cover",
      category: "banners",
      tags: ["facebook", "pottery", "craft", "cover"],
      background: solid("#EDE3D8"),
      nodes: [
        photo("left", "Cups photo", { x: 960, y: 48, w: 290, h: 528 }, "rect", 20),
        photo("right", "Pottery photo", { x: 1280, y: 48, w: 290, h: 528 }, "rect", 20),
        text("title", "Title", "Clay & Kiln Studio", { x: 80, y: 140, w: 820, h: 120 }, { family: "Playfair Display", weight: 800, size: 86, color: "#2F241D", maxChars: 30 }),
        text("note", "Note", "Wheel classes and weekend firing", { x: 80, y: 275, w: 820, h: 56 }, { family: "Inter", weight: 500, size: 36, color: "#6F5A4D", maxChars: 48 }),
      ],
    }),
    template({
      id: "banner-fb-alpine-club",
      photos: ["snowy-peaks"],
      title: "Alpine Trail Club",
      format: "fb-cover",
      category: "banners",
      tags: ["facebook", "hiking", "mountains", "cover"],
      background: solid("#0D151D"),
      nodes: [
        photo("photo", "Mountain photo", { x: 0, y: 0, w: 1640, h: 624 }),
        rect("shade", "Shade", { x: 0, y: 0, w: 1640, h: 624 }, linear(90, "#00000014", "#000000BD")),
        text("title", "Title", "ALPINE TRAIL CLUB", { x: 760, y: 170, w: 800, h: 150 }, { family: "Oswald", weight: 700, size: 112, color: "#FFFFFF", align: "right", maxChars: 28 }),
        text("note", "Note", "Group hikes every second Sunday", { x: 760, y: 335, w: 800, h: 56 }, { family: "Inter", weight: 500, size: 36, color: "#E2E8F0", align: "right", maxChars: 48 }),
      ],
    }),
    template({
      id: "banner-fb-bookshop",
      photos: ["books"],
      title: "Quiet Pages",
      format: "fb-cover",
      category: "banners",
      tags: ["facebook", "books", "bookshop", "cover"],
      background: solid("#132238"),
      nodes: [
        photo("photo", "Book photo", { x: 1120, y: 52, w: 440, h: 520 }, "rect", 16),
        rect("accent", "Accent line", { x: 80, y: 120, w: 96, h: 6 }, solid("#E9C46A")),
        text("title", "Title", "Quiet Pages Bookshop", { x: 80, y: 150, w: 980, h: 120 }, { family: "DM Serif Display", size: 84, color: "#F8FAFC", maxChars: 34 }),
        text("note", "Note", "Independent books, evening readings and tea", { x: 80, y: 285, w: 980, h: 56 }, { family: "Inter", weight: 500, size: 36, color: "#CBD5E1", maxChars: 56 }),
      ],
    }),

    // ── Vertical video (1080 × 1920) ─────────────────────────────────────────
    videoTemplate({
      id: "video-coffee-reel",
      title: "Coffee Morning Reel",
      format: "video-vertical",
      category: "menus",
      tags: ["coffee", "cafe", "reel", "morning"],
      sfx: [
        { id: "sfx-1", preset: "whoosh", name: "Whoosh", timeMs: 0, volume: 0.7 },
        { id: "sfx-2", preset: "pop", name: "Pop", timeMs: 2500, volume: 0.75 },
        { id: "sfx-3", preset: "sparkle", name: "Sparkle", timeMs: 5500, volume: 0.7 },
      ],
      layers: {
        "s1-photo": { camera: { kind: "zoom-in", amount: 0.15 } },
        "s1-title": { animation: { in: { kind: "typewriter", durationMs: 900, delayMs: 200 }, out: { kind: "none", durationMs: 0, delayMs: 0 } } },
        "s1-sticker": { animation: { in: { kind: "pop", durationMs: 400, delayMs: 400 }, out: { kind: "none", durationMs: 0, delayMs: 0 }, loop: "float" } },
        "s2-photo": { camera: { kind: "pan-right", amount: 0.15 } },
        "s2-note": { animation: { in: { kind: "slide-up", durationMs: 500, delayMs: 150 }, out: { kind: "none", durationMs: 0, delayMs: 0 } } },
        "s3-title": { animation: { in: { kind: "zoom-in", durationMs: 500, delayMs: 100 }, out: { kind: "none", durationMs: 0, delayMs: 0 } } },
      },
      scenes: [
        {
          id: "s1",
          name: "Pour",
          durationMs: 2500,
          enter: { kind: "fade", durationMs: 350 },
          background: solid("#F6EFE4"),
          photos: { "s1-photo": "coffee-cup" },
          nodes: [
            text("s1-eyebrow", "Eyebrow", "DAILY ROAST", { x: 120, y: 180, w: 840, h: 50 }, { family: "Inter", weight: 700, size: 30, letterSpacing: 8, color: "#9C522B", align: "center", maxChars: 24 }),
            text("s1-title", "Headline", "MORNING POUR", { x: 80, y: 260, w: 920, h: 140 }, { family: "DM Serif Display", size: 110, color: "#2D221B", align: "center", maxChars: 24 }),
            photo("s1-photo", "Coffee photo", { x: 160, y: 470, w: 760, h: 1080 }, "arch"),
            sticker("s1-sticker", "Coffee cup", "coffee-cup", { x: 760, y: 1420, w: 200, h: 200 }),
          ],
        },
        {
          id: "s2",
          name: "Notes",
          durationMs: 3000,
          enter: { kind: "slide", direction: "left", durationMs: 400 },
          background: solid("#EFE5D8"),
          photos: { "s2-photo": "latte-art" },
          nodes: [
            photo("s2-photo", "Latte photo", { x: 100, y: 200, w: 880, h: 1080 }, "rect", 28),
            text("s2-note", "Description", "Fresh beans, oat milk, slow rhythm.", { x: 100, y: 1360, w: 880, h: 220 }, { family: "Playfair Display", weight: 700, size: 72, lineHeight: 1.15, color: "#2D221B", align: "center", maxChars: 64 }),
          ],
        },
        {
          id: "s3",
          name: "Visit",
          durationMs: 3000,
          enter: { kind: "fade", durationMs: 400 },
          background: solid("#1C1613"),
          fx: fx("glow", 0.35, 0.4, "#F6C992"),
          nodes: [
            text("s3-title", "Headline", "OPEN DAILY\n7 AM TO 4 PM", { x: 100, y: 740, w: 880, h: 280 }, { family: "Bebas Neue", size: 130, lineHeight: 1.05, color: "#F6EFE4", align: "center", maxChars: 36 }),
            text("s3-sub", "Address", "Corner Roast House · 14 Market St", { x: 100, y: 1060, w: 880, h: 60 }, { family: "Inter", weight: 500, size: 34, color: "#D6B79A", align: "center", maxChars: 48 }),
          ],
        },
      ],
    }),

    videoTemplate({
      id: "video-drop-launch",
      title: "Weekend Drop",
      format: "video-vertical",
      category: "sales",
      tags: ["drop", "sneakers", "streetwear", "sale"],
      sfx: [
        { id: "sfx-1", preset: "impact", name: "Impact", timeMs: 0, volume: 0.8 },
        { id: "sfx-2", preset: "whoosh", name: "Whoosh", timeMs: 2500, volume: 0.7 },
        { id: "sfx-3", preset: "chime", name: "Chime", timeMs: 5500, volume: 0.75 },
      ],
      layers: {
        "s1-photo": { camera: { kind: "pan-up", amount: 0.15 } },
        "s1-title": { animation: { in: { kind: "pop", durationMs: 450, delayMs: 100 }, out: { kind: "none", durationMs: 0, delayMs: 0 } } },
        "s1-star": { animation: { in: { kind: "fade", durationMs: 300, delayMs: 250 }, out: { kind: "none", durationMs: 0, delayMs: 0 }, loop: "spin" } },
        "s2-photo": { camera: { kind: "zoom-out", amount: 0.15 } },
        "s3-cta": { animation: { in: { kind: "bounce", durationMs: 550, delayMs: 150 }, out: { kind: "none", durationMs: 0, delayMs: 0 } } },
      },
      scenes: [
        {
          id: "s1",
          name: "Teaser",
          durationMs: 2500,
          enter: { kind: "fade", durationMs: 300 },
          background: solid("#0F0F12"),
          photos: { "s1-photo": "sneakers" },
          nodes: [
            photo("s1-photo", "Product photo", { x: 0, y: 0, w: 1080, h: 1920 }),
            rect("s1-shade", "Shade", { x: 0, y: 1120, w: 1080, h: 800 }, linear(180, "#00000000", "#000000DD")),
            text("s1-title", "Headline", "NEW DROP", { x: 80, y: 1340, w: 920, h: 170 }, { family: "Archivo Black", size: 136, color: "#FFFFFF", align: "center", maxChars: 20 }),
            text("s1-sub", "Subhead", "LIMITED BATCH · FRIDAY 12 PM", { x: 80, y: 1540, w: 920, h: 60 }, { family: "Inter", weight: 700, size: 34, letterSpacing: 4, color: "#FFE14D", align: "center", maxChars: 40 }),
            sticker("s1-star", "Starburst", "star-burst", { x: 800, y: 220, w: 180, h: 180 }),
          ],
        },
        {
          id: "s2",
          name: "Lookbook",
          durationMs: 3000,
          enter: { kind: "slide", direction: "up", durationMs: 400 },
          background: solid("#16161A"),
          fx: fx("halation", 0.4, 0.5, "#FF6B4A"),
          photos: { "s2-photo": "clothes-rack" },
          nodes: [
            photo("s2-photo", "Rack photo", { x: 80, y: 180, w: 920, h: 1280 }, "rect", 24),
            rect("s2-pill", "Tag", { x: 300, y: 1540, w: 480, h: 96 }, solid("#FFFFFF"), { radius: 16 }),
            text("s2-label", "Price", "ONLY 120 PAIRS", { x: 300, y: 1560, w: 480, h: 56 }, { family: "Poppins", weight: 700, size: 38, color: "#111111", align: "center", maxChars: 24 }),
          ],
        },
        {
          id: "s3",
          name: "Shop",
          durationMs: 3000,
          enter: { kind: "fade", durationMs: 350 },
          background: solid("#111111"),
          nodes: [
            text("s3-cta", "Call to action", "SHOP THE DROP", { x: 80, y: 780, w: 920, h: 160 }, { family: "Archivo Black", size: 96, color: "#FFFFFF", align: "center", maxChars: 24 }),
            sticker("s3-link", "Link sticker", "link-below", { x: 410, y: 1020, w: 260, h: 100 }),
          ],
        },
      ],
    }),

    videoTemplate({
      id: "video-travel-recap",
      title: "Golden Hour Diary",
      format: "video-vertical",
      category: "photo-posts",
      tags: ["travel", "recap", "diary", "golden hour"],
      sfx: [
        { id: "sfx-1", preset: "sparkle", name: "Sparkle", timeMs: 200, volume: 0.6 },
      ],
      layers: {
        "s1-photo": { camera: { kind: "zoom-in", amount: 0.2 } },
        "s1-title": { animation: { in: { kind: "fade", durationMs: 700, delayMs: 200 }, out: { kind: "none", durationMs: 0, delayMs: 0 } } },
        "s2-photo": { camera: { kind: "pan-left", amount: 0.15 } },
        "s2-title": { animation: { in: { kind: "slide-up", durationMs: 500, delayMs: 200 }, out: { kind: "none", durationMs: 0, delayMs: 0 } } },
        "s3-photo": { camera: { kind: "zoom-out", amount: 0.15 } },
      },
      scenes: [
        {
          id: "s1",
          name: "Sunrise",
          durationMs: 3000,
          enter: { kind: "fade", durationMs: 500 },
          background: solid("#1B2126"),
          fx: fx("rays", 0.35, 0.5, "#FFD28F"),
          photos: { "s1-photo": "sunrise-mountains" },
          nodes: [
            photo("s1-photo", "Mountain sunrise", { x: 0, y: 0, w: 1080, h: 1920 }),
            rect("s1-shade", "Shade", { x: 0, y: 0, w: 1080, h: 1920 }, linear(180, "#00000044", "#00000010", "#00000088")),
            text("s1-title", "Title", "Chasing light", { x: 80, y: 780, w: 920, h: 200 }, { family: "Dancing Script", weight: 700, size: 132, color: "#FFFFFF", align: "center", maxChars: 24 }),
            sticker("s1-tape", "Washi tape", "aesth-washi", { x: 410, y: 160, w: 260, h: 90 }),
          ],
        },
        {
          id: "s2",
          name: "Coast",
          durationMs: 3000,
          enter: { kind: "slide", direction: "left", durationMs: 450 },
          background: solid("#0F1D2B"),
          photos: { "s2-photo": "ocean-waves" },
          nodes: [
            photo("s2-photo", "Ocean waves", { x: 90, y: 240, w: 900, h: 1200 }, "rect", 24),
            text("s2-title", "Caption", "Coastal miles", { x: 90, y: 1520, w: 900, h: 100 }, { family: "Playfair Display", italic: true, size: 76, color: "#F4EFE6", align: "center", maxChars: 30 }),
          ],
        },
        {
          id: "s3",
          name: "Evening",
          durationMs: 3000,
          enter: { kind: "fade", durationMs: 450 },
          background: solid("#F4EFE6"),
          photos: { "s3-photo": "golden-hour" },
          nodes: [
            photo("s3-photo", "Golden hour", { x: 0, y: 0, w: 1080, h: 1920 }),
            sticker("s3-overlay", "Instant photo frame", "o/instant-white-tall", { x: 0, y: 0, w: 1080, h: 1920 }),
            text("s3-cap", "Caption", "Saved for later.", { x: 100, y: 1680, w: 880, h: 100 }, { family: "Caveat", weight: 700, size: 84, color: "#1F1D1B", align: "center", maxChars: 30 }),
          ],
        },
      ],
    }),

    videoTemplate({
      id: "video-concert-hype",
      title: "Live Tonight",
      format: "video-vertical",
      category: "events",
      tags: ["concert", "music", "live", "event"],
      sfx: [
        { id: "sfx-1", preset: "bass-drop", name: "Bass drop", timeMs: 0, volume: 0.75 },
        { id: "sfx-2", preset: "pop", name: "Pop", timeMs: 3500, volume: 0.7 },
      ],
      layers: {
        "s1-photo": { camera: { kind: "zoom-in", amount: 0.2 } },
        "s1-title": { animation: { in: { kind: "bounce", durationMs: 550, delayMs: 150 }, out: { kind: "none", durationMs: 0, delayMs: 0 } } },
        "s2-details": { animation: { in: { kind: "typewriter", durationMs: 900, delayMs: 150 }, out: { kind: "none", durationMs: 0, delayMs: 0 } } },
        "s2-anim": { animation: { in: { kind: "pop", durationMs: 400, delayMs: 300 }, out: { kind: "none", durationMs: 0, delayMs: 0 }, loop: "pulse" } },
      },
      scenes: [
        {
          id: "s1",
          name: "Stage",
          durationMs: 3500,
          enter: { kind: "fade", durationMs: 300 },
          background: solid("#0B0B0F"),
          fx: fx("streak", 0.45, 0.5, "#60A5FA"),
          photos: { "s1-photo": "concert" },
          nodes: [
            photo("s1-photo", "Concert photo", { x: 0, y: 0, w: 1080, h: 1920 }),
            rect("s1-shade", "Shade", { x: 0, y: 0, w: 1080, h: 1920 }, linear(180, "#00000055", "#00000033", "#000000CC")),
            sticker("s1-rec", "Recording frame", "o/rec-white-tall", { x: 0, y: 0, w: 1080, h: 1920 }),
            text("s1-title", "Headline", "TONIGHT ONLY", { x: 80, y: 1220, w: 920, h: 220 }, { family: "Bebas Neue", size: 176, color: "#FFFFFF", align: "center", maxChars: 20 }),
          ],
        },
        {
          id: "s2",
          name: "Info",
          durationMs: 3000,
          enter: { kind: "slide", direction: "up", durationMs: 400 },
          background: solid("#101016"),
          nodes: [
            text("s2-details", "Doors", "DOORS 8 PM\nMAIN STAGE", { x: 100, y: 680, w: 880, h: 300 }, { family: "Archivo Black", size: 96, lineHeight: 1.1, color: "#FFFFFF", align: "center", maxChars: 36 }),
            text("s2-where", "Location", "City Square Amphitheatre", { x: 100, y: 1020, w: 880, h: 70 }, { family: "Inter", weight: 500, size: 38, color: "#A1A1AA", align: "center", maxChars: 40 }),
            sticker("s2-anim", "Sparkles", "anim-sparkles", { x: 440, y: 1180, w: 200, h: 200 }),
          ],
        },
      ],
    }),

    videoTemplate({
      id: "video-birthday-story",
      title: "Birthday Wishes Reel",
      format: "video-vertical",
      category: "celebrations",
      tags: ["birthday", "confetti", "cute", "celebration"],
      sfx: [
        { id: "sfx-1", preset: "sparkle", name: "Sparkle", timeMs: 0, volume: 0.75 },
      ],
      layers: {
        "s1-photo": { camera: { kind: "zoom-in", amount: 0.15 } },
        "s1-title": { animation: { in: { kind: "pop", durationMs: 500, delayMs: 150 }, out: { kind: "none", durationMs: 0, delayMs: 0 } } },
        "s2-bunny": { animation: { in: { kind: "pop", durationMs: 450, delayMs: 150 }, out: { kind: "none", durationMs: 0, delayMs: 0 }, loop: "wiggle" } },
      },
      scenes: [
        {
          id: "s1",
          name: "Wish",
          durationMs: 3500,
          enter: { kind: "fade", durationMs: 400 },
          background: linear(135, "#FFE0EB", "#FFF1D6"),
          photos: { "s1-photo": "kid-balloons" },
          nodes: [
            ellipse("s1-ring", "Ring", { x: 240, y: 340, w: 600, h: 600 }, solid("#FFFFFF")),
            photo("s1-photo", "Birthday photo", { x: 260, y: 360, w: 560, h: 560 }, "ellipse"),
            text("s1-title", "Headline", "Happy Birthday!", { x: 80, y: 1040, w: 920, h: 220 }, { family: "Pacifico", size: 118, color: "#D9386B", align: "center", maxChars: 24 }),
            sticker("s1-confetti", "Falling confetti", "o/confetti-fall-pastel-tall", { x: 0, y: 0, w: 1080, h: 1920 }),
          ],
        },
        {
          id: "s2",
          name: "Party",
          durationMs: 3000,
          enter: { kind: "fade", durationMs: 400 },
          background: linear(180, "#FFF6E5", "#FCE7F3"),
          photos: { "s2-photo": "birthday-child" },
          nodes: [
            photo("s2-photo", "Celebration photo", { x: 140, y: 240, w: 800, h: 960 }, "rect", 32),
            text("s2-msg", "Message", "Make a wish! Tonight at 7 PM", { x: 100, y: 1280, w: 880, h: 140 }, { family: "Poppins", weight: 700, size: 54, lineHeight: 1.2, color: "#3D2B3D", align: "center", maxChars: 48 }),
            sticker("s2-bunny", "Sweet bunny", "cute-bunny", { x: 440, y: 1480, w: 200, h: 200 }),
          ],
        },
      ],
    }),

    videoTemplate({
      id: "video-quote-calm",
      title: "Slow Reminder",
      format: "video-vertical",
      category: "quotes-tips",
      tags: ["quote", "calm", "aesthetic", "mindful"],
      layers: {
        "s1-photo": { camera: { kind: "pan-down", amount: 0.12 } },
        "s1-quote": { animation: { in: { kind: "typewriter", durationMs: 1200, delayMs: 250 }, out: { kind: "none", durationMs: 0, delayMs: 0 } } },
        "s1-sprout": { animation: { in: { kind: "pop", durationMs: 400, delayMs: 300 }, out: { kind: "none", durationMs: 0, delayMs: 0 }, loop: "float" } },
        "s2-photo": { camera: { kind: "zoom-in", amount: 0.15 } },
      },
      scenes: [
        {
          id: "s1",
          name: "Pause",
          durationMs: 3000,
          enter: { kind: "fade", durationMs: 450 },
          background: solid("#EBF0E8"),
          photos: { "s1-photo": "plants" },
          nodes: [
            photo("s1-photo", "Plants photo", { x: 180, y: 240, w: 720, h: 860 }, "arch"),
            text("s1-quote", "Quote", "Take a breath before the rush.", { x: 120, y: 1180, w: 840, h: 240 }, { family: "Playfair Display", italic: true, weight: 600, size: 78, lineHeight: 1.2, color: "#273828", align: "center", maxChars: 56 }),
            sticker("s1-sprout", "Happy sprout", "cute-sprout", { x: 450, y: 1480, w: 180, h: 180 }),
          ],
        },
        {
          id: "s2",
          name: "Note",
          durationMs: 3000,
          enter: { kind: "fade", durationMs: 450 },
          background: solid("#F5EFE6"),
          photos: { "s2-photo": "tea-cup" },
          nodes: [
            photo("s2-photo", "Tea photo", { x: 140, y: 280, w: 800, h: 980 }, "rect", 20),
            text("s2-line", "Closing line", "Small steps still count.", { x: 120, y: 1360, w: 840, h: 140 }, { family: "DM Serif Display", size: 72, color: "#312B25", align: "center", maxChars: 40 }),
            sticker("s2-frame", "Cream inset", "o/inset-cream-tall", { x: 0, y: 0, w: 1080, h: 1920 }),
          ],
        },
      ],
    }),

    // ── Landscape video (1920 × 1080) ────────────────────────────────────────
    videoTemplate({
      id: "video-product-reveal",
      title: "Studio Launch",
      format: "video-landscape",
      category: "announcements",
      tags: ["launch", "product", "promo", "studio"],
      sfx: [
        { id: "sfx-1", preset: "whoosh", name: "Whoosh", timeMs: 0, volume: 0.7 },
        { id: "sfx-2", preset: "sparkle", name: "Sparkle", timeMs: 5500, volume: 0.7 },
      ],
      layers: {
        "s1-photo": { camera: { kind: "zoom-in", amount: 0.15 } },
        "s1-title": { animation: { in: { kind: "slide-up", durationMs: 550, delayMs: 150 }, out: { kind: "none", durationMs: 0, delayMs: 0 } } },
        "s2-photo": { camera: { kind: "pan-right", amount: 0.15 } },
        "s2-title": { animation: { in: { kind: "typewriter", durationMs: 900, delayMs: 200 }, out: { kind: "none", durationMs: 0, delayMs: 0 } } },
      },
      scenes: [
        {
          id: "s1",
          name: "Reveal",
          durationMs: 2500,
          enter: { kind: "fade", durationMs: 350 },
          background: solid("#F5F3EE"),
          photos: { "s1-photo": "speaker" },
          nodes: [
            text("s1-eyebrow", "Eyebrow", "INTRODUCING", { x: 120, y: 290, w: 720, h: 50 }, { family: "Inter", weight: 700, size: 28, letterSpacing: 8, color: "#6E685F", maxChars: 24 }),
            text("s1-title", "Headline", "Studio Edition 01", { x: 120, y: 360, w: 780, h: 260 }, { family: "DM Serif Display", size: 116, lineHeight: 1.05, color: "#1C1B19", maxChars: 36 }),
            text("s1-sub", "Subtitle", "Designed for quiet focus and clear sound.", { x: 120, y: 650, w: 760, h: 90 }, { family: "Inter", size: 32, lineHeight: 1.4, color: "#524E48", maxChars: 72 }),
            photo("s1-photo", "Speaker photo", { x: 980, y: 140, w: 800, h: 800 }, "rect", 24),
          ],
        },
        {
          id: "s2",
          name: "Detail",
          durationMs: 3000,
          enter: { kind: "slide", direction: "left", durationMs: 400 },
          background: solid("#141416"),
          fx: fx("prism", 0.3, 0.4, "#93C5FD"),
          photos: { "s2-photo": "modern-building" },
          nodes: [
            photo("s2-photo", "Architecture photo", { x: 120, y: 120, w: 900, h: 840 }, "rect", 20),
            text("s2-title", "Statement", "Built for speed.", { x: 1100, y: 390, w: 700, h: 200 }, { family: "Archivo Black", size: 96, lineHeight: 1.05, color: "#FFFFFF", maxChars: 30 }),
            text("s2-note", "Note", "Precision milled enclosure in matte stone.", { x: 1100, y: 610, w: 680, h: 100 }, { family: "Inter", size: 30, lineHeight: 1.4, color: "#A1A1AA", maxChars: 64 }),
          ],
        },
        {
          id: "s3",
          name: "Date",
          durationMs: 3000,
          enter: { kind: "fade", durationMs: 400 },
          background: solid("#18181B"),
          nodes: [
            text("s3-title", "Launch date", "Available this Friday", { x: 260, y: 400, w: 1400, h: 140 }, { family: "Poppins", weight: 700, size: 92, color: "#FFFFFF", align: "center", maxChars: 36 }),
            text("s3-sub", "Where", "Online and in select studios", { x: 260, y: 560, w: 1400, h: 60 }, { family: "Inter", size: 34, color: "#A1A1AA", align: "center", maxChars: 48 }),
            sticker("s3-badge", "Verified", "check-badge", { x: 870, y: 660, w: 180, h: 180 }),
          ],
        },
      ],
    }),

    videoTemplate({
      id: "video-podcast-trailer",
      title: "Podcast Teaser",
      format: "video-landscape",
      category: "thumbnails",
      tags: ["podcast", "audio", "teaser", "youtube"],
      sfx: [
        { id: "sfx-1", preset: "impact", name: "Impact", timeMs: 0, volume: 0.75 },
        { id: "sfx-2", preset: "notify", name: "Notify", timeMs: 3600, volume: 0.7 },
      ],
      layers: {
        "s1-photo": { camera: { kind: "zoom-in", amount: 0.15 } },
        "s1-title": { animation: { in: { kind: "slide-up", durationMs: 500, delayMs: 200 }, out: { kind: "none", durationMs: 0, delayMs: 0 } } },
        "s2-photo": { camera: { kind: "pan-left", amount: 0.15 } },
        "s2-bell": { animation: { in: { kind: "pop", durationMs: 400, delayMs: 200 }, out: { kind: "none", durationMs: 0, delayMs: 0 }, loop: "wiggle" } },
      },
      scenes: [
        {
          id: "s1",
          name: "Hook",
          durationMs: 3500,
          enter: { kind: "fade", durationMs: 300 },
          background: solid("#111318"),
          fx: fx("glow", 0.35, 0.45, "#F59E0B"),
          photos: { "s1-photo": "podcast-mic" },
          nodes: [
            photo("s1-photo", "Mic photo", { x: 120, y: 140, w: 720, h: 800 }, "rect", 24),
            text("s1-tag", "Episode", "EPISODE 12", { x: 920, y: 260, w: 860, h: 60 }, { family: "Poppins", weight: 700, size: 32, letterSpacing: 6, color: "#F59E0B", maxChars: 24 }),
            text("s1-title", "Topic", "What nobody tells you about starting small", { x: 920, y: 340, w: 860, h: 380 }, { family: "Poppins", weight: 700, size: 78, lineHeight: 1.15, color: "#FFFFFF", maxChars: 68 }),
          ],
        },
        {
          id: "s2",
          name: "Listen",
          durationMs: 3000,
          enter: { kind: "slide", direction: "left", durationMs: 400 },
          background: solid("#171A21"),
          photos: { "s2-photo": "team-office" },
          nodes: [
            photo("s2-photo", "Studio photo", { x: 0, y: 0, w: 1920, h: 1080 }),
            rect("s2-shade", "Shade", { x: 0, y: 0, w: 1920, h: 1080 }, linear(180, "#00000055", "#000000BB")),
            text("s2-title", "Callout", "NEW EPISODE OUT NOW", { x: 200, y: 380, w: 1520, h: 150 }, { family: "Archivo Black", size: 96, color: "#FFFFFF", align: "center", maxChars: 36 }),
            sticker("s2-bell", "Bell", "bell", { x: 860, y: 580, w: 200, h: 200 }),
          ],
        },
      ],
    }),

    videoTemplate({
      id: "video-bistro-promo",
      title: "Evening Menu Promo",
      format: "video-landscape",
      category: "menus",
      tags: ["restaurant", "menu", "food", "dinner"],
      layers: {
        "s1-photo": { camera: { kind: "zoom-in", amount: 0.15 } },
        "s1-title": { animation: { in: { kind: "fade", durationMs: 650, delayMs: 200 }, out: { kind: "none", durationMs: 0, delayMs: 0 } } },
        "s2-photo": { camera: { kind: "pan-right", amount: 0.15 } },
      },
      scenes: [
        {
          id: "s1",
          name: "Dish",
          durationMs: 3500,
          enter: { kind: "fade", durationMs: 450 },
          background: solid("#1E1815"),
          fx: fx("halation", 0.35, 0.45, "#FDBA74"),
          photos: { "s1-photo": "pasta-bowl" },
          nodes: [
            photo("s1-photo", "Pasta photo", { x: 0, y: 0, w: 1920, h: 1080 }),
            rect("s1-shade", "Shade", { x: 0, y: 0, w: 1920, h: 1080 }, linear(180, "#00000033", "#000000AA")),
            sticker("s1-ornament", "White corners", "o/ornament-white-wide", { x: 0, y: 0, w: 1920, h: 1080 }),
            text("s1-title", "Headline", "CHEF'S TABLE", { x: 260, y: 400, w: 1400, h: 170 }, { family: "Playfair Display", weight: 700, size: 128, color: "#FFFDF9", align: "center", maxChars: 24 }),
            text("s1-sub", "Subtitle", "HANDMADE PASTA · WOOD-FIRED SIDES", { x: 260, y: 580, w: 1400, h: 60 }, { family: "Inter", weight: 600, size: 30, letterSpacing: 6, color: "#F6DEC5", align: "center", maxChars: 48 }),
          ],
        },
        {
          id: "s2",
          name: "Reserve",
          durationMs: 3000,
          enter: { kind: "fade", durationMs: 450 },
          background: solid("#251D19"),
          photos: { "s2-photo": "dinner-table" },
          nodes: [
            photo("s2-photo", "Dining room", { x: 140, y: 120, w: 860, h: 840 }, "rect", 20),
            text("s2-title", "Hours", "Friday and Saturday\nFrom 6 PM", { x: 1080, y: 360, w: 720, h: 240 }, { family: "DM Serif Display", size: 88, lineHeight: 1.15, color: "#FFF8F0", maxChars: 44 }),
            text("s2-note", "Note", "Reserve your table at Bistro North", { x: 1080, y: 630, w: 720, h: 80 }, { family: "Inter", size: 32, color: "#D7C5B4", maxChars: 48 }),
          ],
        },
      ],
    }),

    videoTemplate({
      id: "video-fitness-intro",
      title: "30-Day Challenge",
      format: "video-landscape",
      category: "events",
      tags: ["fitness", "workout", "challenge", "sport"],
      sfx: [
        { id: "sfx-1", preset: "whoosh", name: "Whoosh", timeMs: 0, volume: 0.75 },
      ],
      layers: {
        "s1-photo": { camera: { kind: "zoom-in", amount: 0.2 } },
        "s1-title": { animation: { in: { kind: "bounce", durationMs: 500, delayMs: 150 }, out: { kind: "none", durationMs: 0, delayMs: 0 } } },
        "s2-title": { animation: { in: { kind: "pop", durationMs: 450, delayMs: 150 }, out: { kind: "none", durationMs: 0, delayMs: 0 } } },
      },
      scenes: [
        {
          id: "s1",
          name: "Start",
          durationMs: 3000,
          enter: { kind: "fade", durationMs: 250 },
          background: solid("#121417"),
          photos: { "s1-photo": "workout" },
          nodes: [
            photo("s1-photo", "Workout photo", { x: 0, y: 0, w: 1920, h: 1080 }),
            rect("s1-shade", "Shade", { x: 0, y: 0, w: 1920, h: 1080 }, linear(90, "#000000CC", "#00000033")),
            text("s1-title", "Headline", "DAY 01\nSHOW UP", { x: 120, y: 310, w: 980, h: 360 }, { family: "Bebas Neue", size: 172, lineHeight: 1, color: "#FFFFFF", maxChars: 24 }),
            sticker("s1-bolt", "Bolt", "bolt", { x: 120, y: 710, w: 180, h: 180 }),
          ],
        },
        {
          id: "s2",
          name: "Goal",
          durationMs: 3000,
          enter: { kind: "slide", direction: "left", durationMs: 350 },
          background: solid("#181A1F"),
          nodes: [
            sticker("s2-bars", "Cinema bars", "o/bars-black-medium-wide", { x: 0, y: 0, w: 1920, h: 1080 }),
            text("s2-title", "Goal", "20 MINUTES A DAY", { x: 200, y: 380, w: 1520, h: 170 }, { family: "Archivo Black", size: 108, color: "#FFFFFF", align: "center", maxChars: 28 }),
            text("s2-sub", "Subtitle", "30-DAY MOVEMENT CHALLENGE", { x: 200, y: 580, w: 1520, h: 60 }, { family: "Inter", weight: 600, size: 34, letterSpacing: 6, color: "#A3E635", align: "center", maxChars: 40 }),
          ],
        },
      ],
    }),

    videoTemplate({
      id: "video-wedding-film",
      title: "Save the Date Film",
      format: "video-landscape",
      category: "invitations",
      tags: ["wedding", "save the date", "romantic", "film"],
      sfx: [
        { id: "sfx-1", preset: "chime", name: "Chime", timeMs: 3500, volume: 0.65 },
      ],
      layers: {
        "s1-photo": { camera: { kind: "zoom-in", amount: 0.12 } },
        "s1-title": { animation: { in: { kind: "fade", durationMs: 700, delayMs: 200 }, out: { kind: "none", durationMs: 0, delayMs: 0 } } },
        "s2-photo": { camera: { kind: "pan-up", amount: 0.12 } },
      },
      scenes: [
        {
          id: "s1",
          name: "Opening",
          durationMs: 3500,
          enter: { kind: "fade", durationMs: 500 },
          background: solid("#F9F6F0"),
          photos: { "s1-photo": "wedding-couple" },
          nodes: [
            photo("s1-photo", "Couple photo", { x: 160, y: 120, w: 720, h: 840 }, "rect", 20),
            text("s1-title", "Headline", "Save the date", { x: 960, y: 350, w: 800, h: 180 }, { family: "Dancing Script", weight: 700, size: 128, color: "#3A312A", align: "center", maxChars: 24 }),
            text("s1-names", "Names", "ANANYA & KABIR", { x: 960, y: 560, w: 800, h: 60 }, { family: "Inter", weight: 600, size: 32, letterSpacing: 6, color: "#7B6B5B", align: "center", maxChars: 30 }),
            sticker("s1-tulip", "Line tulip", "aesth-tulip", { x: 1260, y: 660, w: 200, h: 200 }),
          ],
        },
        {
          id: "s2",
          name: "Details",
          durationMs: 3500,
          enter: { kind: "fade", durationMs: 500 },
          background: solid("#EFE9DE"),
          photos: { "s2-photo": "flowers-vase" },
          nodes: [
            photo("s2-photo", "Flowers photo", { x: 1080, y: 120, w: 680, h: 840 }, "arch"),
            sticker("s2-inset", "Gold inset", "o/inset-gold-wide", { x: 0, y: 0, w: 1920, h: 1080 }),
            text("s2-date", "Date", "November 14", { x: 160, y: 380, w: 820, h: 140 }, { family: "Playfair Display", weight: 700, size: 104, color: "#3A312A", align: "center", maxChars: 24 }),
            text("s2-city", "City", "Udaipur · Formal invitation to follow", { x: 160, y: 540, w: 820, h: 80 }, { family: "Inter", size: 32, color: "#6E5F50", align: "center", maxChars: 52 }),
          ],
        },
      ],
    }),

    videoTemplate({
      id: "video-roadtrip-vlog",
      title: "Weekend Vlog Intro",
      format: "video-landscape",
      category: "photo-posts",
      tags: ["vlog", "road trip", "travel", "weekend"],
      sfx: [
        { id: "sfx-1", preset: "whoosh", name: "Whoosh", timeMs: 0, volume: 0.7 },
      ],
      layers: {
        "s1-photo": { camera: { kind: "pan-right", amount: 0.15 } },
        "s1-title": { animation: { in: { kind: "slide-up", durationMs: 550, delayMs: 200 }, out: { kind: "none", durationMs: 0, delayMs: 0 } } },
        "s2-photo": { camera: { kind: "zoom-out", amount: 0.15 } },
        "s2-title": { animation: { in: { kind: "typewriter", durationMs: 900, delayMs: 150 }, out: { kind: "none", durationMs: 0, delayMs: 0 } } },
      },
      scenes: [
        {
          id: "s1",
          name: "Drive",
          durationMs: 3500,
          enter: { kind: "fade", durationMs: 400 },
          background: solid("#111111"),
          photos: { "s1-photo": "road-trip" },
          nodes: [
            photo("s1-photo", "Road trip", { x: 0, y: 0, w: 1920, h: 1080 }),
            rect("s1-shade", "Shade", { x: 0, y: 560, w: 1920, h: 520 }, linear(180, "#00000000", "#000000CC")),
            sticker("s1-film", "Black film strip", "o/film-black-wide", { x: 0, y: 0, w: 1920, h: 1080 }),
            text("s1-title", "Headline", "FIVE DAYS ON THE COAST", { x: 220, y: 690, w: 1480, h: 160 }, { family: "Archivo Black", size: 96, color: "#FFFFFF", align: "center", maxChars: 36 }),
          ],
        },
        {
          id: "s2",
          name: "Trail",
          durationMs: 3000,
          enter: { kind: "slide", direction: "left", durationMs: 400 },
          background: solid("#141F19"),
          photos: { "s2-photo": "forest-trail" },
          nodes: [
            photo("s2-photo", "Forest trail", { x: 160, y: 120, w: 860, h: 840 }, "rect", 24),
            text("s2-title", "Caption", "Pack light.", { x: 1100, y: 380, w: 680, h: 140 }, { family: "DM Serif Display", size: 104, color: "#F2EFE9", maxChars: 24 }),
            text("s2-sub", "Subhead", "Full weekend film · Episode 03", { x: 1100, y: 540, w: 680, h: 60 }, { family: "Inter", weight: 500, size: 32, color: "#A9C0B0", maxChars: 44 }),
            sticker("s2-compass", "Celestial star", "aesth-compass", { x: 1100, y: 660, w: 180, h: 180 }),
          ],
        },
      ],
    }),
    // ── Collage set: portrait posts (1080 × 1350) ───────────────────────────
    // 72 px margins and a 12-column grid with 24 px gutters (col / span below). Each design ends with one texture
    // layer on top, and each has one piece that is slightly off on purpose (docs/design/collage-set.md).
    template({
      id: "portrait-field-notes",
      photos: ["sunrise-mountains"],
      title: "Field Notes",
      format: "ig-portrait",
      category: "photo-posts",
      tags: ["collage", "journal", "travel", "scrapbook", "clay"],
      background: solid("#E9DCCB"),
      nodes: [
        text("masthead", "Masthead", "FIELD JOURNAL", { x: col(0), y: 84, w: span(6), h: 28 }, { family: "JetBrains Mono", weight: 600, size: 18, letterSpacing: 3, color: "#2E2A24", maxChars: 30 }),
        text("page", "Page number", "PAGE 14", { x: col(9), y: 84, w: span(3), h: 28 }, { family: "JetBrains Mono", weight: 600, size: 18, letterSpacing: 3, color: "#2E2A24", align: "right", maxChars: 16 }),
        rect("block", "Colour block", { x: 100, y: 188, w: span(8), h: 800 }, solid("#8FA58A")),
        treated(photo("photo", "Photo", { x: col(0), y: 160, w: span(8), h: 800 }), { warmth: 0.12, contrast: -0.08, grain: 0.3, shadows: 0.15 }),
        piece("tape-1", "Washi tape", { x: 36, y: 128, w: 210, h: 58, rotation: -14, opacity: 0.85 }, path(WASHI_PATH), solid("#B8644A"), { blend: "multiply" }),
        piece("tape-2", "Masking tape", { x: 540, y: 136, w: 190, h: 54, rotation: 9, opacity: 0.92 }, path(WASHI_PATH), solid("#D9C3A5"), {
          texture: { kind: "paper", color: "#8A7A5C", scale: 0.6 },
        }),
        piece("circle", "Pen circle", { x: 420, y: 560, w: 240, h: 150, rotation: -6 }, path(PEN_CIRCLE_PATH), null, { stroke: { color: "#F4EFE6", width: 5 } }),
        text("annotation", "Hand note", "the good light", { x: 420, y: 724, w: 250, h: 56, rotation: -4 }, { family: "Caveat", weight: 700, size: 44, color: "#F4EFE6", maxChars: 28 }),
        piece("arrow", "Pen arrow", { x: 694, y: 296, w: 120, h: 84 }, path(PEN_ARROW_PATH), null, { stroke: { color: "#2E2A24", width: 4 }, flip: true }),
        text("note-1-label", "Note label", "01 / LIGHT", { x: col(9), y: 176, w: span(3), h: 26 }, { family: "JetBrains Mono", weight: 600, size: 17, letterSpacing: 1, color: "#B8644A", maxChars: 20 }),
        text("note-1", "Note", "Up before six. The lake held the sky for a few minutes.", { x: col(9), y: 208, w: span(3), h: 150 }, { family: "JetBrains Mono", size: 16, lineHeight: 1.5, color: "#2E2A24", maxChars: 90 }),
        text("note-2-label", "Note label", "02 / ROUTE", { x: col(9), y: 420, w: span(3), h: 26 }, { family: "JetBrains Mono", weight: 600, size: 17, letterSpacing: 1, color: "#B8644A", maxChars: 20 }),
        text("note-2", "Note", "North ridge, two wrong turns, one good bench.", { x: col(9), y: 452, w: span(3), h: 130 }, { family: "JetBrains Mono", size: 16, lineHeight: 1.5, color: "#2E2A24", maxChars: 90 }),
        text("note-3-label", "Note label", "03 / KEPT", { x: col(9), y: 640, w: span(3), h: 26 }, { family: "JetBrains Mono", weight: 600, size: 17, letterSpacing: 1, color: "#B8644A", maxChars: 20 }),
        text("note-3", "Note", "A pine cone, a bus ticket and this photo.", { x: col(9), y: 672, w: span(3), h: 130 }, { family: "JetBrains Mono", size: 16, lineHeight: 1.5, color: "#2E2A24", maxChars: 90 }),
        piece("strip", "Torn paper strip", { x: 40, y: 1000, w: 760, h: 190, rotation: -2 }, path(TORN_STRIP_PATH), solid("#F4EFE6"), {
          texture: { kind: "paper", color: "#A89A82", scale: 1 },
        }),
        text("headline", "Headline", "Field notes from the north ridge", { x: 96, y: 1024, w: 660, h: 150, rotation: -2 }, { family: "Instrument Serif", italic: true, size: 72, lineHeight: 1, color: "#2E2A24", maxChars: 48 }),
        // Off on purpose: the ticket tips past the right margin at 7°.
        piece("ticket", "Ticket stub", { x: 790, y: 1050, w: 240, h: 110, rotation: 7 }, path(TICKET_PATH), solid("#F2E6C9"), { texture: { kind: "grain", color: "#7A6A4F", scale: 1 } }),
        text("date", "Date", "14 JUN", { x: 820, y: 1084, w: 180, h: 40, rotation: 7 }, { family: "JetBrains Mono", weight: 700, size: 28, letterSpacing: 2, color: "#B8644A", align: "center", maxChars: 12 }),
        text("handle", "Handle", "@yourhandle", { x: col(0), y: 1244, w: span(6), h: 30 }, { family: "JetBrains Mono", weight: 500, size: 18, color: "#2E2A24", maxChars: 30 }),
        textureLayer("texture", "paper", "#2E2A24", 0.18, PORTRAIT),
      ],
    }),
    template({
      id: "portrait-night-market",
      photos: ["concert", "fruit"],
      title: "Night Market",
      format: "ig-portrait",
      category: "events",
      tags: ["collage", "market", "night", "poster", "navy"],
      background: solid("#10223B"),
      nodes: [
        text("night", "Display type", "NIGHT", { x: 40, y: 48, w: 1000, h: 340 }, { family: "Anton", size: 380, lineHeight: 0.88, color: "#F7B32B", maxChars: 10 }),
        rect("block", "Colour block", { x: 112, y: 276, w: span(7), h: 620 }, solid("#E9572B")),
        // The photo sits over the foot of NIGHT, so the display type reads as cropped by the frame.
        treated(photo("photo-1", "Photo", { x: col(0), y: 240, w: span(7), h: 620 }), { contrast: 0.15, saturation: -0.1, grain: 0.25 }),
        // Off on purpose: the second photo hangs past the right margin, off the grid.
        treated(photo("photo-2", "Photo", { x: 752, y: 600, w: 300, h: 380, rotation: 3 }), { contrast: 0.1, warmth: 0.1 }),
        piece("tape", "Washi tape", { x: 820, y: 572, w: 170, h: 50, rotation: -8, opacity: 0.9 }, path(WASHI_PATH), solid("#F7B32B")),
        piece("ring", "Stamp ring", { x: 830, y: 330, w: 180, h: 180, rotation: -12 }, { kind: "ellipse" }, null, { stroke: { color: "#F7B32B", width: 6, dash: "dashed" } }),
        text("free", "Stamp text", "FREE\nENTRY", { x: 850, y: 382, w: 140, h: 76, rotation: -12 }, { family: "JetBrains Mono", weight: 800, size: 28, lineHeight: 1.1, color: "#F7B32B", align: "center", maxChars: 16 }),
        piece("sparkle", "Sparkle", { x: 700, y: 240, w: 96, h: 96, rotation: 12 }, path(SPARKLE_PATH), solid("#F3EEE3")),
        text("market", "Display type", "MARKET", { x: col(0), y: 930, w: span(8), h: 160 }, { family: "Anton", size: 168, lineHeight: 0.95, color: "#F3EEE3", maxChars: 12 }),
        text("when", "When", "FRI + SAT / 6 PM TO MIDNIGHT", { x: col(0), y: 1104, w: span(8), h: 32 }, { family: "JetBrains Mono", weight: 600, size: 22, letterSpacing: 2, color: "#F7B32B", maxChars: 40 }),
        text("where", "Where", "Old Mill Yard, gate three", { x: col(0), y: 1146, w: span(8), h: 62 }, { family: "Instrument Serif", italic: true, size: 48, color: "#F3EEE3", maxChars: 40 }),
        text("list", "List", "STREET FOOD\nLIVE SETS\nLATE TRAMS", { x: col(9), y: 1104, w: span(3), h: 104 }, { family: "JetBrains Mono", weight: 500, size: 18, lineHeight: 1.6, color: "#F3EEE3", align: "right", maxChars: 40 }),
        text("handle", "Handle", "@yourmarket", { x: col(0), y: 1240, w: span(6), h: 30 }, { family: "JetBrains Mono", weight: 500, size: 18, color: "#F7B32B", maxChars: 30 }),
        textureLayer("texture", "halftone", "#F3EEE3", 0.08, PORTRAIT, "screen"),
      ],
    }),
    template({
      id: "portrait-riso-supper",
      photos: ["pasta-bowl"],
      title: "Riso Supper Club",
      format: "ig-portrait",
      category: "menus",
      tags: ["collage", "riso", "menu", "supper club", "pink"],
      background: solid("#F5F1E8"),
      nodes: [
        text("issue", "Eyebrow", "ISSUE 07 / AUTUMN MENU", { x: col(0), y: 84, w: span(8), h: 28 }, { family: "JetBrains Mono", weight: 600, size: 18, letterSpacing: 3, color: "#1F3A93", maxChars: 40 }),
        // Two plates per word, multiplied and 8 px out of register, like a two-colour risograph print.
        { ...text("supper-pink", "Display type, pink plate", "SUPPER", { x: 60, y: 210, w: 960, h: 230, rotation: -14 }, { family: "Anton", size: 250, lineHeight: 0.9, color: "#FF48B0", maxChars: 14 }), blend: "multiply" },
        { ...text("supper-blue", "Display type, blue plate", "SUPPER", { x: 68, y: 216, w: 960, h: 230, rotation: -14, opacity: 0.85 }, { family: "Anton", size: 250, lineHeight: 0.9, color: "#1F3A93", maxChars: 14 }), blend: "multiply" },
        { ...text("club-pink", "Display type, pink plate", "CLUB", { x: 300, y: 440, w: 720, h: 230, rotation: -14 }, { family: "Anton", size: 250, lineHeight: 0.9, color: "#FF48B0", maxChars: 14 }), blend: "multiply" },
        { ...text("club-blue", "Display type, blue plate", "CLUB", { x: 308, y: 446, w: 720, h: 230, rotation: -14, opacity: 0.85 }, { family: "Anton", size: 250, lineHeight: 0.9, color: "#1F3A93", maxChars: 14 }), blend: "multiply" },
        // Off on purpose: the yellow disc sits off the photo's centre and runs into the bottom margin.
        piece("disc", "Colour block", { x: 118, y: 878, w: 420, h: 420 }, { kind: "ellipse" }, solid("#FFE800"), { blend: "multiply" }),
        treated(photo("photo", "Photo", { x: col(0), y: 820, w: 420, h: 420 }, "ellipse"), { duotone: { light: "#F5F1E8", dark: "#1F3A93" }, contrast: 0.1 }),
        piece("sparkle", "Sparkle", { x: 420, y: 790, w: 110, h: 110, rotation: 10 }, path(SPARKLE_PATH), solid("#FF48B0"), { blend: "multiply" }),
        text("aside", "Hand note", "bring a friend", { x: 640, y: 724, w: 320, h: 60, rotation: -6 }, { family: "Caveat", weight: 700, size: 48, color: "#FF48B0", maxChars: 28 }),
        piece("arrow", "Pen arrow", { x: 560, y: 760, w: 110, h: 90, rotation: 160 }, path(PEN_ARROW_PATH), null, { stroke: { color: "#FF48B0", width: 4 } }),
        text("menu", "Menu", "01  Burnt tomato soup\n02  Hand-cut pappardelle\n03  Lemon olive oil cake", { x: col(6), y: 900, w: span(6), h: 110 }, { family: "JetBrains Mono", weight: 500, size: 19, lineHeight: 1.7, color: "#1F3A93", maxChars: 120 }),
        text("when", "When", "Every Tuesday, 7.30 pm", { x: col(6), y: 1040, w: span(6), h: 64 }, { family: "Instrument Serif", italic: true, size: 50, color: "#1F3A93", maxChars: 36 }),
        text("book", "Booking", "Book a seat: @yourkitchen", { x: col(6), y: 1120, w: span(6), h: 30 }, { family: "JetBrains Mono", weight: 600, size: 18, color: "#FF48B0", maxChars: 40 }),
        textureLayer("texture", "grain", "#1F1F1F", 0.16, PORTRAIT),
      ],
    }),
    template({
      id: "portrait-chrome-note",
      photos: ["portrait-bw"],
      title: "Chrome Note",
      format: "ig-portrait",
      category: "quotes-tips",
      tags: ["collage", "quote", "chrome", "oxblood", "editorial"],
      background: solid("#E4E1DC"),
      nodes: [
        piece("block", "Colour block", { x: 484, y: 144, w: 280, h: 380 }, path(ARCH), solid("#6B1E23")),
        treated(photo("photo", "Photo", { x: 460, y: 120, w: 280, h: 380 }, "arch"), { contrast: 0.2, grain: 0.35 }),
        // A chrome object: hard-stop metal bands, not a soft gradient.
        piece("chrome", "Chrome sparkle", { x: 690, y: 84, w: 150, h: 150, rotation: 8 }, path(SPARKLE_PATH), linear(160, "#FFFFFF", "#9AA0A6", "#F2F3F5", "#4E545A", "#D7DADF")),
        // Off on purpose: the small chrome sparkle sits on the quote's first word.
        piece("chrome-2", "Chrome sparkle", { x: 252, y: 548, w: 64, h: 64, rotation: -10 }, path(SPARKLE_PATH), linear(200, "#FFFFFF", "#8E9399", "#EDEFF1", "#5B6066")),
        text("quote", "Quote", "Make the thing\nyou wish someone\nhad made for you.", { x: 220, y: 580, w: 760, h: 320 }, { family: "Instrument Serif", size: 92, lineHeight: 1.02, color: "#1B1B1B", align: "center", maxChars: 90 }),
        piece("underline", "Pen underline", { x: 420, y: 920, w: 360, h: 44 }, path(SCRIBBLE_PATH), null, { stroke: { color: "#6B1E23", width: 3 } }),
        text("source", "Attribution", "FROM THE STUDIO WALL", { x: 400, y: 990, w: 400, h: 28 }, { family: "JetBrains Mono", weight: 600, size: 18, letterSpacing: 3, color: "#6B1E23", align: "center", maxChars: 32 }),
        piece("asterisk", "Asterisk", { x: 576, y: 1060, w: 48, h: 48 }, path(ASTERISK_PATH), null, { stroke: { color: "#6B1E23", width: 4 } }),
        text("series", "Series", "No. 12 in a series of notes to self", { x: col(0), y: 1244, w: span(7), h: 30 }, { family: "JetBrains Mono", size: 16, color: "#1B1B1B", maxChars: 48 }),
        text("handle", "Handle", "@yourhandle", { x: col(8), y: 1244, w: span(4), h: 30 }, { family: "JetBrains Mono", weight: 600, size: 16, color: "#6B1E23", align: "right", maxChars: 30 }),
        textureLayer("texture", "scanlines", "#1B1B1B", 0.1, PORTRAIT),
      ],
    }),
    template({
      id: "portrait-summer-edit",
      photos: ["fashion-model"],
      title: "Summer Edit",
      format: "ig-portrait",
      category: "sales",
      tags: ["collage", "sale", "fashion", "acid", "editorial"],
      background: solid("#EFE9DD"),
      nodes: [
        text("eyebrow", "Eyebrow", "THE SUMMER EDIT", { x: col(0), y: 84, w: span(6), h: 28 }, { family: "JetBrains Mono", weight: 600, size: 18, letterSpacing: 3, color: "#141414", maxChars: 30 }),
        text("headline", "Display type", "LINEN SEASON", { x: col(0), y: 124, w: span(12), h: 160 }, { family: "Anton", size: 168, lineHeight: 0.95, color: "#141414", maxChars: 20 }),
        { ...text("subhead", "Subhead", "is open.", { x: col(0), y: 292, w: span(6), h: 84 }, { family: "Instrument Serif", italic: true, size: 72, color: "#141414", maxChars: 24 }), highlight: { color: "#C8F03C" } },
        treated(photo("photo", "Photo", { x: 0, y: 420, w: 1080, h: 590 }), { contrast: 0.12, saturation: -0.2, grain: 0.2 }),
        piece("edge-top", "Torn edge", { x: -20, y: 396, w: 1120, h: 56 }, path(TORN_STRIP_PATH), solid("#EFE9DD"), { texture: { kind: "paper", color: "#A89A82", scale: 1 } }),
        piece("edge-bottom", "Torn edge", { x: -20, y: 980, w: 1120, h: 56, rotation: 180 }, path(TORN_STRIP_PATH), solid("#EFE9DD"), { texture: { kind: "paper", color: "#A89A82", scale: 1 } }),
        piece("tape", "Washi tape", { x: 40, y: 430, w: 200, h: 56, rotation: -10, opacity: 0.85 }, path(WASHI_PATH), solid("#FF4F1F"), { blend: "multiply" }),
        // Off on purpose: the sticker straddles the photo band and cuts into the headline band.
        ellipse("sticker", "Sticker", { x: 800, y: 330, w: 220, h: 220 }, solid("#C8F03C")),
        text("sticker-text", "Sticker text", "NEW IN", { x: 820, y: 404, w: 180, h: 70, rotation: -8 }, { family: "Anton", size: 58, color: "#141414", align: "center", maxChars: 10 }),
        text("body", "Body", "Linen shirts, wide trousers and sun hats.", { x: col(0), y: 1064, w: span(7), h: 130 }, { family: "Instrument Serif", size: 56, lineHeight: 1.05, color: "#141414", maxChars: 70 }),
        text("details", "Details", "IN STORE AND ONLINE\nFROM FRIDAY", { x: col(8), y: 1070, w: span(4), h: 64 }, { family: "JetBrains Mono", weight: 600, size: 18, lineHeight: 1.6, color: "#141414", align: "right", maxChars: 48 }),
        text("handle", "Handle", "@yourstore", { x: col(8), y: 1244, w: span(4), h: 30 }, { family: "JetBrains Mono", weight: 600, size: 18, color: "#FF4F1F", align: "right", maxChars: 30 }),
        textureLayer("texture", "halftone", "#141414", 0.12, PORTRAIT),
      ],
    }),
    ...collageLibrary(),
    ...studioLibrary(),
    ...editorialLibrary(),

    template({
      id: "domain-real-estate",
      title: "Sunlit Residence Listing",
      format: "ig-post",
      category: "real-estate",
      tags: ["property", "home", "architecture", "listing"],
      background: solid("#F6F4EF"),
      photos: ["modern-building"],
      nodes: [
        photo("p1", "Property exterior", { x: 64, y: 64, w: 952, h: 620 }, "rect", 24),
        text("tag", "Label", "NEW LISTING", { x: 64, y: 724, w: 320, h: 42 }, { family: "Inter", weight: 700, size: 22, letterSpacing: 4, color: "#6B655D", maxChars: 20 }),
        text("h1", "Headline", "42 Cedar Courtyards", { x: 64, y: 774, w: 952, h: 86 }, { family: "DM Serif Display", size: 64, color: "#1C1B18", maxChars: 34 }),
        text("meta", "Details", "3 Bed · 2.5 Bath · 1,980 sq ft · Open Saturday 11 AM", { x: 64, y: 882, w: 952, h: 64 }, { family: "Inter", weight: 500, size: 26, color: "#4D4841", maxChars: 64 }),
      ],
    }),

    template({
      id: "domain-hospitality",
      title: "Coastal Escape Stay",
      format: "ig-story",
      category: "hospitality",
      tags: ["hotel", "resort", "travel", "stay"],
      background: solid("#111D24"),
      photos: ["ocean-waves"],
      nodes: [
        photo("p1", "Ocean view", { x: 0, y: 0, w: 1080, h: 1920 }),
        rect("scrim", "Shade", { x: 0, y: 1080, w: 1080, h: 840 }, linear(180, "#0D171D00", "#0D171DE6")),
        text("eyebrow", "Eyebrow", "SEASIDE SUITES", { x: 88, y: 1320, w: 904, h: 44 }, { family: "Inter", weight: 600, size: 24, letterSpacing: 5, color: "#C6DCE6", maxChars: 28 }),
        text("h1", "Headline", "Wake up beside the tide", { x: 88, y: 1380, w: 904, h: 210 }, { family: "Playfair Display", weight: 700, size: 84, lineHeight: 1.08, color: "#FFFFFF", maxChars: 42 }),
        text("cta", "Callout", "Late autumn stays open for booking", { x: 88, y: 1640, w: 904, h: 64 }, { family: "Inter", size: 30, color: "#DCE9EE", maxChars: 48 }),
      ],
    }),

    template({
      id: "domain-ecommerce",
      title: "New Drop Sneakers",
      format: "ig-post",
      category: "ecommerce",
      tags: ["store", "product", "shop", "drop"],
      background: solid("#EFEFEF"),
      photos: ["sneakers"],
      nodes: [
        photo("p1", "Product photo", { x: 100, y: 100, w: 880, h: 620 }, "rect", 28),
        text("h1", "Product", "COURT LOW 04", { x: 100, y: 760, w: 880, h: 90 }, { family: "Archivo Black", size: 68, color: "#141414", maxChars: 28 }),
        text("sub", "Offer", "In stock now · Free local delivery this weekend", { x: 100, y: 868, w: 880, h: 72 }, { family: "Inter", weight: 500, size: 28, color: "#525252", maxChars: 56 }),
      ],
    }),

    template({
      id: "domain-local-services",
      title: "Botanical Care & Studio",
      format: "poster",
      category: "local-services",
      tags: ["studio", "service", "plants", "local"],
      background: solid("#EEF2EB"),
      photos: ["plants"],
      nodes: [
        photo("p1", "Plant shelf", { x: 110, y: 120, w: 1020, h: 960 }, "arch"),
        text("h1", "Title", "Greenhouse Care & Repotting", { x: 110, y: 1140, w: 1020, h: 190 }, { family: "DM Serif Display", size: 78, lineHeight: 1.08, color: "#1E3024", align: "center", maxChars: 40 }),
        text("sub", "Schedule", "Home visits every Wednesday and Saturday · Book a slot", { x: 110, y: 1380, w: 1020, h: 90 }, { family: "Inter", weight: 500, size: 32, color: "#435949", align: "center", maxChars: 64 }),
      ],
    }),

    videoTemplate({
      id: "domain-automotive",
      title: "Touring & Service Reel",
      format: "video-landscape",
      category: "automotive",
      tags: ["auto", "garage", "car", "touring"],
      captions: [
        { id: "cap-1", startMs: 200, endMs: 2600, text: "Full 40-point inspection before every trip." },
        { id: "cap-2", startMs: 2800, endMs: 5600, text: "Book your weekend service bay online." },
      ],
      layers: {
        "s1-photo": { camera: { kind: "pan-right", amount: 0.14 } },
        "s1-title": { animation: { in: { kind: "slide-left", durationMs: 500, delayMs: 150, easing: "ease-out" }, out: { kind: "none", durationMs: 0, delayMs: 0 } } },
        "s2-title": { timing: { startMs: 200, endMs: null }, animation: { in: { kind: "zoom-in", durationMs: 450, delayMs: 0, easing: "spring" }, out: { kind: "none", durationMs: 0, delayMs: 0 } } },
      },
      scenes: [
        {
          id: "s1",
          name: "Road check",
          durationMs: 2800,
          enter: { kind: "wipe", direction: "left", durationMs: 400 },
          background: solid("#141619"),
          photos: { "s1-photo": "road-trip" },
          nodes: [
            photo("s1-photo", "Road trip", { x: 0, y: 0, w: 1920, h: 1080 }),
            rect("s1-shade", "Shade", { x: 0, y: 0, w: 1920, h: 1080 }, linear(90, "#0E1014CC", "#0E101422")),
            text("s1-title", "Headline", "READY FOR THE OPEN ROAD", { x: 120, y: 260, w: 1120, h: 240 }, { family: "Bebas Neue", size: 132, lineHeight: 1.02, color: "#FFFFFF", maxChars: 34 }),
          ],
        },
        {
          id: "s2",
          name: "Workshop",
          durationMs: 3000,
          enter: { kind: "zoom", direction: "in", durationMs: 400 },
          background: solid("#1B1E23"),
          nodes: [
            text("s2-title", "Offer", "NORTHSIDE AUTO CARE", { x: 200, y: 360, w: 1520, h: 160 }, { family: "Archivo Black", size: 96, color: "#FFFFFF", align: "center", maxChars: 30 }),
            text("s2-sub", "Hours", "Diagnostics · Brakes · Alignment · Mon to Sat", { x: 200, y: 540, w: 1520, h: 72 }, { family: "Inter", size: 36, color: "#B8C0CC", align: "center", maxChars: 56 }),
          ],
        },
      ],
    }),

    videoTemplate({
      id: "domain-fitness",
      title: "Morning Strength Session",
      format: "video-vertical",
      category: "fitness",
      tags: ["gym", "fitness", "strength", "training"],
      captions: [
        { id: "cap-1", startMs: 100, endMs: 2800, text: "Three compound lifts. Forty-five minutes." },
      ],
      layers: {
        "s1-photo": { camera: { kind: "zoom-in", amount: 0.16 } },
        "s1-title": { animation: { in: { kind: "bounce", durationMs: 550, delayMs: 100 }, out: { kind: "none", durationMs: 0, delayMs: 0 } } },
      },
      scenes: [
        {
          id: "s1",
          name: "Workout",
          durationMs: 3000,
          enter: { kind: "blur", durationMs: 400 },
          background: solid("#111315"),
          photos: { "s1-photo": "workout" },
          nodes: [
            photo("s1-photo", "Gym session", { x: 0, y: 0, w: 1080, h: 1920 }),
            rect("s1-shade", "Shade", { x: 0, y: 0, w: 1080, h: 1920 }, linear(180, "#00000099", "#00000033", "#000000CC")),
            text("s1-title", "Title", "6 AM STRENGTH CLUB", { x: 84, y: 260, w: 912, h: 240 }, { family: "Bebas Neue", size: 128, lineHeight: 1, color: "#FFFFFF", maxChars: 28 }),
            text("s1-sub", "Schedule", "Small-group coaching · Trial week open", { x: 84, y: 520, w: 912, h: 72 }, { family: "Inter", weight: 600, size: 32, color: "#E5E7EB", maxChars: 48 }),
          ],
        },
      ],
    }),

    template({
      id: "domain-beauty-salon",
      title: "Botanical Spa Ritual",
      format: "ig-story",
      category: "beauty-salon",
      tags: ["salon", "beauty", "spa", "skincare"],
      background: solid("#F6EFEA"),
      photos: ["flowers-vase"],
      nodes: [
        photo("p1", "Botanicals", { x: 120, y: 220, w: 840, h: 980 }, "arch"),
        text("h1", "Headline", "Calm Skin & Hair Studio", { x: 100, y: 1270, w: 880, h: 180 }, { family: "Playfair Display", weight: 700, size: 72, lineHeight: 1.1, color: "#332924", align: "center", maxChars: 36 }),
        text("sub", "Details", "Facial rituals · Botanical colour · Book online", { x: 100, y: 1490, w: 880, h: 80 }, { family: "Inter", size: 30, color: "#6E5E55", align: "center", maxChars: 54 }),
      ],
    }),

    template({
      id: "domain-healthcare",
      title: "Fresh Nutrition Guide",
      format: "ig-post",
      category: "healthcare",
      tags: ["clinic", "wellness", "health", "nutrition"],
      background: solid("#F3F7F4"),
      photos: ["vegetables"],
      nodes: [
        photo("p1", "Fresh produce", { x: 80, y: 80, w: 920, h: 560 }, "rect", 24),
        text("h1", "Title", "Five seasonal habits for steady energy", { x: 80, y: 688, w: 920, h: 150 }, { family: "Poppins", weight: 700, size: 52, lineHeight: 1.15, color: "#1B3328", maxChars: 48 }),
        text("sub", "Clinic", "Oakridge Preventive Clinic · Weekly note", { x: 80, y: 882, w: 920, h: 64 }, { family: "Inter", weight: 500, size: 26, color: "#4D6B5C", maxChars: 52 }),
      ],
    }),

    template({
      id: "domain-fashion-retail",
      title: "Autumn Rack Edit",
      format: "ig-story",
      category: "fashion-retail",
      tags: ["fashion", "boutique", "lookbook", "apparel"],
      background: solid("#FAF8F5"),
      photos: ["clothes-rack", "fashion-model"],
      nodes: [
        photo("p1", "Boutique rack", { x: 80, y: 120, w: 920, h: 680 }, "rect", 16),
        photo("p2", "Street look", { x: 80, y: 836, w: 460, h: 620 }, "rect", 16),
        text("h1", "Title", "THE LINEN EDIT", { x: 580, y: 900, w: 420, h: 220 }, { family: "Playfair Display", weight: 700, size: 68, lineHeight: 1.05, color: "#1D1B19", maxChars: 24 }),
        text("sub", "Copy", "Tailored layers in sand, slate and espresso. Sizes XS to XXL.", { x: 580, y: 1140, w: 420, h: 180 }, { family: "Inter", size: 28, lineHeight: 1.35, color: "#57524C", maxChars: 72 }),
      ],
    }),

    template({
      id: "domain-pets",
      title: "Trail Companions Day",
      format: "ig-post",
      category: "pets",
      tags: ["pets", "dogs", "vet", "outdoors"],
      background: solid("#F4F1EA"),
      photos: ["forest-trail"],
      nodes: [
        photo("p1", "Trail walk", { x: 90, y: 90, w: 900, h: 580 }, "rect", 24),
        text("h1", "Headline", "Weekend Pack Walk & Checkup", { x: 90, y: 710, w: 900, h: 140 }, { family: "Bricolage Grotesque", weight: 700, size: 56, lineHeight: 1.12, color: "#26231E", maxChars: 42 }),
        text("sub", "Info", "Sunday 8:30 AM · Pinecrest Gate · All breeds welcome", { x: 90, y: 880, w: 900, h: 64 }, { family: "Inter", weight: 500, size: 26, color: "#5D574C", maxChars: 58 }),
      ],
    }),

    template({
      id: "domain-saas-tech",
      title: "Product Launch Roadmap",
      format: "presentation",
      category: "saas-tech",
      tags: ["saas", "startup", "software", "product"],
      background: solid("#0F1218"),
      photos: ["team-office"],
      nodes: [
        photo("p1", "Engineering team", { x: 1020, y: 140, w: 760, h: 800 }, "rect", 24),
        text("tag", "Eyebrow", "Q4 RELEASE BRIEF", { x: 140, y: 220, w: 760, h: 48 }, { family: "Space Grotesk", weight: 600, size: 26, letterSpacing: 4, color: "#94A3B8", maxChars: 28 }),
        text("h1", "Headline", "Ship faster with shared workflows", { x: 140, y: 300, w: 780, h: 280 }, { family: "Space Grotesk", weight: 700, size: 84, lineHeight: 1.06, color: "#F8FAFC", maxChars: 44 }),
        text("sub", "Summary", "Automated checks, live team reviews, and zero-downtime rollouts.", { x: 140, y: 630, w: 760, h: 140 }, { family: "Inter", size: 32, lineHeight: 1.35, color: "#CBD5E1", maxChars: 80 }),
      ],
    }),

    template({
      id: "domain-education",
      title: "Study Cohort Thumbnail",
      format: "yt-thumbnail",
      category: "education",
      tags: ["course", "school", "study", "lecture"],
      background: solid("#FAF6EE"),
      photos: ["books", "graduate"],
      nodes: [
        photo("p1", "Books", { x: 640, y: 60, w: 580, h: 600 }, "rect", 20),
        photo("p2", "Student", { x: 64, y: 420, w: 220, h: 220 }, "ellipse"),
        text("h1", "Title", "SYSTEM DESIGN IN 6 LESSONS", { x: 64, y: 90, w: 530, h: 260 }, { family: "Poppins", weight: 800, size: 62, lineHeight: 1.08, color: "#1C1A17", maxChars: 36 }),
        text("sub", "Subhead", "Cohort starts Monday · Open syllabus", { x: 310, y: 490, w: 300, h: 90 }, { family: "Inter", weight: 600, size: 24, lineHeight: 1.25, color: "#4D463D", maxChars: 44 }),
      ],
    }),

    template({
      id: "domain-legal-finance",
      title: "Advisory & Wealth Brief",
      format: "linkedin-banner",
      category: "legal-finance",
      tags: ["finance", "legal", "advisory", "corporate"],
      background: solid("#16202A"),
      photos: ["speaker"],
      nodes: [
        photo("p1", "Advisor portrait", { x: 64, y: 58, w: 280, h: 280 }, "ellipse"),
        text("h1", "Firm", "KAVYA RAO · TAX & CORPORATE COUNSEL", { x: 400, y: 112, w: 1100, h: 86 }, { family: "Inter", weight: 700, size: 42, letterSpacing: 1.5, color: "#FFFFFF", maxChars: 48 }),
        text("sub", "Tagline", "Clear compliance, cross-border filings, and quarterly reviews.", { x: 400, y: 210, w: 1100, h: 64 }, { family: "Inter", size: 28, color: "#B8C7D4", maxChars: 68 }),
      ],
    }),

    template({
      id: "domain-newsletters",
      title: "Sunday Morning Dispatch",
      format: "ig-post",
      category: "newsletters",
      tags: ["newsletter", "digest", "writing", "issue"],
      background: solid("#FCFBF7"),
      photos: ["coffee-cup"],
      nodes: [
        photo("p1", "Coffee cup", { x: 100, y: 90, w: 880, h: 480 }, "rect", 16),
        text("eyebrow", "Issue", "ISSUE 48 · SUNDAY DISPATCH", { x: 100, y: 616, w: 880, h: 44 }, { family: "Inter", weight: 700, size: 22, letterSpacing: 4, color: "#6E675F", maxChars: 36 }),
        text("h1", "Headline", "Five essays worth reading with coffee", { x: 100, y: 676, w: 880, h: 160 }, { family: "Lora", weight: 700, size: 58, lineHeight: 1.15, color: "#1F1D1A", maxChars: 48 }),
        text("sub", "Byline", "Notes on craft, architecture and quiet tools.", { x: 100, y: 868, w: 880, h: 64 }, { family: "Inter", size: 26, color: "#5C564E", maxChars: 58 }),
      ],
    }),

    template({
      id: "domain-weddings",
      title: "Evening Garden Vows",
      format: "invitation",
      category: "weddings",
      tags: ["wedding", "vows", "ceremony", "invitation"],
      background: solid("#F8F4EC"),
      photos: ["wedding-couple"],
      nodes: [
        photo("p1", "Couple", { x: 240, y: 160, w: 1020, h: 1120 }, "arch"),
        text("h1", "Names", "Meera & Rohan", { x: 160, y: 1360, w: 1180, h: 160 }, { family: "Dancing Script", weight: 700, size: 120, color: "#2F2721", align: "center", maxChars: 28 }),
        text("sub", "Details", "Invite you to celebrate their wedding\nSaturday, 22 November · 5:30 PM · Jaipur", { x: 160, y: 1560, w: 1180, h: 180 }, { family: "Lora", size: 40, lineHeight: 1.4, color: "#5B4E44", align: "center", maxChars: 96 }),
      ],
    }),

    template({
      id: "domain-sports-clubs",
      title: "Alpine Trail Club Run",
      format: "poster",
      category: "sports-clubs",
      tags: ["running", "club", "sports", "trail"],
      background: solid("#151C24"),
      photos: ["sunrise-mountains"],
      nodes: [
        photo("p1", "Mountain sunrise", { x: 80, y: 80, w: 1080, h: 1020 }, "rect", 24),
        text("h1", "Club", "DAWN RIDGE 12K", { x: 80, y: 1160, w: 1080, h: 150 }, { family: "Bebas Neue", size: 124, color: "#FFFFFF", maxChars: 24 }),
        text("sub", "Details", "Sunday 6:00 AM · Basecamp Trailhead · Pace groups 5:00 to 6:30", { x: 80, y: 1350, w: 1080, h: 120 }, { family: "Inter", weight: 500, size: 32, lineHeight: 1.3, color: "#C5D2DF", maxChars: 72 }),
      ],
    }),

    videoTemplate({
      id: "domain-music-audio",
      title: "Studio Podcast Teaser",
      format: "video-vertical",
      category: "music-audio",
      tags: ["podcast", "music", "audio", "episode"],
      captions: [
        { id: "cap-1", startMs: 200, endMs: 2600, text: "How independent studios record live sessions." },
      ],
      layers: {
        "s1-photo": { camera: { kind: "zoom-out", amount: 0.14 } },
        "s1-title": { animation: { in: { kind: "pop", durationMs: 500, delayMs: 120 }, out: { kind: "none", durationMs: 0, delayMs: 0 } } },
      },
      scenes: [
        {
          id: "s1",
          name: "Podcast clip",
          durationMs: 3000,
          enter: { kind: "dissolve", durationMs: 400 },
          background: solid("#16131A"),
          photos: { "s1-photo": "podcast-mic" },
          nodes: [
            photo("s1-photo", "Studio mic", { x: 90, y: 160, w: 900, h: 1040 }, "rect", 28),
            text("s1-title", "Title", "SOUNDCHECK PODCAST", { x: 90, y: 1260, w: 900, h: 180 }, { family: "Space Grotesk", weight: 700, size: 78, lineHeight: 1.06, color: "#FFFFFF", align: "center", maxChars: 30 }),
            text("s1-sub", "Episode", "Episode 19 · Out now everywhere", { x: 90, y: 1470, w: 900, h: 64 }, { family: "Inter", size: 30, color: "#C7C2CE", align: "center", maxChars: 42 }),
          ],
        },
      ],
    }),

    template({
      id: "domain-gaming-streams",
      title: "Late Night Live Stream",
      format: "yt-thumbnail",
      category: "gaming-streams",
      tags: ["gaming", "stream", "live", "esports"],
      background: solid("#12131A"),
      photos: ["concert"],
      nodes: [
        photo("p1", "Stage glow", { x: 0, y: 0, w: 1280, h: 720 }),
        rect("shade", "Shade", { x: 0, y: 0, w: 1280, h: 720 }, linear(90, "#0B0C12E0", "#0B0C1240")),
        text("h1", "Headline", "FINALS NIGHT LIVE", { x: 80, y: 190, w: 860, h: 220 }, { family: "Archivo Black", size: 92, lineHeight: 1.04, color: "#FFFFFF", maxChars: 24 }),
        text("sub", "Subhead", "8 PM IST · Co-op run + viewer matches", { x: 80, y: 430, w: 820, h: 64 }, { family: "Inter", weight: 600, size: 30, color: "#E2E8F0", maxChars: 46 }),
      ],
    }),

    template({
      id: "domain-photography",
      title: "Monochrome Portrait Series",
      format: "ig-post",
      category: "photography",
      tags: ["photography", "portfolio", "portrait", "gallery"],
      background: solid("#181818"),
      photos: ["portrait-bw"],
      nodes: [
        photo("p1", "Portrait", { x: 140, y: 100, w: 800, h: 660 }, "rect", 4),
        text("h1", "Series", "STUDIES IN LIGHT · 2026", { x: 140, y: 808, w: 800, h: 68 }, { family: "Inter", weight: 600, size: 32, letterSpacing: 4, color: "#F5F5F5", align: "center", maxChars: 34 }),
        text("sub", "Credit", "35mm Silver Gelatin · Exhibition Print Series", { x: 140, y: 888, w: 800, h: 52 }, { family: "Inter", size: 22, color: "#A3A3A3", align: "center", maxChars: 56 }),
      ],
    }),

    template({
      id: "domain-nonprofit",
      title: "Clean Coast Community Drive",
      format: "poster",
      category: "nonprofit",
      tags: ["nonprofit", "volunteer", "community", "cause"],
      background: solid("#F2F6F7"),
      photos: ["sea-swim"],
      nodes: [
        photo("p1", "Coastline", { x: 90, y: 90, w: 1060, h: 920 }, "rect", 24),
        text("h1", "Headline", "Clean Coast Saturday", { x: 90, y: 1080, w: 1060, h: 150 }, { family: "Poppins", weight: 700, size: 84, color: "#122C34", maxChars: 30 }),
        text("sub", "Details", "Bring reusable gloves · 7:00 AM at North Pier · Bags and water provided", { x: 90, y: 1260, w: 1060, h: 120 }, { family: "Inter", weight: 500, size: 32, lineHeight: 1.35, color: "#3A5A64", maxChars: 80 }),
      ],
    }),
  ];
}
