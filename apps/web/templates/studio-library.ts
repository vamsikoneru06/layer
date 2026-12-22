/**
 * The studio set: magazine covers, fashion posters, presentation slides, intro pages, resumes, podcast and vlog
 * thumbnails, save-the-dates, moodboards and a film poster. Each layout is drawn once and coloured by two or three
 * themes, so a layout's variants differ in palette, photos and copy. All copy is original placeholder text.
 */
import type { Doc, FrameNode, Node, TextNode } from "@vash/schema";
import { FORMATS } from "@vash/schema";
import { ARCH, ellipse, linear, path, photo, piece, rect, round, solid, template, text, textureLayer, treated, type Box, type Definition } from "./builders";

type Format = Definition["format"];

export interface Theme {
  id: string;
  label: string;
  bg: string;
  ink: string;
  muted: string;
  accent: string;
  onAccent: string;
  paper: string;
  dark?: boolean;
}

const THEMES = {
  ivory: { id: "ivory", label: "Ivory", bg: "#F3EEE6", ink: "#171513", muted: "#6B645C", accent: "#B4532A", onAccent: "#FBF6EE", paper: "#FFFDF8" },
  noir: { id: "noir", label: "Noir", bg: "#121212", ink: "#F2EFEA", muted: "#A19C95", accent: "#E6D3B8", onAccent: "#121212", paper: "#1D1D1D", dark: true },
  blush: { id: "blush", label: "Blush", bg: "#F1DAD3", ink: "#2B1A17", muted: "#7A5B55", accent: "#8C2F2B", onAccent: "#F8EAE6", paper: "#FBF2EF" },
  sage: { id: "sage", label: "Sage", bg: "#DCE2D3", ink: "#1E2A1F", muted: "#566656", accent: "#2F4A33", onAccent: "#EEF1E9", paper: "#F5F7F1" },
  cobalt: { id: "cobalt", label: "Cobalt", bg: "#E8EBF1", ink: "#0F1A3A", muted: "#56607A", accent: "#2443B8", onAccent: "#F2F4FA", paper: "#FFFFFF" },
  citrus: { id: "citrus", label: "Citrus", bg: "#F4E8C6", ink: "#1D1A12", muted: "#6B6350", accent: "#E0A21B", onAccent: "#1D1A12", paper: "#FFF9E8" },
  signal: { id: "signal", label: "Signal red", bg: "#ECE5DA", ink: "#141414", muted: "#625D56", accent: "#D4291F", onAccent: "#FFF6EE", paper: "#FBF8F2" },
  forest: { id: "forest", label: "Forest", bg: "#17261D", ink: "#EEF0E6", muted: "#A6B2A4", accent: "#D9C27A", onAccent: "#17261D", paper: "#22352A", dark: true },
} satisfies Record<string, Theme>;

// Type. `em` is the face's average glyph width in ems, used to size a line to a column.
interface Face {
  family: string;
  weight?: number;
  italic?: boolean;
  em: number;
  lh: number;
}
export const F = {
  abril: { family: "Abril Fatface", em: 0.7, lh: 0.95 },
  anton: { family: "Anton", em: 0.5, lh: 0.92 },
  bebas: { family: "Bebas Neue", em: 0.42, lh: 0.9 },
  archivo: { family: "Archivo Black", em: 0.78, lh: 0.95 },
  serif: { family: "Instrument Serif", em: 0.42, lh: 0.95 },
  serifItalic: { family: "Instrument Serif", italic: true, em: 0.4, lh: 0.95 },
  playfair: { family: "Playfair Display", weight: 700, em: 0.56, lh: 1.02 },
  playfairItalic: { family: "Playfair Display", italic: true, em: 0.48, lh: 1.05 },
  dm: { family: "DM Serif Display", em: 0.5, lh: 1 },
  lora: { family: "Lora", em: 0.5, lh: 1.45 },
  caveat: { family: "Caveat", weight: 700, em: 0.4, lh: 1.05 },
  script: { family: "Dancing Script", weight: 700, em: 0.46, lh: 1.1 },
  inter: { family: "Inter", em: 0.54, lh: 1.45 },
  interBold: { family: "Inter", weight: 700, em: 0.58, lh: 1.2 },
  montserrat: { family: "Montserrat", weight: 800, em: 0.7, lh: 1 },
  poppins: { family: "Poppins", weight: 600, em: 0.6, lh: 1.15 },
  mono: { family: "JetBrains Mono", weight: 500, em: 0.6, lh: 1.45 },
} satisfies Record<string, Face>;

export const px = Math.round;
const box = (b: Box): Box => ({ ...b, x: px(b.x), y: px(b.y), w: px(b.w), h: px(b.h) });

/** The largest size (capped at `max`) at which the longest line fits `width`. */
function fit(face: Face, content: string, width: number, max: number): number {
  const longest = Math.max(...content.split("\n").map((l) => l.length));
  return px(Math.min(max, width / (longest * face.em * 1.06)));
}
/** Height of `content` set at `size`, with a little room for descenders. */
function tall(face: Face, content: string, size: number): number {
  return Math.ceil(content.split("\n").length * size * face.lh + size * 0.2);
}

type TextOpts = { color: string; align?: TextNode["align"]; tracking?: number; lh?: number; maxChars?: number };

/** A text layer whose box is sized to its content. Pass `size` to fix it, or omit it to fill `w` (capped at `max`). */
export function type(id: string, name: string, face: Face, content: string, at: { x: number; y: number; w: number; size?: number; max?: number; rotation?: number }, o: TextOpts): TextNode {
  const size = at.size ?? fit(face, content, at.w, at.max ?? 400);
  const lh = o.lh ?? face.lh;
  const h = Math.ceil(content.split("\n").length * size * lh + size * 0.2);
  return text(id, name, content, box({ x: at.x, y: at.y, w: at.w, h, rotation: at.rotation }), {
    family: face.family,
    weight: face.weight,
    italic: face.italic,
    size,
    color: o.color,
    align: o.align,
    lineHeight: lh,
    letterSpacing: o.tracking ?? 0,
    maxChars: o.maxChars,
  });
}

/** A paragraph in a fixed box; the engine shrinks the type if the user writes more. */
export function para(id: string, name: string, face: Face, content: string, b: Box, size: number, o: TextOpts): TextNode {
  return text(id, name, content, box(b), {
    family: face.family,
    weight: face.weight,
    italic: face.italic,
    size,
    color: o.color,
    align: o.align,
    lineHeight: o.lh ?? face.lh,
    letterSpacing: o.tracking ?? 0,
    maxChars: o.maxChars ?? Math.max(60, content.length * 2),
  });
}

export const pic = (id: string, b: Box, shape: "rect" | "ellipse" | "arch" = "rect", radius = 0, filters = {}): FrameNode => treated(photo(id, "Photo", box(b), shape, px(radius)), filters);
export const block = (id: string, name: string, b: Box, color: string, radius = 0) => rect(id, name, box(b), solid(color), { radius: px(radius) });
export const line = (id: string, b: Box, color: string) => rect(id, "Rule", box(b), solid(color));
const dot = (id: string, b: Box, color: string) => ellipse(id, "Dot", box(b), solid(color));
export const BW = { saturation: -1, contrast: 0.12 };
export const FILM = { contrast: 0.08, saturation: -0.12, warmth: 0.1 };

/** Thin vertical bars standing in for a cover's barcode block. */
function barcode(id: string, x: number, y: number, w: number, h: number, ink: string, paper: string): Node[] {
  const bars = [2, 1, 3, 1, 1, 2, 4, 1, 2, 1, 3, 2, 1, 1, 3, 1, 2];
  const unit = (w - 16) / bars.reduce((a, b) => a + b * 2, 0);
  const nodes: Node[] = [block(`${id}-bg`, "Barcode card", { x, y, w, h }, paper)];
  let cx = x + 8;
  bars.forEach((b, i) => {
    nodes.push(block(`${id}-bar${i}`, "Barcode bar", { x: cx, y: y + 8, w: Math.max(1, b * unit), h: h - 16 }, ink));
    cx += b * unit * 2;
  });
  return nodes;
}

export const grain = (W: number, H: number, t: Theme, opacity = 0.12) => textureLayer("texture", "grain", t.ink, round(t.dark ? opacity * 0.6 : opacity), { w: W, h: H }, t.dark ? "screen" : "multiply");
export const paperTexture = (W: number, H: number, t: Theme) => textureLayer("texture", "paper", t.ink, t.dark ? 0.08 : 0.14, { w: W, h: H }, t.dark ? "screen" : "multiply");

