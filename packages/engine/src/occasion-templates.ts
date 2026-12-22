import {
  createEmptyDoc,
  type Color,
  type Doc,
  type FormatKey,
  type Node,
  type ShapeNode,
  type TextNode,
} from "@vash/schema";
import type { Command } from "./commands";
import type { EditMode } from "./policy";
import { checked, type Plan } from "./selection-utils";
import type { EditorCore } from "./editor-core";
import { newNodeId } from "./insert";

export interface OccasionTheme {
  id: string;
  name: string;
  summary: string;
  background: Color;
  surface: Color;
  border: Color;
  ink: Color;
  muted: Color;
  accent: Color;
  leafAccent: Color;
  badgeFill: Color;
  badgeText: Color;
  displayFont: string;
  bodyFont: string;
  outlineColor: Color;
}

export interface OccasionTemplateDomain {
  id: string;
  title: string;
  kind: "Occasion" | "Domain";
  shortNote: string;
  defaultThemeId: string;
  motif: "botanical" | "frame" | "spark" | "ribbon" | "arch" | "bars";
  kicker: string;
  headline: string;
  subtitle: string;
  detailLine: string;
  footerCta: string;
}

export const OCCASION_THEMES: ReadonlyArray<OccasionTheme> = [
  {
    id: "botanical-ivory",
    name: "Botanical Ivory",
    summary: "Soft pastel cream paper, blush flower accents, fresh mint leaves, clean charcoal outlines",
    background: "#FAF7F2",
    surface: "#FFFFFF",
    border: "#18181B",
    ink: "#18181B",
    muted: "#52525B",
    accent: "#F5CED6",
    leafAccent: "#B7EFC5",
    badgeFill: "#F5CED6",
    badgeText: "#18181B",
    displayFont: "Playfair Display",
    bodyFont: "Inter",
    outlineColor: "#18181B",
  },
  {
    id: "minimal-editorial",
    name: "Minimal Editorial",
    summary: "Gallery white surface, sharp monochrome ink typography, clean hairline borders",
    background: "#F4F4F5",
    surface: "#FFFFFF",
    border: "#18181B",
    ink: "#18181B",
    muted: "#71717A",
    accent: "#E4E4E7",
    leafAccent: "#D4D4D8",
    badgeFill: "#18181B",
    badgeText: "#FFFFFF",
    displayFont: "Instrument Serif",
    bodyFont: "Inter",
    outlineColor: "#18181B",
  },
  {
    id: "midnight-gold",
    name: "Midnight Gold",
    summary: "Deep charcoal evening canvas with warm amber gold highlights and crisp contrast",
    background: "#111216",
    surface: "#1C1E26",
    border: "#EAB308",
    ink: "#F4F4F5",
    muted: "#A1A1AA",
    accent: "#EAB308",
    leafAccent: "#FDE047",
    badgeFill: "#EAB308",
    badgeText: "#111216",
    displayFont: "Playfair Display",
    bodyFont: "Montserrat",
    outlineColor: "#EAB308",
  },
  {
    id: "terracotta-sage",
    name: "Terracotta Sage",
    summary: "Warm sand linen surface paired with terracotta clay and botanical sage green",
    background: "#F6EFEA",
    surface: "#FFFFFF",
    border: "#4A6B5D",
    ink: "#231F20",
    muted: "#5C534E",
    accent: "#C26B4A",
    leafAccent: "#4A6B5D",
    badgeFill: "#C26B4A",
    badgeText: "#FFFFFF",
    displayFont: "Lora",
    bodyFont: "Poppins",
    outlineColor: "#231F20",
  },
  {
    id: "coastal-sky",
    name: "Coastal Sky",
    summary: "Crisp mist backdrop with deep coastal navy text and soft seafoam highlights",
    background: "#F2F6FA",
    surface: "#FFFFFF",
    border: "#1E3A5F",
    ink: "#0F172A",
    muted: "#475569",
    accent: "#99D5C9",
    leafAccent: "#BFDBFE",
    badgeFill: "#1E3A5F",
    badgeText: "#FFFFFF",
    displayFont: "Space Grotesk",
    bodyFont: "Inter",
    outlineColor: "#1E3A5F",
  },
];

