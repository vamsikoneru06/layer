import type { BlendMode, ChartKind, FormatKey, PatternKind, SelectiveRange, StaticFormatKey, TextureKind, VideoFormatKey } from "./types";

export const CURRENT_SCHEMA_VERSION = 3 as const;

export const LIMITS = {
  designNodes: 500,
  templateNodes: 150,
  docBytes: 1_000_000,
  artboardMin: 16,
  artboardMax: 8192,
  textChars: 5_000,
  titleChars: 120,
  nameChars: 80,
  tags: 10,
  tagChars: 32,
  pathChars: 20_000,
  gradientStops: 8,
  assets: 200,
  coordinate: 100_000,
  rotation: 3_600,
  skewMax: 75,
  scaleMin: 0.01,
  scaleMax: 100,
  layoutGridMax: 24,
  fontSizeMin: 1,
  fontSizeMax: 2_000,
  polygonSidesMin: 3,
  polygonSidesMax: 64,
  strokeWidthMax: 500,
  /** Video designs (milliseconds unless noted). */
  scenes: 30,
  sceneMsMin: 500,
  sceneMsMax: 60_000,
  videoMsMax: 180_000,
  transitionMsMin: 100,
  transitionMsMax: 3_000,
  clipMsMax: 60_000,
  motionMsMax: 5_000,
  clipSpeedMin: 0.25,
  clipSpeedMax: 4,
  /** A camera move's extra zoom, as a fraction. */
  cameraAmountMin: 0.05,
  cameraAmountMax: 0.5,
  sfxCuesMax: 60,
  captionCuesMax: 600,
  captionChars: 200,
  captionWordsMax: 40,
  captionSizeMin: 12,
  captionSizeMax: 400,
  captionMaxWordsMin: 1,
  captionMaxWordsMax: 12,
  audioTracksMax: 4,
  /** The longest sound file that can be uploaded (10 minutes). */
  audioMsMax: 600_000,
  audioFadeMsMax: 30_000,
  audioSpeedMin: 0.5,
  audioSpeedMax: 2,
  markersMax: 40,
  altChars: 250,
  shadowBlurMax: 200,
  shadowOffsetMax: 500,
  textOutlineMax: 20,
  curveMax: 100,
  pixelateMax: 100,
  textureScaleMin: 0.5,
  textureScaleMax: 4,
  patternScaleMin: 0.25,
  patternScaleMax: 8,
  glowBlurMax: 200,
  extrudeDepthMax: 120,
  highlightPaddingMax: 40,
  highlightRadiusMax: 40,
  paraGapMax: 120,
  autoLayoutGapMax: 200,
  autoLayoutPaddingMax: 200,
  dieCutMax: 60,
  eraseStrokes: 300,
  erasePoints: 4_000,
  chartValues: 24,
  chartColors: 12,
  chartLabelChars: 40,
  chartValueMax: 1_000_000_000,
  tableRowsMax: 20,
  tableColsMax: 12,
  tableCellChars: 200,
  keyframesMax: 24,
  motionPathPointsMax: 32,
} as const;


export const SELECTIVE_RANGES: readonly SelectiveRange[] = ["reds", "yellows", "greens", "cyans", "blues", "magentas"];

export const FORMATS: Record<StaticFormatKey, { width: number; height: number; label: string }> = {
  "ig-post": { width: 1080, height: 1080, label: "Instagram post" },
  "ig-portrait": { width: 1080, height: 1350, label: "Portrait post" },
  "ig-story": { width: 1080, height: 1920, label: "Instagram story" },
  "yt-thumbnail": { width: 1280, height: 720, label: "YouTube thumbnail" },
  poster: { width: 1240, height: 1754, label: "Poster" },
  invitation: { width: 1500, height: 2100, label: "Invitation" },
  // Slides at 16:9 full HD, the size most slide apps and screens use.
  presentation: { width: 1920, height: 1080, label: "Presentation" },
  // Platform banner sizes as each platform recommends them for upload.
  "yt-banner": { width: 2560, height: 1440, label: "YouTube channel banner" },
  "linkedin-banner": { width: 1584, height: 396, label: "LinkedIn banner" },
  "x-header": { width: 1500, height: 500, label: "X header" },
  "fb-cover": { width: 1640, height: 624, label: "Facebook cover" },
  // A4 at 96 px per inch; a 3× export is close to 300 dpi for print.
  document: { width: 794, height: 1123, label: "A4 document" },
};

export const BLEND_MODES: readonly BlendMode[] = [
  "normal",
  "multiply",
  "screen",
  "overlay",
  "darken",
  "lighten",
  "color-dodge",
  "color-burn",
  "hard-light",
  "soft-light",
  "difference",
  "exclusion",
  "hue",
  "saturation",
  "color",
  "luminosity",
];
export const TEXTURE_KINDS: readonly TextureKind[] = ["grain", "halftone", "paper", "scanlines", "linen", "stipple", "contour", "wood", "terrazzo", "noise-heavy"];

export const PATTERN_KINDS: readonly PatternKind[] = [
  "stripes",
  "dots",
  "checks",
  "grid",
  "waves",
  "chevron",
  "crosshatch",
  "polka",
  "bricks",
  "diagonal",
];