const size = (format: Format) => ({ W: FORMATS[format].width, H: FORMATS[format].height });

interface Variant {
  theme: Theme;
  format: Format;
  photos: string[];
  /** Copy overrides for this variant. */
  copy?: Record<string, string>;
}

export interface Layout {
  id: string;
  title: string;
  category: string;
  tags: string[];
  copy: Record<string, string>;
  variants: Variant[];
  build: (W: number, H: number, t: Theme, c: Record<string, string>) => { background?: Definition["background"]; nodes: Node[] };
}

// Magazine covers ----------------------------------------------------------------------------------------------------

const coverClassic: Layout = {
  id: "cover-classic",
  title: "Magazine cover",
  category: "covers",
  tags: ["magazine", "cover", "fashion", "editorial"],
  copy: {
    masthead: "MAISON",
    issue: "ISSUE 04  ·  AUTUMN EDITION",
    lead: "The quiet\nconfidence issue",
    l1: "Ten pieces worth\nkeeping for years",
    l2: "Inside the studio of\na young tailor",
    l3: "How to dress for\nslow weekends",
  },
  variants: [
    { theme: THEMES.noir, format: "poster", photos: ["fashion-model"] },
    { theme: THEMES.signal, format: "ig-portrait", photos: ["portrait-bw"], copy: { masthead: "NORTE" } },
    { theme: THEMES.ivory, format: "ig-story", photos: ["speaker"], copy: { masthead: "SALON" } },
  ],
  build(W, H, t, c) {
    const m = px(W * 0.06);
    const u = W / 1080;
    const mast = type("masthead", "Masthead", F.abril, c.masthead!, { x: m, y: m * 0.8, w: W - m * 2, max: 330 * u }, { color: t.dark ? t.ink : t.accent, align: "center" });
    const issueY = mast.transform.y + mast.height / 2;
    const leadSize = px(74 * u);
    const leadH = tall(F.playfair, c.lead!, leadSize);
    const cardW = px(150 * u);
    return {
      nodes: [
        pic("photo", { x: 0, y: 0, w: W, h: H }, "rect", 0, t.id === "noir" ? BW : FILM),
        rect("shade", "Shade", box({ x: 0, y: H * 0.55, w: W, h: H - px(H * 0.55) }), linear(180, "#00000000", "#000000B3")),
        mast,
        type("issue", "Issue line", F.mono, c.issue!, { x: m, y: issueY, w: W - m * 2, size: px(22 * u) }, { color: "#FFFFFF", align: "center", tracking: px(3 * u) }),
        type("line1", "Cover line", F.interBold, c.l1!, { x: m, y: H * 0.34, w: W * 0.36, size: px(30 * u) }, { color: "#FFFFFF", lh: 1.15 }),
        line("rule1", { x: m, y: H * 0.34 + 90 * u, w: 60 * u, h: 4 * u }, t.accent),
        type("line2", "Cover line", F.interBold, c.l2!, { x: m, y: H * 0.34 + 120 * u, w: W * 0.36, size: px(30 * u) }, { color: "#FFFFFF", lh: 1.15 }),
        type("lead", "Lead story", F.playfair, c.lead!, { x: m, y: H - m - leadH - 40 * u, w: W * 0.7, size: leadSize }, { color: "#FFFFFF" }),
        type("line3", "Cover line", F.inter, c.l3!, { x: m, y: H - m - 40 * u, w: W * 0.5, size: px(24 * u) }, { color: "#FFFFFFCC", lh: 1.2 }),
        ...barcode("barcode", W - m - cardW, H - m - cardW * 0.62, cardW, cardW * 0.62, "#111111", "#FFFFFF"),
        grain(W, H, THEMES.noir, 0.1),
      ],
    };
  },
};

const coverSplit: Layout = {
  id: "cover-split",
  title: "Fashion edit cover",
  category: "covers",
  tags: ["magazine", "cover", "fashion", "edit"],
  copy: {
    masthead: "The\nEdit",
    kicker: "Volume 12",
    feature: "Soft tailoring, sharp\nlines and the colours\nof late October",
    list: "01  The new neutrals\n02  Coats that last\n03  Shoes for the city",
    footer: "yourmagazine.com",
  },
  variants: [
    { theme: THEMES.blush, format: "ig-portrait", photos: ["clothes-rack", "sneakers"] },
    { theme: THEMES.sage, format: "poster", photos: ["fashion-model", "flowers-vase"] },
  ],
  build(W, H, t, c) {
    const m = px(W * 0.07);
    const u = W / 1080;
    const colW = W * 0.4;
    const mast = type("masthead", "Masthead", F.serifItalic, c.masthead!, { x: m, y: m, w: colW, max: 300 * u }, { color: t.ink });
    const archW = W - colW - m * 2.4;
    // The arch runs down to the contents list, which sits above the footer.
    const archH = H - m * 2 - 250 * u;
    const archX = W - m - archW;
    const below = mast.transform.y + mast.height / 2 + 30 * u;
    return {
      nodes: [
        pic("photo", { x: archX, y: m, w: archW, h: archH }, "arch", 0, FILM),
        mast,
        type("kicker", "Kicker", F.mono, c.kicker!.toUpperCase(), { x: m, y: below, w: colW, size: px(22 * u) }, { color: t.accent, tracking: px(3 * u) }),
        type("feature", "Feature", F.playfairItalic, c.feature!, { x: m, y: below + 60 * u, w: colW, size: px(34 * u) }, { color: t.ink, lh: 1.2 }),
        pic("photo2", { x: m, y: below + 260 * u, w: colW * 0.8, h: H - m - below - 260 * u }, "rect", 0, FILM),
        line("rule", { x: archX, y: m + archH + 40 * u, w: archW, h: 2 * u }, t.ink),
        type("list", "Contents", F.inter, c.list!, { x: archX, y: m + archH + 70 * u, w: archW, size: px(28 * u) }, { color: t.ink, lh: 1.6 }),
        type("footer", "Web address", F.mono, c.footer!, { x: archX, y: H - m - 30 * u, w: archW, size: px(20 * u) }, { color: t.muted, align: "right" }),
        paperTexture(W, H, t),
      ],
    };
  },
};

// Fashion posters ----------------------------------------------------------------------------------------------------

const fashionStack: Layout = {
  id: "fashion-stack",
  title: "Fashion poster",
  category: "sales",
  tags: ["fashion", "poster", "new season", "shop"],
  copy: { top: "MADE TO", bottom: "BE SEEN", season: "New season collection", note: "Out now in store and online", web: "yourstore.com" },
  variants: [
    { theme: THEMES.signal, format: "poster", photos: ["fashion-model"] },
    { theme: THEMES.noir, format: "ig-story", photos: ["portrait-bw"], copy: { top: "DRESS", bottom: "LOUDER" } },
    { theme: THEMES.citrus, format: "ig-portrait", photos: ["sneakers"], copy: { top: "STEP", bottom: "OUTSIDE" } },
  ],
  build(W, H, t, c) {
    const m = px(W * 0.06);
    const u = W / 1080;
    const top = type("top", "Headline", F.anton, c.top!, { x: m, y: m * 1.6, w: W - m * 2, max: 330 * u }, { color: t.ink, align: "center" });
    const bottomSize = fit(F.anton, c.bottom!, W - m * 2, 330 * u);
    const bottomH = tall(F.anton, c.bottom!, bottomSize);
    const photoTop = top.transform.y + top.height / 2 - 20 * u;
    const photoBottom = H - m * 2 - 60 * u;
    return {
      nodes: [
        type("season", "Season", F.mono, c.season!.toUpperCase(), { x: m, y: m * 0.7, w: W - m * 2, size: px(22 * u) }, { color: t.muted, align: "center", tracking: px(4 * u) }),
        top,
        pic("photo", { x: W * 0.2, y: photoTop, w: W * 0.6, h: photoBottom - photoTop }, "rect", 0, t.dark ? BW : FILM),
        type("bottom", "Headline", F.anton, c.bottom!, { x: m, y: photoBottom - bottomH * 0.85, w: W - m * 2, size: bottomSize }, { color: t.accent, align: "center" }),
        type("note", "Note", F.inter, c.note!, { x: m, y: H - m - 34 * u, w: W * 0.5, size: px(24 * u) }, { color: t.ink }),
        type("web", "Web address", F.mono, c.web!, { x: W * 0.5, y: H - m - 34 * u, w: W * 0.5 - m, size: px(22 * u) }, { color: t.ink, align: "right" }),
        grain(W, H, t),
      ],
    };
  },
};