export const OCCASION_DOMAINS: ReadonlyArray<OccasionTemplateDomain> = [
  {
    id: "wedding",
    title: "Wedding & Save the Date",
    kind: "Occasion",
    shortNote: "Ceremony invitations, RSVP cards, and reception details",
    defaultThemeId: "botanical-ivory",
    motif: "botanical",
    kicker: "SAVE THE DATE",
    headline: "Ananya & Kabir",
    subtitle: "Join us to celebrate our wedding weekend surrounded by family and friends.",
    detailLine: "NOVEMBER 14, 2026  |  4:00 PM  |  BOTANICAL CONSERVATORY",
    footerCta: "RSVP by October 1",
  },
  {
    id: "birthday",
    title: "Birthday & Milestone",
    kind: "Occasion",
    shortNote: "Party invites, milestone dinners, and greeting cards",
    defaultThemeId: "botanical-ivory",
    motif: "spark",
    kicker: "YOU ARE INVITED",
    headline: "Turning Thirty in Style",
    subtitle: "Cake, music, and good company under the patio lights. Come hungry and ready to celebrate.",
    detailLine: "SATURDAY, MAY 9  |  7:30 PM  |  ORCHARD TERRACE",
    footerCta: "Bring your favorite story",
  },
  {
    id: "festival",
    title: "Festivals & Cultural Wishes",
    kind: "Occasion",
    shortNote: "Warm greetings and open house invites for seasonal celebrations",
    defaultThemeId: "midnight-gold",
    motif: "arch",
    kicker: "SEASON OF LIGHT",
    headline: "Warm Wishes & Joy",
    subtitle: "Celebrating togetherness, gratitude, and bright new beginnings with your loved ones.",
    detailLine: "OPEN HOUSE & DINNER  |  FRIDAY  |  6:30 PM ONWARDS",
    footerCta: "Wishing you peace and light",
  },
  {
    id: "graduation",
    title: "Graduation & Convocation",
    kind: "Occasion",
    shortNote: "Announcement cards, honor roll highlights, and party passes",
    defaultThemeId: "minimal-editorial",
    motif: "ribbon",
    kicker: "CLASS OF 2026",
    headline: "Honors & Next Chapter",
    subtitle: "Four years of late nights, studio critiques, and unforgettable friendships.",
    detailLine: "COMMENCEMENT CEREMONY  |  JUNE 12  |  MAIN AUDITORIUM",
    footerCta: "Celebration dinner follows",
  },
  {
    id: "baby-shower",
    title: "Baby Shower & Welcome",
    kind: "Occasion",
    shortNote: "Soft botanical baby announcements and family welcome cards",
    defaultThemeId: "botanical-ivory",
    motif: "botanical",
    kicker: "LITTLE BLOSSOM",
    headline: "Welcome, Baby Rao",
    subtitle: "A quiet afternoon tea celebrating the newest arrival to our growing family.",
    detailLine: "SUNDAY AFTERNOON  |  2:00 PM  |  SUNROOM LOUNGE",
    footerCta: "Tea, pastries & wishes",
  },
  {
    id: "anniversary",
    title: "Anniversary & Thank You",
    kind: "Occasion",
    shortNote: "Milestone dinner cards and thoughtful thank-you notes",
    defaultThemeId: "terracotta-sage",
    motif: "botanical",
    kicker: "TEN YEARS TOGETHER",
    headline: "Still Our Favorite Chapter",
    subtitle: "Thank you for every memory shared along the road. Here is to many more.",
    detailLine: "ANNIVERSARY DINNER  |  AUGUST 22  |  ATELIER COURTYARD",
    footerCta: "With warmth and gratitude",
  },
  {
    id: "travel",
    title: "Travel & Holiday Postcards",
    kind: "Domain",
    shortNote: "Destination guides, retreat itineraries, and trip recaps",
    defaultThemeId: "coastal-sky",
    motif: "arch",
    kicker: "AUTUMN EXPEDITION",
    headline: "Four Days in Kyoto",
    subtitle: "Morning cedar temples, quiet matcha houses, and lantern walks along the canal.",
    detailLine: "ITINERARY HIGHLIGHTS  |  CHAPTER 03  |  CURATED GUIDE",
    footerCta: "Explore full route map",
  },
  {
    id: "restaurant",
    title: "Restaurant, Cafe & Bakery",
    kind: "Domain",
    shortNote: "Seasonal menus, morning pastry drops, and chef specials",
    defaultThemeId: "terracotta-sage",
    motif: "botanical",
    kicker: "FRESH OUT OF THE OVEN",
    headline: "Weekend Brunch & Pastry Menu",
    subtitle: "Small-batch cardamom buns, stone-milled sourdough toast, and single-origin espresso.",
    detailLine: "SERVED FRIDAY TO SUNDAY  |  8:00 AM TO 2:00 PM",
    footerCta: "Reserve a sunlit table",
  },
  {
    id: "creator-media",
    title: "Podcast, YouTube & Creators",
    kind: "Domain",
    shortNote: "Episode covers, channel announcements, and creator thumbnails",
    defaultThemeId: "minimal-editorial",
    motif: "spark",
    kicker: "EPISODE 42  |  LIVE NOW",
    headline: "How Small Teams Ship Faster",
    subtitle: "An honest conversation on craft, constraints, and keeping software joyful.",
    detailLine: "NEW VIDEO ESSAY  |  32 MINUTES  |  ALL PLATFORMS",
    footerCta: "Watch or listen today",
  },
  {
    id: "tech-saas",
    title: "Tech, SaaS & Product Launch",
    kind: "Domain",
    shortNote: "Release notes, version 2.0 reveals, and product metrics",
    defaultThemeId: "coastal-sky",
    motif: "bars",
    kicker: "VERSION 2.4 RELEASE",
    headline: "Design Workflows Without Friction",
    subtitle: "Faster exports, clean collaboration, and smart presets built for daily creative work.",
    detailLine: "AVAILABLE TODAY  |  FREE & PRO WORKSPACES",
    footerCta: "Try the update now",
  },
  {
    id: "real-estate",
    title: "Real Estate & Architecture",
    kind: "Domain",
    shortNote: "Open house sheets, modern listings, and interior spotlights",
    defaultThemeId: "minimal-editorial",
    motif: "frame",
    kicker: "OPEN HOUSE FEATURE",
    headline: "The Oakridge Courtyard Home",
    subtitle: "Sunlight through double-height cedar windows, custom stone kitchen, and private garden.",
    detailLine: "3 BEDROOMS  |  2,450 SQ FT  |  SUNDAY 11 AM VIEWING",
    footerCta: "Book private tour",
  },
  {
    id: "fashion-beauty",
    title: "Fashion, Beauty & Atelier",
    kind: "Domain",
    shortNote: "Seasonal lookbooks, skincare launches, and boutique drops",
    defaultThemeId: "botanical-ivory",
    motif: "arch",
    kicker: "SPRING ATELIER DROP",
    headline: "Raw Linen & Soft Silk",
    subtitle: "Breathable tailored silhouettes crafted in small ethical batches for everyday wear.",
    detailLine: "LIMITED CAPSULE  |  ONLINE & STUDIO FLAGSHIP",
    footerCta: "Preview the lookbook",
  },
  {
    id: "wellness-fitness",
    title: "Fitness, Yoga & Studio",
    kind: "Domain",
    shortNote: "Morning flow schedules, wellness retreats, and gym passes",
    defaultThemeId: "terracotta-sage",
    motif: "spark",
    kicker: "MORNING PRACTICE",
    headline: "Mobility & Breathwork Session",
    subtitle: "Guided sixty-minute restorative movement designed for busy desk workers.",
    detailLine: "TUESDAYS & THURSDAYS  |  7:00 AM  |  MATS PROVIDED",
    footerCta: "Claim your first class",
  },
  {
    id: "music-arts",
    title: "Concerts, Gallery & Music",
    kind: "Domain",
    shortNote: "Acoustic gig posters, art exhibitions, and album announcements",
    defaultThemeId: "midnight-gold",
    motif: "ribbon",
    kicker: "LIVE ACOUSTIC SET",
    headline: "Paper Lanterns Quartet",
    subtitle: "One intimate evening of strings, piano, and original chamber jazz compositions.",
    detailLine: "DOORS 7:30 PM  |  TOWN HALL PAVILION  |  ALL AGES",
    footerCta: "Limited seated tickets",
  },
  {
    id: "education-workshop",
    title: "Workshops & Certificates",
    kind: "Domain",
    shortNote: "Masterclass cards, cohort syllabus, and completion certificates",
    defaultThemeId: "coastal-sky",
    motif: "ribbon",
    kicker: "HANDS-ON WORKSHOP",
    headline: "Visual Storytelling Fundamentals",
    subtitle: "Master hierarchy, typography, and balanced colour palettes in two practical evenings.",
    detailLine: "OCTOBER COHORT  |  LIVE Q&A + TEMPLATE WORKBOOK",
    footerCta: "Enroll in this cohort",
  },
];