export const CHART_KINDS: readonly ChartKind[] = ["bar", "line", "pie", "donut"];

export const TEXT_CASES: readonly ["none", "uppercase", "lowercase", "capitalize"] = ["none", "uppercase", "lowercase", "capitalize"];
export const TEXT_DECORATIONS: readonly ["none", "underline", "strike"] = ["none", "underline", "strike"];
export const AUTO_LAYOUT_DIRECTIONS: readonly ["row", "column"] = ["row", "column"];
export const AUTO_LAYOUT_ALIGNS: readonly ["start", "center", "end"] = ["start", "center", "end"];

/** Sizes for video designs. Kept apart from FORMATS, which lists still designs (and template sizes). */
export const VIDEO_FORMATS: Record<VideoFormatKey, { width: number; height: number; label: string }> = {
  "video-vertical": { width: 1080, height: 1920, label: "Vertical video" },
  "video-landscape": { width: 1920, height: 1080, label: "Landscape video" },
};

export const isVideoFormat = (format: string): format is VideoFormatKey => Object.hasOwn(VIDEO_FORMATS, format);

export const FORMAT_KEYS: readonly FormatKey[] = [...(Object.keys(FORMATS) as FormatKey[]), ...(Object.keys(VIDEO_FORMATS) as FormatKey[]), "custom"];

/** Google Fonts families users may pick. Anything else is rejected by the validator. */
export const FONT_FAMILIES: readonly string[] = [
  "Inter",
  "Roboto",
  "Open Sans",
  "Poppins",
  "Montserrat",
  "Space Grotesk",
  "Bricolage Grotesque",
  "Archivo Black",
  "Oswald",
  "Bebas Neue",
  "Playfair Display",
  "DM Serif Display",
  "Abril Fatface",
  "Lora",
  "Instrument Serif",
  "Anton",
  "JetBrains Mono",
  "Pacifico",
  "Caveat",
  "Dancing Script",
  "Noto Sans",
  "Noto Sans Devanagari",
  "Noto Sans Telugu",
];

/** Templates are filed by the job they do, grouped by who does it (docs/roadmap.md, M2). Ids are stored; labels are shown. */
export const CATEGORY_GROUPS: readonly { label: string; categories: readonly { id: string; label: string }[] }[] = [
  {
    label: "Businesses",
    categories: [
      { id: "menus", label: "Menus and specials" },
      { id: "sales", label: "Sales and new stock" },
      { id: "announcements", label: "Announcements" },
      { id: "real-estate", label: "Real estate" },
      { id: "hospitality", label: "Hotels and travel" },
      { id: "ecommerce", label: "Online stores" },
      { id: "local-services", label: "Home and local services" },
      { id: "automotive", label: "Auto and workshops" },
    ],
  },
  {
    label: "Health and lifestyle",
    categories: [
      { id: "fitness", label: "Fitness and gyms" },
      { id: "beauty-salon", label: "Beauty and salons" },
      { id: "healthcare", label: "Clinics and wellness" },
      { id: "fashion-retail", label: "Fashion and boutiques" },
      { id: "pets", label: "Pets and vets" },
    ],
  },
  {
    label: "Tech and knowledge",
    categories: [
      { id: "saas-tech", label: "Software and startups" },
      { id: "education", label: "Courses and schools" },
      { id: "legal-finance", label: "Finance and legal" },
      { id: "newsletters", label: "Newsletters and digests" },
    ],
  },
  {
    label: "Events",
    categories: [
      { id: "events", label: "Event posters" },
      { id: "invitations", label: "Invitations" },
      { id: "weddings", label: "Weddings and milestones" },
      { id: "sports-clubs", label: "Sports and clubs" },
    ],
  },
  {
    label: "Creators",
    categories: [
      { id: "thumbnails", label: "Video thumbnails" },
      { id: "quotes-tips", label: "Quotes and tips" },
      { id: "covers", label: "Magazine covers" },
      { id: "music-audio", label: "Music and podcasts" },
      { id: "gaming-streams", label: "Gaming and streams" },
      { id: "photography", label: "Photography portfolios" },
    ],
  },
  {
    label: "Work and study",
    categories: [
      { id: "presentations", label: "Presentations" },
      { id: "resumes", label: "Resumes and portfolios" },
    ],
  },
  {
    label: "Personal and community",
    categories: [
      { id: "celebrations", label: "Celebrations" },
      { id: "photo-posts", label: "Photo posts and recaps" },
      { id: "nonprofit", label: "Nonprofits and causes" },
    ],
  },
  {
    label: "Work and profiles",
    categories: [{ id: "banners", label: "Banners and covers" }],
  },
];

export const CATEGORIES: readonly string[] = CATEGORY_GROUPS.flatMap((g) => g.categories.map((c) => c.id));

const LABELS = new Map(CATEGORY_GROUPS.flatMap((g) => g.categories.map((c) => [c.id, c.label] as const)));
export const categoryLabel = (id: string): string => LABELS.get(id) ?? id;

/** Object keys that must never be used as IDs (prototype-pollution guard). */
export const RESERVED_KEYS: ReadonlySet<string> = new Set(["__proto__", "prototype", "constructor"]);