const fashionEdit: Layout = {
  id: "fashion-arch",
  title: "Lookbook poster",
  category: "sales",
  tags: ["fashion", "lookbook", "edit", "boutique"],
  copy: { title: "The autumn\nlookbook", intro: "Twelve looks for cooler days, made in small runs by our own studio.", looks: "Look 01   Wool overshirt\nLook 02   Pleated trousers\nLook 03   Knit vest", shop: "Visit us at 14 Market Lane" },
  variants: [
    { theme: THEMES.ivory, format: "ig-portrait", photos: ["clothes-rack", "fashion-model", "sneakers"] },
    { theme: THEMES.forest, format: "poster", photos: ["fashion-model", "clothes-rack", "flowers-vase"] },
  ],
  build(W, H, t, c) {
    const m = px(W * 0.07);
    const u = W / 1080;
    const title = type("title", "Title", F.serif, c.title!, { x: m, y: m, w: W * 0.62, max: 190 * u }, { color: t.ink });
    const archTop = title.transform.y + title.height / 2 + 30 * u;
    const archW = W * 0.5;
    const archH = Math.min(H - archTop - m - 130 * u, archW * 1.8);
    const sideX = m + archW + 36 * u;
    const sideW = W - sideX - m;
    const p2 = sideW * 0.95;
    const p3 = sideW * 0.7;
    const introY = archTop + p2 + p3 + 50 * u;
    return {
      nodes: [
        title,
        pic("photo", { x: m, y: archTop, w: archW, h: archH }, "arch", 0, FILM),
        pic("photo2", { x: sideX, y: archTop, w: sideW, h: p2 }, "rect", 0, FILM),
        pic("photo3", { x: sideX, y: archTop + p2 + 20 * u, w: sideW, h: p3 }, "rect", 0, FILM),
        para("intro", "Intro", F.inter, c.intro!, { x: sideX, y: introY, w: sideW, h: 110 * u }, px(21 * u), { color: t.ink }),
        type("shop", "Shop line", F.serifItalic, c.shop!, { x: sideX, y: introY + 120 * u, w: sideW, size: px(30 * u) }, { color: t.accent }),
        type("looks", "Looks", F.mono, c.looks!, { x: m, y: archTop + archH + 30 * u, w: archW, size: px(20 * u) }, { color: t.muted }),
        paperTexture(W, H, t),
      ],
    };
  },
};

// Presentation slides ------------------------------------------------------------------------------------------------

const slideTitle: Layout = {
  id: "slide-title",
  title: "Project title slide",
  category: "presentations",
  tags: ["presentation", "slides", "title", "project"],
  copy: { eyebrow: "Final project", title: "Designing a\nquieter city", sub: "A study of shade, seating and walking routes in four neighbourhoods", who: "Presented by Meera Rao", when: "Urban Design 302  ·  May 2027" },
  variants: [
    { theme: THEMES.ivory, format: "presentation", photos: ["modern-building"] },
    { theme: THEMES.cobalt, format: "presentation", photos: ["city-street"], copy: { title: "Moving people,\nnot cars" } },
    { theme: THEMES.noir, format: "presentation", photos: ["arch-window"], copy: { eyebrow: "Thesis defence", title: "Light, stone\nand shadow" } },
  ],
  build(W, H, t, c) {
    const m = 120;
    const photoW = W * 0.4;
    const photoX = W - m - photoW;
    const colW = photoX - m - 80;
    const title = type("title", "Title", F.playfair, c.title!, { x: m, y: 300, w: colW, max: 120 }, { color: t.ink });
    const afterTitle = title.transform.y + title.height / 2 + 36;
    return {
      nodes: [
        block("offset", "Colour block", { x: photoX + 40, y: m + 40, w: photoW, h: H - m * 2 - 40 }, t.accent, 28),
        pic("photo", { x: photoX, y: m, w: photoW, h: H - m * 2 - 40 }, "rect", 28, t.dark ? BW : FILM),
        type("eyebrow", "Eyebrow", F.mono, c.eyebrow!.toUpperCase(), { x: m, y: 220, w: colW, size: 26 }, { color: t.accent, tracking: 4 }),
        title,
        para("sub", "Subtitle", F.inter, c.sub!, { x: m, y: afterTitle, w: colW * 0.9, h: 110 }, 30, { color: t.muted }),
        line("rule", { x: m, y: H - m - 110, w: colW, h: 2 }, t.ink),
        type("who", "Presenter", F.interBold, c.who!, { x: m, y: H - m - 80, w: colW, size: 30 }, { color: t.ink }),
        type("when", "Course and date", F.inter, c.when!, { x: m, y: H - m - 34, w: colW, size: 24 }, { color: t.muted }),
      ],
    };
  },
};

const slidePortfolio: Layout = {
  id: "slide-portfolio",
  title: "Portfolio cover slide",
  category: "presentations",
  tags: ["presentation", "portfolio", "creative", "cover"],
  copy: { left: "Port", right: "folio", name: "Kabir Sethi", role: "Photography and art direction", year: "Selected work 2024 to 2027" },
  variants: [
    { theme: THEMES.citrus, format: "presentation", photos: ["portrait-bw", "mountain-lake", "city-street"] },
    { theme: THEMES.forest, format: "presentation", photos: ["fashion-model", "desert-dunes", "cafe-interior"] },
  ],
  build(W, H, t, c) {
    const m = 100;
    const big = 300;
    const stripY = 360;
    const stripH = 360;
    const gap = 24;
    const pw = (W - m * 2 - gap * 2) / 3;
    return {
      nodes: [
        type("left", "Title, first half", F.archivo, c.left!, { x: m, y: m - 20, w: W * 0.6, size: big }, { color: t.ink }),
        pic("photo1", { x: m, y: stripY, w: pw, h: stripH }, "rect", 0, BW),
        pic("photo2", { x: m + pw + gap, y: stripY, w: pw, h: stripH }, "rect", 0, FILM),
        pic("photo3", { x: m + (pw + gap) * 2, y: stripY, w: pw, h: stripH }, "rect", 0, FILM),
        type("right", "Title, second half", F.archivo, c.right!, { x: W * 0.36, y: stripY + stripH - 70, w: W * 0.64 - m, size: big }, { color: t.accent, align: "right" }),
        type("name", "Name", F.interBold, c.name!, { x: m, y: H - m - 100, w: 700, size: 40 }, { color: t.ink }),
        type("role", "Role", F.inter, c.role!, { x: m, y: H - m - 46, w: 700, size: 28 }, { color: t.muted }),
        type("year", "Years", F.mono, c.year!, { x: m, y: m, w: W - m * 2, size: 22 }, { color: t.muted, align: "right" }),
      ],
    };
  },
};

const slideGrid: Layout = {
  id: "slide-gallery",
  title: "Creative portfolio slide",
  category: "presentations",
  tags: ["presentation", "portfolio", "gallery", "case study"],
  copy: { eyebrow: "Case study 01", title: "A brand for a\nneighbourhood bakery", body: "Logo, packaging and shop signs for a family bakery that has baked on the same street since 1989. The brief: look as warm as the bread smells.", role: "Role: identity, packaging, signage" },
  variants: [
    { theme: THEMES.blush, format: "presentation", photos: ["cafe-interior", "latte-art", "tea-cup"] },
    { theme: THEMES.sage, format: "presentation", photos: ["plants", "vegetables", "coffee-cup"], copy: { title: "Packaging for a\nsmall-batch grocer" } },
  ],
  build(W, H, t, c) {
    const m = 110;
    const colW = 680;
    const gx = m + colW + 80;
    const gw = W - gx - m;
    const gap = 20;
    const half = (H - m * 2 - gap) / 2;
    const title = type("title", "Title", F.dm, c.title!, { x: m, y: 250, w: colW, max: 84 }, { color: t.ink });
    return {
      nodes: [
        type("eyebrow", "Eyebrow", F.mono, c.eyebrow!.toUpperCase(), { x: m, y: 180, w: colW, size: 24 }, { color: t.accent, tracking: 3 }),
        title,
        para("body", "Body", F.inter, c.body!, { x: m, y: title.transform.y + title.height / 2 + 40, w: colW * 0.9, h: 200 }, 28, { color: t.muted }),
        type("role", "Role", F.interBold, c.role!, { x: m, y: H - m - 40, w: colW, size: 24 }, { color: t.ink }),
        pic("photo1", { x: gx, y: m, w: gw * 0.58, h: H - m * 2 }, "rect", 20, FILM),
        pic("photo2", { x: gx + gw * 0.58 + gap, y: m, w: gw * 0.42 - gap, h: half }, "rect", 20, FILM),
        pic("photo3", { x: gx + gw * 0.58 + gap, y: m + half + gap, w: gw * 0.42 - gap, h: half }, "rect", 20, FILM),
      ],
    };
  },
};