// Clean 0..1 unit-box botanical tulip petal bowl (resembles a warm doodle tulip blossom)
const TULIP_BOWL_PATH = "M 0.16 0.28 C 0.14 0.72 0.28 0.94 0.50 0.94 C 0.72 0.94 0.86 0.72 0.84 0.28 L 0.66 0.44 L 0.50 0.10 L 0.34 0.44 Z";
const TULIP_STEM_PATH = "M 0.50 0.02 L 0.50 0.96";
const TULIP_LEAF_LEFT = "M 0.48 0.62 C 0.24 0.60 0.10 0.36 0.12 0.18 C 0.32 0.20 0.46 0.40 0.48 0.62 Z";
const TULIP_LEAF_RIGHT = "M 0.52 0.74 C 0.76 0.72 0.90 0.48 0.88 0.30 C 0.68 0.32 0.54 0.52 0.52 0.74 Z";
const ARCH_DOOR_PATH = "M 0.10 0.98 L 0.10 0.46 C 0.10 0.16 0.30 0.04 0.50 0.04 C 0.70 0.04 0.90 0.16 0.90 0.46 L 0.90 0.98 Z";
const FOUR_SPARK_PATH = "M 0.50 0.04 C 0.54 0.36 0.64 0.46 0.96 0.50 C 0.64 0.54 0.54 0.64 0.50 0.96 C 0.46 0.64 0.36 0.54 0.04 0.50 C 0.36 0.46 0.46 0.36 0.50 0.04 Z";
const RIBBON_BANNER_PATH = "M 0.04 0.20 L 0.96 0.20 L 0.90 0.50 L 0.96 0.80 L 0.04 0.80 L 0.10 0.50 Z";