const slideAgenda: Layout = {
  id: "slide-agenda",
  title: "Agenda slide",
  category: "presentations",
  tags: ["presentation", "agenda", "contents", "meeting"],
  copy: { title: "Today", i1: "Where we started", i2: "What we learned", i3: "What we built", i4: "What comes next", note: "About 20 minutes, then questions" },
  variants: [
    { theme: THEMES.cobalt, format: "presentation", photos: ["team-office"] },
    { theme: THEMES.signal, format: "presentation", photos: ["books"] },
  ],
  build(W, H, t, c) {
    const m = 120;
    const photoW = W * 0.34;
    const listX = m + photoW + 120;
    const listW = W - listX - m;
    const rowH = 150;
    const nodes: Node[] = [
      pic("photo", { x: 0, y: 0, w: photoW + m, h: H }, "rect", 0, FILM),
      type("title", "Title", F.playfair, c.title!, { x: listX, y: m, w: listW, size: 110 }, { color: t.ink }),
    ];
    ["i1", "i2", "i3", "i4"].forEach((k, i) => {
      const y = 330 + i * rowH;
      nodes.push(
        type(`num${i + 1}`, "Number", F.mono, `0${i + 1}`, { x: listX, y: y + 8, w: 100, size: 30 }, { color: t.accent }),
        type(`item${i + 1}`, "Agenda item", F.dm, c[k]!, { x: listX + 110, y, w: listW - 110, size: 54 }, { color: t.ink }),
        line(`rule${i + 1}`, { x: listX, y: y + rowH - 34, w: listW, h: 2 }, t.ink),
      );
    });
    nodes.push(type("note", "Note", F.inter, c.note!, { x: listX, y: H - m + 10, w: listW, size: 26 }, { color: t.muted }));
    return { nodes };
  },
};

const slideSection: Layout = {
  id: "slide-section",
  title: "Section divider slide",
  category: "presentations",
  tags: ["presentation", "section", "chapter", "divider"],
  copy: { num: "02", title: "What we\nlearned", sub: "Interviews with 40 shop owners over six weeks" },
  variants: [
    { theme: THEMES.noir, format: "presentation", photos: ["portrait-bw"] },
    { theme: THEMES.citrus, format: "presentation", photos: ["vegetables"] },
  ],
  build(W, H, t, c) {
    const m = 120;
    const half = W / 2;
    return {
      nodes: [
        pic("photo", { x: half, y: 0, w: half, h: H }, "rect", 0, t.dark ? BW : FILM),
        type("num", "Number", F.anton, c.num!, { x: m, y: m - 30, w: half - m * 2, size: 320 }, { color: t.accent }),
        type("title", "Title", F.playfair, c.title!, { x: m, y: 520, w: half - m * 1.5, max: 110 }, { color: t.ink }),
        para("sub", "Subtitle", F.inter, c.sub!, { x: m, y: H - m - 80, w: half - m * 2, h: 90 }, 28, { color: t.muted }),
      ],
    };
  },
};

const slideThanks: Layout = {
  id: "slide-thanks",
  title: "Thank you slide",
  category: "presentations",
  tags: ["presentation", "thank you", "closing", "contact"],
  copy: { title: "Thank you", sub: "Questions are welcome, now or later.", contact: "meerarao.studio\n@meera.makes\nBengaluru, India" },
  variants: [
    { theme: THEMES.sage, format: "presentation", photos: ["presenter"] },
    { theme: THEMES.blush, format: "presentation", photos: ["speaker"] },
  ],
  build(W, H, t, c) {
    const m = 140;
    const d = 560;
    return {
      nodes: [
        dot("ring", { x: W - m - d - 30, y: (H - d) / 2 + 30, w: d, h: d }, t.accent),
        pic("photo", { x: W - m - d, y: (H - d) / 2, w: d, h: d }, "ellipse", 0, FILM),
        type("title", "Title", F.serifItalic, c.title!, { x: m, y: 280, w: W - m * 2 - d - 120, max: 230 }, { color: t.ink }),
        type("sub", "Subtitle", F.inter, c.sub!, { x: m, y: 560, w: 760, size: 34 }, { color: t.muted }),
        line("rule", { x: m, y: 680, w: 120, h: 4 }, t.accent),
        type("contact", "Contact", F.mono, c.contact!, { x: m, y: 720, w: 760, size: 28 }, { color: t.ink, lh: 1.6 }),
      ],
    };
  },
};

// Intro pages and resumes --------------------------------------------------------------------------------------------

const introHello: Layout = {
  id: "intro-hello",
  title: "About me page",
  category: "resumes",
  tags: ["about me", "intro", "portfolio", "personal"],
  copy: {
    hello: "Hello, I’m Tara.",
    bio: "I design packaging and small brands for food makers. I like clear type, warm colours and labels you can read from across the shop.",
    s1: "Brand identity",
    s2: "Packaging",
    s3: "Illustration",
    links: "tara.design  ·  @tara.draws",
  },
  variants: [
    { theme: THEMES.citrus, format: "presentation", photos: ["books"] },
    { theme: THEMES.cobalt, format: "ig-portrait", photos: ["presenter"], copy: { hello: "Hi, I’m Arjun." } },
    { theme: THEMES.blush, format: "presentation", photos: ["speaker"], copy: { hello: "Hello, I’m Nila." } },
  ],
  build(W, H, t, c) {
    const wide = W > H;
    const u = wide ? 1 : W / 1080;
    const m = px((wide ? 130 : 80) * u);
    const d = px(wide ? 600 : 520 * u);
    const nodes: Node[] = [];
    const px0 = wide ? W - m - d : (W - d) / 2;
    const py0 = wide ? (H - d) / 2 : m;
    nodes.push(dot("halo", { x: px0 - 26 * u, y: py0 + 26 * u, w: d, h: d }, t.accent), pic("photo", { x: px0, y: py0, w: d, h: d }, "ellipse", 0, FILM));
    const colX = m;
    const colW = wide ? W - m * 2 - d - 120 : W - m * 2;
    let y = wide ? 220 : py0 + d + 60 * u;
    const hello = type("hello", "Greeting", F.dm, c.hello!, { x: colX, y, w: colW, max: (wide ? 120 : 110) * u }, { color: t.ink, align: wide ? "left" : "center" });
    nodes.push(hello);
    y = hello.transform.y + hello.height / 2 + 30 * u;
    nodes.push(para("bio", "Bio", F.inter, c.bio!, { x: colX, y, w: colW, h: (wide ? 170 : 150) * u }, px((wide ? 32 : 30) * u), { color: t.muted, align: wide ? "left" : "center" }));
    y += (wide ? 210 : 180) * u;
    const chipW = (colW - 2 * 20 * u) / 3;
    ["s1", "s2", "s3"].forEach((k, i) => {
      const x = colX + i * (chipW + 20 * u);
      nodes.push(
        block(`chip${i + 1}`, "Skill tag", { x, y, w: chipW, h: 64 * u }, t.paper, 14 * u),
        type(`skill${i + 1}`, "Skill", F.interBold, c[k]!, { x: x + 10 * u, y: y + 16 * u, w: chipW - 20 * u, size: px(24 * u) }, { color: t.ink, align: "center" }),
      );
    });
    y += 110 * u;
    nodes.push(type("links", "Links", F.mono, c.links!, { x: colX, y, w: colW, size: px(24 * u) }, { color: t.accent, align: wide ? "left" : "center" }));
    return { nodes: [...nodes, grain(W, H, t, 0.08)] };
  },
};

interface ResumeCopy {
  name: string;
  role: string;
  contact: string;
  profile: string;
  jobs: [string, string, string][];
  education: string;
  skills: string;
  projects: [string, string][];
  languages: string;
}

const RESUMES: Record<string, ResumeCopy> = {
  designer: {
    name: "Ananya Iyer",
    role: "Product Designer",
    contact: "Pune, India\nananya.design\nlinkedin.com/in/yourname",
    profile: "Product designer with six years of work on booking and payments apps. I turn research into simple flows, test them early and write the specs engineers ask for.",
    jobs: [
      ["Senior Product Designer", "Northwind Travel  ·  2024 to now", "Led the redesign of the booking flow and set up the team’s design system."],
      ["Product Designer", "Brightpay  ·  2021 to 2024", "Designed onboarding and card controls for a payments app used across India."],
      ["UX Intern", "Studio Kona  ·  2020", "Ran usability tests and wrote research summaries for client projects."],
    ],
    education: "B.Des, Interaction Design\nNational Institute of Design, 2020",
    skills: "Research\nPrototyping\nDesign systems\nFigma\nWriting specs",
    projects: [
      ["Clinic booking, pro bono", "A booking flow for a free eye clinic, with reminders so fewer people miss visits."],
      ["Type specimen", "A small specimen site for an open-source Devanagari typeface."],
    ],
    languages: "English\nHindi\nMarathi",
  },
  engineer: {
    name: "Rohan Mehta",
    role: "Software Engineer",
    contact: "Hyderabad, India\nrohanmehta.dev\ngithub.com/yourname",
    profile: "Backend engineer who likes boring, reliable systems. I build APIs, data pipelines and the tests that keep them honest.",
    jobs: [
      ["Software Engineer II", "Ledgerly  ·  2023 to now", "Owns the invoicing service; cut report times from minutes to seconds."],
      ["Software Engineer", "Cartwheel Retail  ·  2021 to 2023", "Built the order pipeline and its monitoring for a grocery delivery app."],
      ["Engineering Intern", "OpenMaps Lab  ·  2020", "Wrote tile caching for an open-source maps project."],
    ],
    education: "B.Tech, Computer Science\nState Engineering College, 2021",
    skills: "TypeScript\nGo\nPostgreSQL\nSystem design\nTesting",
    projects: [
      ["Bus times bot", "A chat bot that answers city bus arrival times from the open transit feed."],
      ["Postgres talk", "Spoke at a local meetup about safe schema migrations."],
    ],
    languages: "English\nTelugu\nHindi",
  },
};

function resumeSections(t: Theme, r: ResumeCopy, x: number, y: number, w: number, head: Face, accent: string): Node[] {
  const nodes: Node[] = [];
  const heading = (id: string, label: string, at: number) => {
    nodes.push(type(id, "Section heading", F.mono, label.toUpperCase(), { x, y: at, w, size: 12 }, { color: accent, tracking: 2 }), line(`${id}-rule`, { x, y: at + 24, w, h: 1 }, t.ink));
  };
  heading("h-profile", "Profile", y);
  nodes.push(para("profile", "Profile", F.inter, r.profile, { x, y: y + 38, w, h: 84 }, 13, { color: t.ink, lh: 1.55 }));
  let at = y + 142;
  heading("h-work", "Experience", at);
  at += 42;
  r.jobs.forEach(([title, where, what], i) => {
    nodes.push(
      type(`job${i + 1}-title`, "Job title", head, title, { x, y: at, w, size: 16 }, { color: t.ink }),
      type(`job${i + 1}-where`, "Company and years", F.inter, where, { x, y: at + 25, w, size: 11.5 }, { color: t.muted }),
      para(`job${i + 1}-what`, "What you did", F.inter, what, { x, y: at + 48, w, h: 44 }, 12.5, { color: t.ink, lh: 1.5 }),
    );
    at += 114;
  });
  heading("h-projects", "Projects", at + 6);
  at += 48;
  r.projects.forEach(([title, what], i) => {
    nodes.push(
      type(`project${i + 1}-title`, "Project", head, title, { x, y: at, w, size: 14 }, { color: t.ink }),
      para(`project${i + 1}-what`, "About the project", F.inter, what, { x, y: at + 24, w, h: 40 }, 12.5, { color: t.ink, lh: 1.5 }),
    );
    at += 78;
  });
  heading("h-edu", "Education", at + 6);
  nodes.push(type("education", "Education", F.inter, r.education, { x, y: at + 44, w, size: 12.5 }, { color: t.ink, lh: 1.5 }));
  return nodes;
}

const resumeSidebar: Layout = {
  id: "resume-sidebar",
  title: "Resume with sidebar",
  category: "resumes",
  tags: ["resume", "cv", "job", "sidebar"],
  copy: {},
  variants: [
    { theme: THEMES.forest, format: "document", photos: ["portrait-bw"], copy: { who: "designer" } },
    { theme: THEMES.cobalt, format: "document", photos: ["presenter"], copy: { who: "engineer" } },
  ],
  build(W, H, t, c) {
    const r = RESUMES[c.who!]!;
    const side = 250;
    const pad = 34;
    const sideInk = t.dark ? t.ink : t.onAccent;
    const sideBg = t.dark ? t.paper : t.accent;
    const mainX = side + 44;
    const mainW = W - mainX - 44;
    const d = side - pad * 2;
    return {
      background: solid(t.dark ? "#FBFAF6" : t.paper),
      nodes: [
        block("sidebar", "Sidebar", { x: 0, y: 0, w: side, h: H }, sideBg),
        pic("photo", { x: pad, y: 48, w: d, h: d }, "ellipse", 0, FILM),
        type("h-contact", "Section heading", F.mono, "CONTACT", { x: pad, y: 48 + d + 40, w: d, size: 11 }, { color: sideInk, tracking: 2 }),
        type("contact", "Contact", F.inter, r.contact, { x: pad, y: 48 + d + 66, w: d, size: 11.5 }, { color: sideInk, lh: 1.7 }),
        type("h-skills", "Section heading", F.mono, "SKILLS", { x: pad, y: 48 + d + 180, w: d, size: 11 }, { color: sideInk, tracking: 2 }),
        type("skills", "Skills", F.inter, r.skills, { x: pad, y: 48 + d + 206, w: d, size: 12.5 }, { color: sideInk, lh: 1.8 }),
        type("h-languages", "Section heading", F.mono, "LANGUAGES", { x: pad, y: 48 + d + 350, w: d, size: 11 }, { color: sideInk, tracking: 2 }),
        type("languages", "Languages", F.inter, r.languages, { x: pad, y: 48 + d + 376, w: d, size: 12.5 }, { color: sideInk, lh: 1.8 }),
        type("name", "Name", F.playfair, r.name, { x: mainX, y: 56, w: mainW, max: 46 }, { color: "#141414" }),
        type("role", "Role", F.mono, r.role.toUpperCase(), { x: mainX, y: 120, w: mainW, size: 13 }, { color: t.dark ? t.paper : t.accent, tracking: 3 }),
        ...resumeSections({ ...t, ink: "#1A1A1A", muted: "#5E5E5E" }, r, mainX, 190, mainW, F.interBold, t.dark ? t.paper : t.accent),
      ],
    };
  },
};

const resumeClassic: Layout = {
  id: "resume-classic",
  title: "Classic resume",
  category: "resumes",
  tags: ["resume", "cv", "classic", "serif"],
  copy: {},
  variants: [
    { theme: THEMES.ivory, format: "document", photos: [], copy: { who: "engineer" } },
    { theme: THEMES.signal, format: "document", photos: [], copy: { who: "designer" } },
  ],
  build(W, H, t, c) {
    const r = RESUMES[c.who!]!;
    const m = 64;
    const colW = 180;
    const mainX = m + colW + 36;
    const mainW = W - mainX - m;
    return {
      background: solid(t.paper),
      nodes: [
        type("name", "Name", F.dm, r.name, { x: m, y: 56, w: W - m * 2, max: 52 }, { color: t.ink, align: "center" }),
        type("role", "Role", F.mono, r.role.toUpperCase(), { x: m, y: 126, w: W - m * 2, size: 12 }, { color: t.accent, align: "center", tracking: 4 }),
        type("contact", "Contact", F.inter, r.contact.replaceAll("\n", "   ·   "), { x: m, y: 154, w: W - m * 2, size: 11 }, { color: t.muted, align: "center" }),
        line("top-rule", { x: m, y: 190, w: W - m * 2, h: 2 }, t.ink),
        type("h-skills", "Section heading", F.mono, "SKILLS", { x: m, y: 222, w: colW, size: 12 }, { color: t.accent, tracking: 2 }),
        type("skills", "Skills", F.lora, r.skills, { x: m, y: 252, w: colW, size: 13 }, { color: t.ink, lh: 1.8 }),
        type("h-languages", "Section heading", F.mono, "LANGUAGES", { x: m, y: 410, w: colW, size: 12 }, { color: t.accent, tracking: 2 }),
        type("languages", "Languages", F.lora, r.languages, { x: m, y: 440, w: colW, size: 13 }, { color: t.ink, lh: 1.8 }),
        ...resumeSections(t, r, mainX, 222, mainW, F.dm, t.accent),
      ],
    };
  },
};