export function themeById(themeId: string): OccasionTheme {
  return OCCASION_THEMES.find((t) => t.id === themeId) ?? OCCASION_THEMES[0]!;
}

export function occasionById(occasionId: string): OccasionTemplateDomain {
  return OCCASION_DOMAINS.find((d) => d.id === occasionId) ?? OCCASION_DOMAINS[0]!;
}

function shapeNode(opts: Partial<ShapeNode> & { name: string; x: number; y: number; w: number; h: number }): ShapeNode {
  return {
    id: newNodeId(),
    type: "shape",
    name: opts.name,
    transform: { x: Math.round(opts.x), y: Math.round(opts.y), rotation: 0, scaleX: 1, scaleY: 1 },
    width: Math.max(4, Math.round(opts.w)),
    height: Math.max(4, Math.round(opts.h)),
    opacity: opts.opacity ?? 1,
    visible: true,
    lock: "free",
    geometry: opts.geometry ?? { kind: "rect", cornerRadius: 16 },
    fill: opts.fill !== undefined ? opts.fill : null,
    stroke: opts.stroke !== undefined ? opts.stroke : null,
  };
}

function textNode(opts: {
  name: string;
  content: string;
  x: number;
  y: number;
  w: number;
  h: number;
  family: string;
  weight: number;
  size: number;
  color: Color;
  letterSpacing?: number;
  lineHeight?: number;
}): TextNode {
  return {
    id: newNodeId(),
    type: "text",
    name: opts.name,
    transform: { x: Math.round(opts.x), y: Math.round(opts.y), rotation: 0, scaleX: 1, scaleY: 1 },
    width: Math.max(40, Math.round(opts.w)),
    height: Math.max(20, Math.round(opts.h)),
    opacity: 1,
    visible: true,
    lock: "free",
    content: opts.content,
    font: { family: opts.family, weight: opts.weight, style: "normal" },
    size: Math.max(12, Math.round(opts.size)),
    color: opts.color,
    align: "center",
    lineHeight: opts.lineHeight ?? 1.2,
    letterSpacing: opts.letterSpacing ?? 0,
    fit: "shrink",
    maxChars: null,
  };
}