const resumeBand: Layout = {
  id: "resume-band",
  title: "Modern resume",
  category: "resumes",
  tags: ["resume", "cv", "modern", "photo"],
  copy: {},
  variants: [
    { theme: THEMES.citrus, format: "document", photos: ["books"], copy: { who: "designer" } },
    { theme: THEMES.sage, format: "document", photos: ["presenter"], copy: { who: "engineer" } },
  ],
  build(W, H, t, c) {
    const r = RESUMES[c.who!]!;
    const m = 56;
    const band = 210;
    const d = 140;
    const colW = 190;
    const mainX = m + colW + 36;
    return {
      background: solid(t.paper),
      nodes: [
        block("band", "Header band", { x: 0, y: 0, w: W, h: band }, t.bg),
        pic("photo", { x: W - m - d, y: (band - d) / 2, w: d, h: d }, "rect", 16, FILM),
        type("name", "Name", F.montserrat, r.name.toUpperCase(), { x: m, y: 58, w: W - m * 2 - d - 30, max: 40 }, { color: t.ink }),
        type("role", "Role", F.inter, r.role, { x: m, y: 116, w: 400, size: 18 }, { color: t.muted }),
        type("h-contact", "Section heading", F.mono, "CONTACT", { x: m, y: band + 40, w: colW, size: 12 }, { color: t.accent, tracking: 2 }),
        type("contact", "Contact", F.inter, r.contact, { x: m, y: band + 68, w: colW, size: 11.5 }, { color: t.ink, lh: 1.7 }),
        type("h-skills", "Section heading", F.mono, "SKILLS", { x: m, y: band + 180, w: colW, size: 12 }, { color: t.accent, tracking: 2 }),
        type("skills", "Skills", F.inter, r.skills, { x: m, y: band + 208, w: colW, size: 12.5 }, { color: t.ink, lh: 1.8 }),
        type("h-languages", "Section heading", F.mono, "LANGUAGES", { x: m, y: band + 350, w: colW, size: 12 }, { color: t.accent, tracking: 2 }),
        type("languages", "Languages", F.inter, r.languages, { x: m, y: band + 378, w: colW, size: 12.5 }, { color: t.ink, lh: 1.8 }),
        ...resumeSections(t, r, mainX, band + 40, W - mainX - m, F.poppins, t.accent),
      ],
    };
  },
};

// Thumbnails ---------------------------------------------------------------------------------------------------------

const thumbPodcast: Layout = {
  id: "thumb-podcast",
  title: "Podcast thumbnail",
  category: "thumbnails",
  tags: ["podcast", "youtube", "thumbnail", "episode"],
  copy: { word: "PODCAST", ep: "EP. 18", guest: "With Priya Nair", topic: "Starting a studio\nwith no savings" },
  variants: [
    { theme: THEMES.signal, format: "yt-thumbnail", photos: ["podcast-mic"] },
    { theme: THEMES.noir, format: "yt-thumbnail", photos: ["speaker"], copy: { word: "TALKS", topic: "What I wish I knew\nat twenty-five" } },
    { theme: THEMES.citrus, format: "yt-thumbnail", photos: ["presenter"], copy: { word: "ON AIR", ep: "EP. 42", guest: "With Dev Malhotra" } },
  ],
  build(W, H, t, c) {
    const m = 48;
    const word = type("word", "Big word", F.anton, c.word!, { x: m, y: 40, w: W - m * 2, max: 420 }, { color: t.accent, align: "center" });
    const pw = 420;
    // The photo sits over the middle of the word, so the word reads as passing behind the subject.
    return {
      nodes: [
        word,
        pic("photo", { x: (W - pw) / 2, y: 150, w: pw, h: H - 150 }, "arch", 0, t.dark ? BW : FILM),
        block("ep-card", "Episode card", { x: m, y: H - m - 70, w: 170, h: 70 }, t.ink, 12),
        type("ep", "Episode", F.anton, c.ep!, { x: m + 10, y: H - m - 60, w: 150, size: 44 }, { color: t.bg, align: "center" }),
        type("topic", "Topic", F.interBold, c.topic!, { x: W - m - 330, y: H - m - 150, w: 330, size: 34 }, { color: t.ink, align: "right" }),
        type("guest", "Guest", F.serifItalic, c.guest!, { x: W - m - 330, y: H - m - 46, w: 330, size: 34 }, { color: t.accent, align: "right" }),
        grain(W, H, t, 0.1),
      ],
    };
  },
};

const thumbVlog: Layout = {
  id: "thumb-mini-vlog",
  title: "Mini vlog thumbnail",
  category: "thumbnails",
  tags: ["vlog", "youtube", "thumbnail", "daily"],
  copy: { title: "mini vlog", day: "DAY 03", sub: "slow mornings, a new café\nand too many books" },
  variants: [
    { theme: THEMES.blush, format: "yt-thumbnail", photos: ["latte-art", "books", "plants"] },
    { theme: THEMES.sage, format: "yt-thumbnail", photos: ["forest-trail", "road-trip", "coffee-cup"], copy: { sub: "a weekend in the hills\nwith no plans" } },
  ],
  build(W, H, t, c) {
    const nodes: Node[] = [];
    const cardW = 330;
    const cards: [number, number, number][] = [
      [215, 350, -7],
      [480, 380, 4],
      [740, 345, -3],
    ];
    cards.forEach(([cx, cy, rot], i) => {
      const h = cardW * 1.18;
      const inset = cardW * 0.06;
      const side = cardW - inset * 2;
      const rad = (rot * Math.PI) / 180;
      const dy = -h / 2 + inset + side / 2;
      nodes.push(
        rect(`card${i + 1}`, "Photo card", box({ x: cx - cardW / 2, y: cy - h / 2, w: cardW, h, rotation: rot }), solid(t.paper)),
        pic(`photo${i + 1}`, { x: cx - dy * Math.sin(rad) - side / 2, y: cy + dy * Math.cos(rad) - side / 2, w: side, h: side, rotation: rot }, "rect", 0, FILM),
      );
    });
    nodes.push(
      piece("tape", "Tape", box({ x: 425, y: 150, w: 110, h: 30, rotation: -4, opacity: 0.85 }), { kind: "rect", cornerRadius: 0 }, solid(t.accent)),
      type("title", "Title", F.script, c.title!, { x: 860, y: 120, w: 380, size: 118 }, { color: t.accent, align: "center", lh: 1 }),
      block("day-card", "Day sticker", { x: 950, y: 400, w: 200, h: 80 }, t.ink, 14),
      type("day", "Day", F.anton, c.day!, { x: 960, y: 410, w: 180, size: 50 }, { color: t.bg, align: "center" }),
      type("sub", "Subtitle", F.caveat, c.sub!, { x: 820, y: 530, w: 420, size: 40 }, { color: t.ink, align: "center" }),
      paperTexture(W, H, t),
    );
    return { nodes };
  },
};