/** Generates a complete, proportionally scaled themed template layout for any artboard size. */
export function buildOccasionTemplateNodes(
  width: number,
  height: number,
  occasionId: string,
  themeId?: string,
): { background: Color; nodes: Node[]; title: string } {
  const domain = occasionById(occasionId);
  const theme = themeById(themeId ?? domain.defaultThemeId);
  const cx = width / 2;
  const cy = height / 2;
  const minSide = Math.min(width, height);
  const scale = minSide / 1080;
  const pad = Math.round(minSide * 0.065);
  const cardW = Math.round(width - pad * 2);
  const cardH = Math.round(height - pad * 2);
  const contentW = Math.round(cardW * 0.8);
  const wideLandscape = width > height * 1.35;

  const nodes: Node[] = [];

  // Card surface container with crisp themed outline
  nodes.push(
    shapeNode({
      name: `${domain.title} Card`,
      x: cx,
      y: cy,
      w: cardW,
      h: cardH,
      geometry: { kind: "rect", cornerRadius: Math.round(28 * scale) },
      fill: { type: "solid", color: theme.surface },
      stroke: { color: theme.border, width: Math.max(2, Math.round(3 * scale)) },
    }),
  );

  // Decorative motif (botanical tulip blossom or geometric accent)
  const motifSize = Math.round((wideLandscape ? minSide * 0.24 : minSide * 0.165));
  const motifCx = wideLandscape ? pad + motifSize * 0.85 : cx;
  const motifCy = wideLandscape ? cy : pad + Math.round(cardH * 0.18);

  if (domain.motif === "botanical") {
    const strokeW = Math.max(2.5, Math.round(4.5 * scale));
    nodes.push(
      shapeNode({
        name: "Blossom Stem",
        x: motifCx,
        y: motifCy + motifSize * 0.22,
        w: motifSize * 0.9,
        h: motifSize * 0.72,
        geometry: { kind: "path", d: TULIP_STEM_PATH },
        fill: null,
        stroke: { color: theme.outlineColor, width: strokeW, cap: "round" },
      }),
      shapeNode({
        name: "Botanical Leaf Left",
        x: motifCx,
        y: motifCy + motifSize * 0.22,
        w: motifSize * 0.9,
        h: motifSize * 0.72,
        geometry: { kind: "path", d: TULIP_LEAF_LEFT },
        fill: { type: "solid", color: theme.leafAccent },
        stroke: { color: theme.outlineColor, width: strokeW, join: "round" },
      }),
      shapeNode({
        name: "Botanical Leaf Right",
        x: motifCx,
        y: motifCy + motifSize * 0.22,
        w: motifSize * 0.9,
        h: motifSize * 0.72,
        geometry: { kind: "path", d: TULIP_LEAF_RIGHT },
        fill: { type: "solid", color: theme.leafAccent },
        stroke: { color: theme.outlineColor, width: strokeW, join: "round" },
      }),
      shapeNode({
        name: "Pastel Blossom Head",
        x: motifCx,
        y: motifCy - motifSize * 0.16,
        w: motifSize * 0.74,
        h: motifSize * 0.64,
        geometry: { kind: "path", d: TULIP_BOWL_PATH },
        fill: { type: "solid", color: theme.accent },
        stroke: { color: theme.outlineColor, width: strokeW, join: "round" },
      }),
    );
  } else if (domain.motif === "arch") {
    nodes.push(
      shapeNode({
        name: "Arch Accent",
        x: motifCx,
        y: motifCy,
        w: motifSize * 0.78,
        h: motifSize * 0.92,
        geometry: { kind: "path", d: ARCH_DOOR_PATH },
        fill: { type: "solid", color: theme.accent },
        stroke: { color: theme.outlineColor, width: Math.max(2, Math.round(3.5 * scale)), join: "round" },
      }),
    );
  } else if (domain.motif === "spark") {
    nodes.push(
      shapeNode({
        name: "Spark Emblem",
        x: motifCx,
        y: motifCy,
        w: motifSize * 0.75,
        h: motifSize * 0.75,
        geometry: { kind: "path", d: FOUR_SPARK_PATH },
        fill: { type: "solid", color: theme.accent },
        stroke: { color: theme.outlineColor, width: Math.max(2, Math.round(3 * scale)), join: "round" },
      }),
    );
  } else if (domain.motif === "ribbon") {
    nodes.push(
      shapeNode({
        name: "Ribbon Crest",
        x: motifCx,
        y: motifCy,
        w: motifSize * 1.15,
        h: motifSize * 0.48,
        geometry: { kind: "path", d: RIBBON_BANNER_PATH },
        fill: { type: "solid", color: theme.accent },
        stroke: { color: theme.outlineColor, width: Math.max(2, Math.round(3 * scale)), join: "round" },
      }),
    );
  } else if (domain.motif === "bars") {
    [-0.26, 0, 0.26].forEach((offset, i) => {
      const heights = [0.46, 0.78, 0.6];
      nodes.push(
        shapeNode({
          name: `Signal Bar ${i + 1}`,
          x: motifCx + motifSize * offset,
          y: motifCy + motifSize * (0.35 - heights[i]! * 0.35),
          w: motifSize * 0.18,
          h: motifSize * heights[i]!,
          geometry: { kind: "rect", cornerRadius: Math.round(6 * scale) },
          fill: { type: "solid", color: i === 1 ? theme.accent : theme.leafAccent },
          stroke: { color: theme.outlineColor, width: Math.max(1.5, Math.round(2.5 * scale)) },
        }),
      );
    });
  } else {
    nodes.push(
      shapeNode({
        name: "Architectural Frame",
        x: motifCx,
        y: motifCy,
        w: motifSize * 0.85,
        h: motifSize * 0.66,
        geometry: { kind: "rect", cornerRadius: Math.round(12 * scale) },
        fill: { type: "solid", color: theme.accent },
        stroke: { color: theme.outlineColor, width: Math.max(2, Math.round(3 * scale)) },
      }),
    );
  }

  // Editorial text stack arranged cleanly without overlaps
  const textCx = wideLandscape ? cx + motifSize * 0.42 : cx;
  const textW = wideLandscape ? Math.round(cardW - motifSize * 1.45 - pad) : contentW;

  const kickerY = wideLandscape ? cy - cardH * 0.26 : motifCy + motifSize * 0.66;
  const titleY = wideLandscape ? cy - cardH * 0.06 : kickerY + Math.round(92 * scale);
  const subY = wideLandscape ? cy + cardH * 0.15 : titleY + Math.round(115 * scale);
  const detailY = wideLandscape ? cy + cardH * 0.3 : subY + Math.round(92 * scale);
  const ctaY = Math.min(height - pad - Math.round(52 * scale), detailY + Math.round(86 * scale));

  const badgeW = Math.min(textW, Math.round(320 * scale));
  const badgeH = Math.round(42 * scale);

  nodes.push(
    shapeNode({
      name: "Occasion Badge",
      x: textCx,
      y: kickerY,
      w: badgeW,
      h: badgeH,
      geometry: { kind: "rect", cornerRadius: Math.round(12 * scale) },
      fill: { type: "solid", color: theme.badgeFill },
      stroke: { color: theme.outlineColor, width: Math.max(1.5, Math.round(2 * scale)) },
    }),
    textNode({
      name: "Kicker",
      content: domain.kicker,
      x: textCx,
      y: kickerY,
      w: badgeW - 16,
      h: badgeH - 8,
      family: theme.bodyFont,
      weight: 700,
      size: Math.round(18 * scale),
      color: theme.badgeText,
      letterSpacing: 3,
    }),
    textNode({
      name: "Headline",
      content: domain.headline,
      x: textCx,
      y: titleY,
      w: textW,
      h: Math.round(118 * scale),
      family: theme.displayFont,
      weight: 700,
      size: Math.round((wideLandscape ? 54 : 68) * scale),
      color: theme.ink,
      lineHeight: 1.05,
      letterSpacing: -1,
    }),
    textNode({
      name: "Subtitle",
      content: domain.subtitle,
      x: textCx,
      y: subY,
      w: Math.round(textW * 0.92),
      h: Math.round(96 * scale),
      family: theme.bodyFont,
      weight: 400,
      size: Math.round(25 * scale),
      color: theme.muted,
      lineHeight: 1.38,
    }),
    textNode({
      name: "Event Details",
      content: domain.detailLine,
      x: textCx,
      y: detailY,
      w: textW,
      h: Math.round(44 * scale),
      family: theme.bodyFont,
      weight: 600,
      size: Math.round(19 * scale),
      color: theme.ink,
      letterSpacing: 2,
    }),
    shapeNode({
      name: "Action Strip",
      x: textCx,
      y: ctaY,
      w: Math.min(textW, Math.round(330 * scale)),
      h: Math.round(48 * scale),
      geometry: { kind: "rect", cornerRadius: Math.round(12 * scale) },
      fill: { type: "solid", color: theme.ink },
      stroke: null,
    }),
    textNode({
      name: "Action Label",
      content: domain.footerCta,
      x: textCx,
      y: ctaY,
      w: Math.min(textW, Math.round(300 * scale)),
      h: Math.round(34 * scale),
      family: theme.bodyFont,
      weight: 600,
      size: Math.round(20 * scale),
      color: theme.surface,
    }),
  );

  return { background: theme.background, nodes, title: `${domain.title} (${theme.name})` };
}

/** Inserts a complete themed occasion/domain design onto the canvas in a single undo step. */
export function applyOccasionTemplateToDoc(
  core: EditorCore,
  occasionId: string,
  themeId?: string,
  replaceCanvas = true,
): boolean {
  const { width, height } = core.doc.artboard;
  const built = buildOccasionTemplateNodes(width, height, occasionId, themeId);
  const commands: Command[] = [];
  if (replaceCanvas) {
    for (const id of core.doc.root) commands.push({ type: "delete", id });
  }
  commands.push({ type: "artboard", patch: { background: { type: "solid", color: built.background } } });
  const baseIdx = replaceCanvas ? 0 : core.doc.root.length;
  built.nodes.forEach((node, i) => {
    commands.push({ type: "insert", nodes: [node], parent: null, index: baseIdx + i });
  });
  return core.dispatch({ type: "batch", commands });
}

/** Re-themes existing canvas background, surface shapes, blossom fills, borders, and typography seamlessly. */
export function planSwitchOccasionTheme(doc: Doc, themeId: string, mode: EditMode): Plan {
  const theme = themeById(themeId);
  const cmds: Command[] = [{ type: "artboard", patch: { background: { type: "solid", color: theme.background } } }];

  for (const node of Object.values(doc.nodes)) {
    if (node.type === "shape") {
      const lower = node.name.toLowerCase();
      if (lower.includes("card")) {
        cmds.push({ type: "update", id: node.id, patch: { fill: { type: "solid", color: theme.surface }, stroke: { color: theme.border, width: node.stroke?.width ?? 3 } } });
      } else if (lower.includes("leaf")) {
        cmds.push({ type: "update", id: node.id, patch: { fill: { type: "solid", color: theme.leafAccent }, stroke: { color: theme.outlineColor, width: node.stroke?.width ?? 4 } } });
      } else if (lower.includes("stem")) {
        cmds.push({ type: "update", id: node.id, patch: { stroke: { color: theme.outlineColor, width: node.stroke?.width ?? 4, cap: "round" } } });
      } else if (lower.includes("badge")) {
        cmds.push({ type: "update", id: node.id, patch: { fill: { type: "solid", color: theme.badgeFill }, stroke: { color: theme.outlineColor, width: node.stroke?.width ?? 2 } } });
      } else if (lower.includes("action strip")) {
        cmds.push({ type: "update", id: node.id, patch: { fill: { type: "solid", color: theme.ink } } });
      } else if (node.fill?.type === "solid") {
        cmds.push({
          type: "update",
          id: node.id,
          patch: {
            fill: { type: "solid", color: theme.accent },
            ...(node.stroke ? { stroke: { ...node.stroke, color: theme.outlineColor } } : {}),
          },
        });
      }
    } else if (node.type === "text") {
      const lower = node.name.toLowerCase();
      if (lower === "kicker") {
        cmds.push({ type: "update", id: node.id, patch: { color: theme.badgeText, font: { ...node.font, family: theme.bodyFont } } });
      } else if (lower === "action label") {
        cmds.push({ type: "update", id: node.id, patch: { color: theme.surface, font: { ...node.font, family: theme.bodyFont } } });
      } else if (lower === "headline" || node.size >= 40) {
        cmds.push({ type: "update", id: node.id, patch: { color: theme.ink, font: { ...node.font, family: theme.displayFont } } });
      } else if (lower === "subtitle") {
        cmds.push({ type: "update", id: node.id, patch: { color: theme.muted, font: { ...node.font, family: theme.bodyFont } } });
      } else {
        cmds.push({ type: "update", id: node.id, patch: { color: theme.ink, font: { ...node.font, family: theme.bodyFont } } });
      }
    }
  }
  return checked(doc, { type: "batch", commands: cmds }, mode, [], `Applied ${theme.name} theme.`);
}

/** Builds a standalone valid Doc pre-filled with the requested Occasion Domain and Theme. */
export function createOccasionDoc(occasionId: string, themeId?: string, format: FormatKey = "ig-post"): Doc {
  const domain = occasionById(occasionId);
  const theme = themeById(themeId ?? domain.defaultThemeId);
  const doc = createEmptyDoc({ id: newNodeId(), kind: "design", title: `${domain.title}`, format });
  const built = buildOccasionTemplateNodes(doc.artboard.width, doc.artboard.height, occasionId, theme.id);
  const nodes: Doc["nodes"] = {};
  const root: string[] = [];
  for (const n of built.nodes) {
    nodes[n.id] = n;
    root.push(n.id);
  }
  return {
    ...doc,
    artboard: { ...doc.artboard, background: { type: "solid", color: built.background } },
    root,
    nodes,
  };
}