const thumbDaily: Layout = {
  id: "thumb-daily",
  title: "Daily vlog thumbnail",
  category: "thumbnails",
  tags: ["vlog", "youtube", "thumbnail", "travel"],
  copy: { title: "DAILY\nVLOG", ep: "#27", place: "Goa, off season", sub: "Rain, ferries and\nthe best fish curry" },
  variants: [
    { theme: THEMES.cobalt, format: "yt-thumbnail", photos: ["beach-day"] },
    { theme: THEMES.forest, format: "yt-thumbnail", photos: ["snowy-peaks"], copy: { place: "Manali, week two", sub: "Snow, tea and\na broken jeep" } },
  ],
  build(W, H, t, c) {
    const split = 760;
    const colX = split + 50;
    const colW = W - colX - 50;
    return {
      nodes: [
        pic("photo", { x: 0, y: 0, w: split, h: H }, "rect", 0, FILM),
        block("panel", "Panel", { x: split, y: 0, w: W - split, h: H }, t.accent),
        type("ep", "Episode", F.mono, c.ep!, { x: colX, y: 56, w: colW, size: 36 }, { color: t.onAccent }),
        type("title", "Title", F.anton, c.title!, { x: colX, y: 120, w: colW, max: 190 }, { color: t.onAccent }),
        type("place", "Place", F.serifItalic, c.place!, { x: colX, y: 520, w: colW, size: 46 }, { color: t.onAccent }),
        type("sub", "Subtitle", F.interBold, c.sub!, { x: colX, y: 590, w: colW, size: 30 }, { color: t.onAccent, lh: 1.2 }),
      ],
    };
  },
};

// Save the dates -----------------------------------------------------------------------------------------------------

const saveArch: Layout = {
  id: "save-date-arch",
  title: "Save the date",
  category: "invitations",
  tags: ["wedding", "save the date", "invitation", "arch"],
  copy: { kicker: "Save the date", names: "Tara\n& Kabir", date: "14 . 02 . 2027", place: "Udaipur, Rajasthan", note: "Invitation to follow" },
  variants: [
    { theme: THEMES.ivory, format: "invitation", photos: ["wedding-couple"] },
    { theme: THEMES.sage, format: "ig-story", photos: ["couple-sunset"], copy: { names: "Isha\n& Neel", date: "06 . 11 . 2027", place: "Kochi, Kerala" } },
  ],
  build(W, H, t, c) {
    const u = W / 1500;
    const m = px(110 * u);
    const archW = W * 0.62;
    const archH = Math.min(H * 0.46, archW * 1.35);
    const archY = px(H * 0.1);
    const namesY = archY + archH + 50 * u;
    const names = type("names", "Names", F.script, c.names!, { x: m, y: namesY, w: W - m * 2, size: px(200 * u) }, { color: t.ink, align: "center", lh: 1 });
    const after = names.transform.y + names.height / 2;
    return {
      nodes: [
        type("kicker", "Kicker", F.mono, c.kicker!.toUpperCase(), { x: m, y: archY - 90 * u, w: W - m * 2, size: px(34 * u) }, { color: t.accent, align: "center", tracking: px(10 * u) }),
        piece("arch-line", "Arch outline", box({ x: (W - archW) / 2 - 24 * u, y: archY - 24 * u, w: archW + 48 * u, h: archH + 48 * u }), path(ARCH), null, { stroke: { color: t.accent, width: round(3 * u) } }),
        pic("photo", { x: (W - archW) / 2, y: archY, w: archW, h: archH }, "arch", 0, FILM),
        names,
        type("date", "Date", F.playfair, c.date!, { x: m, y: after + 20 * u, w: W - m * 2, size: px(70 * u) }, { color: t.ink, align: "center" }),
        type("place", "Place", F.serifItalic, c.place!, { x: m, y: after + 120 * u, w: W - m * 2, size: px(56 * u) }, { color: t.muted, align: "center" }),
        type("note", "Note", F.mono, c.note!.toUpperCase(), { x: m, y: H - m - 40 * u, w: W - m * 2, size: px(26 * u) }, { color: t.muted, align: "center", tracking: px(6 * u) }),
        paperTexture(W, H, t),
      ],
    };
  },
};

const saveFull: Layout = {
  id: "save-date-photo",
  title: "Photo save the date",
  category: "invitations",
  tags: ["wedding", "save the date", "photo", "engagement"],
  copy: { names: "Mira and Alex", kicker: "are getting married", date: "SATURDAY, 18 SEPTEMBER 2027", place: "The Old Mill, Coorg" },
  variants: [
    { theme: THEMES.noir, format: "invitation", photos: ["couple-sunset"] },
    { theme: THEMES.blush, format: "ig-story", photos: ["wedding-couple"], copy: { names: "Zoya and Sam" } },
  ],
  build(W, H, t, c) {
    const u = W / 1500;
    const m = px(110 * u);
    const names = type("names", "Names", F.serif, c.names!, { x: m, y: H * 0.6, w: W - m * 2, max: 240 * u }, { color: "#FFFFFF", align: "center" });
    const after = names.transform.y + names.height / 2;
    return {
      nodes: [
        pic("photo", { x: 0, y: 0, w: W, h: H }, "rect", 0, t.dark ? BW : FILM),
        rect("shade", "Shade", box({ x: 0, y: H * 0.4, w: W, h: H - px(H * 0.4) }), linear(180, "#00000000", "#000000C0")),
        type("save", "Kicker", F.mono, "SAVE THE DATE", { x: m, y: H * 0.6 - 90 * u, w: W - m * 2, size: px(32 * u) }, { color: "#FFFFFF", align: "center", tracking: px(12 * u) }),
        names,
        type("kicker", "Line", F.serifItalic, c.kicker!, { x: m, y: after + 10 * u, w: W - m * 2, size: px(70 * u) }, { color: "#FFFFFFD9", align: "center" }),
        line("rule", { x: W / 2 - 60 * u, y: after + 130 * u, w: 120 * u, h: 3 * u }, "#FFFFFF"),
        type("date", "Date", F.interBold, c.date!, { x: m, y: after + 170 * u, w: W - m * 2, size: px(40 * u) }, { color: "#FFFFFF", align: "center", tracking: px(4 * u) }),
        type("place", "Place", F.inter, c.place!, { x: m, y: after + 240 * u, w: W - m * 2, size: px(36 * u) }, { color: "#FFFFFFCC", align: "center" }),
        grain(W, H, THEMES.noir, 0.1),
      ],
    };
  },
};

// Moodboards ---------------------------------------------------------------------------------------------------------

const moodBrain: Layout = {
  id: "mood-brain",
  title: "Inside my head collage",
  category: "photo-posts",
  tags: ["moodboard", "collage", "about me", "aesthetic"],
  copy: { head: "what’s on\nmy mind", n1: "morning coffee", n2: "long walks", n3: "film photos", n4: "the sea", n5: "plants", n6: "old books" },
  variants: [
    { theme: THEMES.ivory, format: "ig-post", photos: ["latte-art", "forest-trail", "city-street", "ocean-waves", "plants", "books"] },
    { theme: THEMES.citrus, format: "ig-portrait", photos: ["coffee-cup", "mountain-lake", "concert", "sea-swim", "flowers-vase", "tea-cup"], copy: { n3: "live music", n4: "swimming", n5: "flowers", n6: "slow tea" } },
  ],
  build(W, H, t, c) {
    const u = W / 1080;
    const cw = 250 * u;
    const spots: [number, number, number][] = [
      [0.2, 0.18, -6],
      [0.5, 0.14, 3],
      [0.8, 0.2, -4],
      [0.2, 0.8, 5],
      [0.5, 0.84, -3],
      [0.8, 0.79, 6],
    ];
    const nodes: Node[] = [];
    spots.forEach(([fx, fy, rot], i) => {
      const cx = W * fx;
      const cy = H * fy;
      const h = cw * 1.22;
      const inset = cw * 0.07;
      const side = cw - inset * 2;
      const rad = (rot * Math.PI) / 180;
      const place = (dy: number) => ({ x: cx - dy * Math.sin(rad), y: cy + dy * Math.cos(rad) });
      const pc = place(-h / 2 + inset + side / 2);
      const cc = place(h / 2 - (h - inset - side) / 2);
      nodes.push(
        rect(`card${i + 1}`, "Photo card", box({ x: cx - cw / 2, y: cy - h / 2, w: cw, h, rotation: rot }), solid(t.paper)),
        pic(`photo${i + 1}`, { x: pc.x - side / 2, y: pc.y - side / 2, w: side, h: side, rotation: rot }, "rect", 0, FILM),
        type(`note${i + 1}`, "Caption", F.caveat, c[`n${i + 1}`]!, { x: cc.x - cw * 0.45, y: cc.y - 22 * u, w: cw * 0.9, size: px(34 * u), rotation: rot }, { color: t.ink, align: "center" }),
      );
    });
    const head = type("head", "Headline", F.serifItalic, c.head!, { x: W * 0.12, y: H * 0.5 - 120 * u, w: W * 0.76, max: 150 * u }, { color: t.ink, align: "center" });
    nodes.push(
      dot("blob", { x: W * 0.5 - 300 * u, y: H * 0.5 - 170 * u, w: 600 * u, h: 340 * u }, t.accent),
      { ...head, transform: { ...head.transform, y: round(H * 0.5) } },
      paperTexture(W, H, t),
    );
    return { nodes };
  },
};

const moodGrid: Layout = {
  id: "mood-board",
  title: "Moodboard slide",
  category: "photo-posts",
  tags: ["moodboard", "presentation", "colour", "inspiration"],
  copy: { title: "Moodboard", sub: "Spring campaign, first direction", words: "calm  ·  sunlit  ·  handmade  ·  slow", c1: "#E9DCC6", c2: "#B4532A", c3: "#5B6B4F", c4: "#1F1D1A" },
  variants: [
    { theme: THEMES.ivory, format: "presentation", photos: ["golden-hour", "arch-window", "tea-cup", "plants", "desert-dunes", "cafe-interior"] },
    { theme: THEMES.noir, format: "presentation", photos: ["ocean-waves", "modern-building", "portrait-bw", "snowy-peaks", "city-street", "concert"], copy: { sub: "Night campaign, second direction", words: "cool  ·  sharp  ·  electric  ·  quiet", c1: "#D7DEE6", c2: "#3B6EA8", c3: "#22303F", c4: "#0E0E10" } },
  ],
  build(W, H, t, c) {
    const m = 90;
    const colW = 520;
    const gx = m + colW + 60;
    const gw = W - gx - m;
    const gap = 16;
    const cellW = (gw - gap * 2) / 3;
    const cellH = (H - m * 2 - gap) / 2;
    const nodes: Node[] = [
      type("title", "Title", F.serif, c.title!, { x: m, y: m, w: colW, max: 150 }, { color: t.ink }),
      type("sub", "Subtitle", F.inter, c.sub!, { x: m, y: m + 170, w: colW, size: 28 }, { color: t.muted }),
      type("words", "Keywords", F.mono, c.words!, { x: m, y: m + 240, w: colW, size: 20 }, { color: t.ink }),
    ];
    for (let i = 0; i < 6; i++) {
      const col = i % 3;
      const row = Math.floor(i / 3);
      nodes.push(pic(`photo${i + 1}`, { x: gx + col * (cellW + gap), y: m + row * (cellH + gap), w: cellW, h: cellH }, "rect", 12, FILM));
    }
    ["c1", "c2", "c3", "c4"].forEach((k, i) => {
      const sx = m + i * 128;
      nodes.push(
        ellipse(`swatch${i + 1}`, "Colour swatch", box({ x: sx, y: H - m - 190, w: 100, h: 100 }), solid(c[k]!), { stroke: { color: t.muted, width: 2 } }),
        type(`hex${i + 1}`, "Colour code", F.mono, c[k]!, { x: sx - 4, y: H - m - 70, w: 112, size: 17 }, { color: t.muted, align: "center" }),
      );
    });
    return { nodes };
  },
};

// Film poster --------------------------------------------------------------------------------------------------------

const filmToday: Layout = {
  id: "film-today",
  title: "Film poster",
  category: "events",
  tags: ["film", "poster", "screening", "cinema"],
  copy: { word: "today.", tagline: "A short film about one ordinary, perfect day", credits: "WRITTEN AND DIRECTED BY AMAN JOSHI\nWITH RIYA KAPOOR AND VIKRAM SEN\nMUSIC BY THE LATE TRAINS", date: "Screening Friday, 7 PM  ·  Little Theatre" },
  variants: [
    { theme: THEMES.noir, format: "poster", photos: ["road-trip", "golden-hour", "sea-swim"] },
    { theme: THEMES.citrus, format: "ig-story", photos: ["beach-day", "forest-trail", "city-street"] },
  ],
  build(W, H, t, c) {
    const u = W / 1240;
    const m = px(80 * u);
    const word = type("word", "Title", F.serifItalic, c.word!, { x: m, y: m, w: W - m * 2, max: 420 * u }, { color: t.ink });
    const stripY = word.transform.y + word.height / 2 + 30 * u;
    const stripH = Math.min(H * 0.46, (W - m * 2) * (H / W > 1.6 ? 0.95 : 0.62));
    const frameGap = 18 * u;
    const holeBand = 40 * u;
    const frameH = stripH - holeBand * 2;
    const frameW = (W - m * 2 - 40 * u - frameGap * 2) / 3;
    const nodes: Node[] = [word, block("strip", "Film strip", { x: m, y: stripY, w: W - m * 2, h: stripH }, t.dark ? "#000000" : t.ink)];
    const holes = 14;
    const holeW = (W - m * 2) / holes;
    for (let i = 0; i < holes; i++) {
      nodes.push(
        block(`hole-t${i}`, "Sprocket hole", { x: m + i * holeW + holeW * 0.3, y: stripY + holeBand * 0.3, w: holeW * 0.4, h: holeBand * 0.4 }, t.bg, 3),
        block(`hole-b${i}`, "Sprocket hole", { x: m + i * holeW + holeW * 0.3, y: stripY + stripH - holeBand * 0.7, w: holeW * 0.4, h: holeBand * 0.4 }, t.bg, 3),
      );
    }
    for (let i = 0; i < 3; i++) nodes.push(pic(`photo${i + 1}`, { x: m + 20 * u + i * (frameW + frameGap), y: stripY + holeBand, w: frameW, h: frameH }, "rect", 0, FILM));
    const after = stripY + stripH + 50 * u;
    nodes.push(
      para("tagline", "Tagline", F.playfairItalic, c.tagline!, { x: m, y: after, w: W - m * 2, h: 120 * u }, px(48 * u), { color: t.ink }),
      type("credits", "Credits", F.bebas, c.credits!, { x: m, y: H - m - 230 * u, w: W - m * 2, size: px(40 * u) }, { color: t.muted, align: "center", lh: 1.1, tracking: px(2 * u) }),
      type("date", "Screening", F.mono, c.date!, { x: m, y: H - m - 40 * u, w: W - m * 2, size: px(26 * u) }, { color: t.accent, align: "center" }),
      grain(W, H, t, 0.14),
    );
    return { nodes };
  },
};

const LAYOUTS: readonly Layout[] = [
  coverClassic,
  coverSplit,
  fashionStack,
  fashionEdit,
  slideTitle,
  slidePortfolio,
  slideGrid,
  slideAgenda,
  slideSection,
  slideThanks,
  introHello,
  resumeSidebar,
  resumeClassic,
  resumeBand,
  thumbPodcast,
  thumbVlog,
  thumbDaily,
  saveArch,
  saveFull,
  moodBrain,
  moodGrid,
  filmToday,
];

function assertOnPage(doc: Doc): void {
  for (const n of Object.values(doc.nodes)) {
    if (n.type !== "text" && n.type !== "frame") continue;
    const l = n.transform.x - n.width / 2;
    const t = n.transform.y - n.height / 2;
    if (l < 0 || t < 0 || l + n.width > doc.artboard.width || t + n.height > doc.artboard.height) {
      throw new Error(`${doc.id}: ${n.id} is off the page (${round(l)}, ${round(t)}, ${n.width} × ${n.height})`);
    }
  }
}

export const studioLibrary = (): Doc[] => renderLayouts("s", LAYOUTS);

/** One template per layout and variant, with ids "<prefix>-<layout>-<theme>". */
export function renderLayouts(prefix: string, layouts: readonly Layout[]): Doc[] {
  return layouts.flatMap((layout) =>
    layout.variants.map((v) => {
      const { W, H } = size(v.format);
      const copy = { ...layout.copy, ...v.copy };
      const built = layout.build(W, H, v.theme, copy);
      const doc = template({
        id: `${prefix}-${layout.id}-${v.theme.id}`,
        title: `${layout.title}, ${v.theme.label.toLowerCase()}`,
        format: v.format,
        category: layout.category,
        tags: layout.tags,
        background: built.background ?? solid(v.theme.bg),
        nodes: built.nodes,
        photos: v.photos,
      });
      assertOnPage(doc);
      return doc;
    }),
  );
}
