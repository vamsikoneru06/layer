/**
 * Builds the sticker library: static and animated icon stickers made from the Lucide icon set
 * (ISC licence, already a dependency) and overlays drawn here. Writes the SVG files under
 * `public/stickers/{s,a,o}/` and the registry `src/shared/sticker-library.ts`.
 *
 *   corepack pnpm --filter @vash/web stickers:build
 *
 * Everything is deterministic: running it again gives the same files and the same ids, so documents
 * that use a sticker keep working. Only ever append to the lists below; never reorder them.
 */
import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { libraryStickerId } from "../src/shared/sticker-ids";

const WEB = join(import.meta.dirname, "..");
const OUT = join(WEB, "public", "stickers");
const ICONS = join(WEB, "node_modules", "lucide-react", "dist", "esm", "icons");

const staticList: [slug: string, category: string][] = [];
const animatedList: [slug: string, category: string][] = [];
const ids = new Map<string, string>();
/** Keeps every library id unique (they come from a hash of the path). */
function claim(path: string) {
  const id = libraryStickerId(path);
  if (ids.has(id)) throw new Error(`Id clash: ${path} and ${ids.get(id)}`);
  ids.set(id, path);
}

// ---------- helpers ----------

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}
function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
/** `list[i]`, for indexes that are known to be in range. */
function at<T>(list: readonly T[], i: number): T {
  const v = list[i];
  if (v === undefined) throw new Error(`No item ${i}`);
  return v;
}
const r1 = (n: number) => Math.round(n * 10) / 10;
const r2 = (n: number) => Math.round(n * 100) / 100;
/** Short number text: two decimals at most and no leading zero. */
const num = (n: number) => String(r2(n)).replace(/^(-?)0\./, "$1.");
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
function write(path: string, svg: string) {
  writeFileSync(join(OUT, path + ".svg"), svg);
}
function mix(hex: string, other: string, t: number): string {
  const a = parseInt(hex.slice(1), 16);
  const b = parseInt(other.slice(1), 16);
  const ch = (s: number) => Math.round(((a >> s) & 255) * (1 - t) + ((b >> s) & 255) * t);
  return "#" + [16, 8, 0].map((s) => ch(s).toString(16).padStart(2, "0")).join("").toUpperCase();
}

// ---------- icons ----------

type IconNode = [string, Record<string, string | number>][];
function loadIcons(): Map<string, IconNode> {
  const out = new Map<string, IconNode>();
  const seen = new Set<string>();
  for (const file of readdirSync(ICONS).filter((f) => f.endsWith(".mjs")).sort()) {
    const text = readFileSync(join(ICONS, file), "utf8");
    const m = /const __iconData = (\{[\s\S]*?\n\});/.exec(text);
    if (!m) continue;
    // Lucide's own icon data (a plain object literal) from the installed package.
    const data = Function(`"use strict"; return (${m[1]});`)() as { name: string; node: IconNode };
    const key = JSON.stringify(data.node.map(([t, a]) => [t, { ...a, key: undefined }]));
    if (seen.has(key)) continue; // aliases share their drawing
    seen.add(key);
    out.set(data.name, data.node);
  }
  return out;
}

/** UI and document icons that don't work as stickers. */
const SKIP = new RegExp(
  "^(" +
    [
"a-", "align-", "between-", "heading", "text", "list", "table", "panel", "layout", "columns", "rows", "indent", "outdent",
      "pilcrow", "sort-", "separator", "stretch-", "fold-", "unfold-", "gap-", "grip", "sidebar", "file", "folder", "database",
      "server", "git-", "bar-chart", "chart", "area-chart", "line-chart", "pie-chart", "scatter", "candlestick", "gantt",
      "kanban", "bluetooth", "clipboard", "copy", "scan", "case-", "baseline", "bold", "italic", "underline", "strikethrough",
      "subscript", "superscript", "spell", "regex", "function", "variable", "sigma", "pi$", "pi-", "radical", "decimals",
      "binary", "braces", "brackets", "parentheses", "curly", "code", "terminal", "memory", "usb", "hdmi", "ethernet", "midi",
      "nfc", "cable", "router", "webhook", "workflow", "component", "lasso", "vector", "crop", "proportions", "ratio", "scaling",
      "shrink", "expand", "maximize", "minimize", "move", "flip-", "rotate", "redo", "undo", "iteration", "merge", "split",
      "combine", "group", "ungroup", "bring", "send-to", "squares-", "layer", "inspect", "view", "slash", "equal", "divide",
      "minus", "plus", "x$", "x-", "ellipsis", "more-", "menu", "form", "toggle", "sliders", "log-", "import", "delete", "save",
      "download", "upload", "external", "link", "unlink", "replace", "remove-formatting", "wrap-text", "whole-word", "type",
      "letter", "ligature", "tally", "timeline", "logs", "summary", "section", "space", "square-", "circle-", "octagon-",
      "receipt-", "dot", "hash", "asterisk", "option", "command", "app-window", "picture-in-picture", "fullscreen",
      "screen-share", "touchpad", "touchpad-off", "panels", "between", "grid", "frame", "focus", "locate", "crosshair", "lens-",
      "line-", "spline", "diff", "omega", "phi", "lambda", "infinity", "ampersand", "percent", "currency", "copyleft",
      "copyright", "creative", "id-card", "card-sim", "nut", "wallpaper", "signature", "barcode", "qr-code", "hard-drive",
      "pc-case", "contact", "volume", "trash", "archive", "inbox", "sun-dim", "sun-medium", "ear-", "mouth-", "thumbs",
      "cigarette", "cannabis", "biohazard", "radiation", "pocket-knife", "bone-fracture", "align", "gallery", "images",
      "subtitles", "captions", "closed-caption", "box-select", "blend", "contrast", "swatch", "dock", "brick-wall-",
      "door-stairwell", "sticky-notes", "router", "server", "signal", "wifi-", "webcam-", "vibrate", "voicemail", "zoom-",
      "filter", "funnel", "settings-", "cog", "wrench-", "power-", "plug$", "unplug", "bug-", "fingerprint", "vault", "parking",
      "between-", "sort", "arrow-(up|down)-(0|1|a|z|narrow|wide|from|to)", "arrow-.*-(from|to)-", "arrows-",
      "chevron-(first|last)", "chevrons-(down-up|up-down|left-right|right-left)", "corner-", "iteration", "repeat", "shuffle",
      "skip-", "step-", "rewind", "fast-forward", "play-", "pause-", "stop-", "eject", "list-", "brain-", "cctv", "alarm-smoke",
      "accessibility", "mars", "venus", "transgender", "non-binary", "weight", "drafting", "route-", "map-(minus|plus)",
      "activity$", "axis-3d", "scale-3d", "radius$", "waypoints$", "ruler-dimension-line", "search-code", "check-line",
      "image-up$", "image-upscale", "book-up", "monitor-down", "monitor-up", "refresh-", "ad$", "gpu$",
    ].join("|") +
    ")",
);

/** Variants that only add a UI mark (off, minus, cross, dashed outline). */
const VARIANT = /-(off|minus|x|dashed|plus|slash|ban|cog|sync|search|lock|key|pen|edit|question|alert|warning|dot|ellipsis)$|-(off|minus|x|dashed|plus)-/;

const THEMES: [string, RegExp][] = [
  ["Love", /^(heart|rose|gift|hand-heart|heart-handshake|ribbon|gem|diamond$|kiss|candy-cane|venetian-mask|drama)/],
  ["Party", /^(party-popper|balloon|cake|cupcake|candy|lollipop|popsicle|ice-cream|dessert|donut|cookie|ferris-wheel|roller-coaster|tickets|ticket-percent|martini|wine|beer|music|disc|piano|guitar|drum|headphones|mic|radio$|turntable|keyboard-music|clef|cassette|album|metronome)/],
  ["Faces", /^(smile|laugh|frown|meh|angry|annoyed|face-|hand|thumbs|biceps|baby|person-standing|eye$|ear$|mouth$|speech|footprints)/],
  ["Social", /^(message|mail$|mails|send|bell|megaphone|at-sign|share|camera$|video$|film|clapperboard|aperture|image$|tv$|tv-minimal|monitor-play|podcast|webcam$|users$|user$|user-round$|smartphone$|phone-call|vote|star-half|sparkles|sparkle|star$|stars|verified|badge-check|crown|award|trophy|medal)/],
  ["Food", /^(apple|banana|cherry|citrus|grape|carrot|broccoli|salad|sandwich|pizza|ham|hamburger|beef|drumstick|egg|croissant|soup|coffee|cup-soda|can|milk|glass-water|bottle-wine|chef-hat|utensils|fork-knife|cooking-pot|wheat|bean|shrimp|leafy-green|vegan|blender|microwave|refrigerator|popcorn|salad|fish-symbol|carton|paper-bag)/],
  ["Nature", /^(sun|moon|cloud|cloudy|rainbow|wind|tornado|waves|droplet|snowflake|umbrella|leaf|flower|sprout|shrub|tree|trees|palmtree|clover|mountain|haze|sunrise|sunset|thermometer|galaxy|eclipse|feather|shell|stone|flame|zap|tent|orbit|earth$|globe$|plant-pot|parasol)/],
  ["Animals", /^(cat|dog|bird|birdhouse|rabbit|panda|squirrel|turtle|snail|fish$|bug$|paw-print|bone$|origami|egg$|ghost)/],
  ["Travel", /^(plane|car|bus|train|tram|ship|sailboat|kayak|bike|scooter|motorbike|caravan|truck|tractor|map|compass|luggage|backpack|castle|church|mosque|building|hotel|school|store|warehouse|factory|lighthouse|bridge|road|route|signpost|tickets-plane|cable-car|helicopter|rocket|anchor|traffic-cone|tower-control|satellite|van|baggage|life-buoy|ship-wheel|navigation$|map-pin$|map-pinned|landmark|university|park|house$|home|houses|tent-tree|tree-palm)/],
  ["Business", /^(banknote|coins|wallet|credit-card|piggy-bank|dollar-sign|euro|indian-rupee|pound|japanese-yen|bitcoin|shopping|tag$|tags|badge-percent|ticket-percent|trending|briefcase|calculator|presentation|package|calendar|clock|alarm-clock|timer|hourglass|watch|target|goal|lightbulb|key-round|handshake|receipt$|gauge|chart-no-axes-combined|podium|store|percent-diamond|hand-coins|badge-dollar)/],
  ["Games", /^(gamepad|joystick|dice|dices|chess|playing-card|puzzle|toy-brick|tic-tac-toe|volleyball|dumbbell|bow-arrow|fishing|sport-shoe|whistle|flag|wand|club|spade|diamond$|trophy|medal|kayak|bike|goal|target|shield-half|castle)/],
  ["Home", /^(sofa|armchair|bed|lamp|door|plant-pot|broom|mop|shirt|handbag|glasses|scissors|paint|brush|palette|pen$|pencil$|paintbrush|book-open|book-heart|book-marked|notebook$|sticky-note$|scroll$|library$|graduation-cap|paperclip|pin$|candle|rocking-chair|refrigerator|coffee|cooking-pot|key$|house-heart|baby|gift|umbrella|watch|tool-case|toolbox|hammer|wrench$|drill|shovel|pickaxe|magnet|lightbulb$|flashlight$|spray-can|bucket|clothes|hat-glasses|origami)/],
  ["Tech", /^(laptop|computer|smartphone|tablet$|monitor$|keyboard$|mouse$|printer$|headset|gamepad|joystick|camera|video|webcam|watch|battery$|battery-charging|plug-zap|zap|lightbulb|flashlight|satellite|rocket|bot$|brain$|cpu|microchip|robot|drone|power$|wifi$|globe|earth|cloud$|server)/],
  ["Arrows", /^(arrow-(big-)?(up|down|left|right)(-dash)?$|arrow-(up|down)-(left|right)$|arrow-(left-right|up-down)$|chevron-(up|down|left|right)$|chevrons-(up|down|left|right)$|circle-arrow|undo-2|redo-2|reply|forward|trending-up|trending-down|navigation|triangle-alert|octagon-alert|ban|check$|check-check|info|help-circle|badge-alert|mouse-pointer-click|pointer$|hand-pointing|sparkle$)/],
  ["Zodiac", /^zodiac-/],
];

const themeOf = (name: string) => THEMES.find(([, re]) => re.test(name))?.[0] ?? "Objects";

// Palette per theme (solid colours, no gradients).
const PALETTE: Record<string, string[]> = {
  Love: ["#FF4D6D", "#FF7EB6", "#E5383B", "#FF8FA3"],
  Party: ["#FF8A2A", "#FFC531", "#FF4D8D", "#22B5A6", "#3B82F6"],
  Faces: ["#FFC531", "#FF8A2A", "#FF7EB6", "#38A3F5"],
  Social: ["#3B82F6", "#FF4D6D", "#22B573", "#FF8A2A", "#111111"],
  Food: ["#FF8A2A", "#E5383B", "#22B573", "#C8643B", "#FFC531"],
  Nature: ["#22B573", "#38A3F5", "#FFC531", "#14B8A6", "#FF8A2A"],
  Animals: ["#C8643B", "#22B573", "#FF8A2A", "#38A3F5", "#111111"],
  Travel: ["#3B82F6", "#14B8A6", "#FF8A2A", "#E5383B", "#22B573"],
  Business: ["#22B573", "#111111", "#3B82F6", "#D4A63A", "#FF8A2A"],
  Games: ["#E5383B", "#3B82F6", "#22B573", "#FFC531", "#111111"],
  Home: ["#C8643B", "#14B8A6", "#FF7EB6", "#3B82F6", "#22B573"],
  Tech: ["#3B82F6", "#111111", "#14B8A6", "#FF8A2A"],
  Arrows: ["#111111", "#E5383B", "#3B82F6", "#FFC531", "#22B573"],
  Zodiac: ["#3B82F6", "#D4A63A", "#111111", "#14B8A6"],
  Objects: ["#111111", "#3B82F6", "#FF8A2A", "#22B573", "#E5383B"],
};

function iconMarkup(node: IconNode, pathLength = false): string {
  return node
    .map(([tag, attrs]) => {
      const a = Object.entries(attrs)
        .filter(([k]) => k !== "key")
        .map(([k, v]) => `${k}="${esc(String(v))}"`)
        .join(" ");
      return `<${tag} ${a}${pathLength ? ' pathLength="1"' : ""}/>`;
    })
    .join("");
}

type Style = "diecut" | "badge" | "tile" | "ink";
const STYLES: Style[] = ["diecut", "badge", "diecut", "tile", "ink"];

/**
 * The sticker body for one style, around the icon symbol `#i` (24-unit grid) at the centre of a
 * 200-unit square. `iconAttrs` go on the coloured stroke layer (for draw-on animations).
 */
function body(style: Style, color: string, scale: number, iconAttrs = ""): string {
  const at = (s: number) => `transform="translate(100 100) scale(${s}) translate(-12 -12)"`;
  const common = `fill="none" stroke-linecap="round" stroke-linejoin="round"`;
  switch (style) {
    case "diecut":
    case "ink": {
      const ink = style === "ink" ? "#111111" : color;
      return (
        `<g ${at(scale)} stroke-linecap="round" stroke-linejoin="round">` +
        `<use href="#i" transform="translate(.45 .7)" fill="rgba(0,0,0,.16)" stroke="rgba(0,0,0,.16)" stroke-width="5.4"/>` +
        `<use href="#i" fill="#FFFFFF" stroke="#FFFFFF" stroke-width="5.4"/>` +
        `<use href="#i" fill="none" stroke="${ink}" stroke-width="2.3"${iconAttrs}/></g>`
      );
    }
    case "badge":
      return (
        `<circle cx="102" cy="104" r="82" fill="rgba(0,0,0,.16)"/>` +
        `<circle cx="100" cy="100" r="80" fill="${color}" stroke="#FFFFFF" stroke-width="7"/>` +
        `<g ${at(scale * 0.82)} ${common}><use href="#i" stroke="#FFFFFF" stroke-width="2.2"${iconAttrs}/></g>`
      );
    case "tile":
      return (
        `<rect x="26" y="28" width="152" height="152" rx="38" fill="rgba(0,0,0,.16)"/>` +
        `<rect x="22" y="22" width="152" height="152" rx="38" transform="translate(2 2)" fill="${mix(color, "#FFFFFF", 0.78)}" stroke="#FFFFFF" stroke-width="7"/>` +
        `<g ${at(scale * 0.8)} ${common}><use href="#i" stroke="${mix(color, "#000000", 0.15)}" stroke-width="2.2"${iconAttrs}/></g>`
      );
  }
}

// ---------- motions for animated stickers ----------

interface Pose {
  dx?: number;
  dy?: number;
  rot?: number;
  sx?: number;
  sy?: number;
  px?: number;
  py?: number;
  draw?: number;
}
type Motion = { id: string; pose: (p: number, f: number) => Pose; sparkle?: boolean };
const TAU = Math.PI * 2;
const bump = (p: number, c: number, w: number) => Math.exp(-(((p - c) / w) ** 2));
const MOTIONS: Record<string, Motion> = {
  beat: { id: "beat", pose: (p) => ({ sx: 1 + 0.13 * bump(p, 0.12, 0.07) + 0.08 * bump(p, 0.36, 0.07) }) },
  bounce: {
    id: "bounce",
    pose: (p) => {
      const h = Math.abs(Math.sin(Math.PI * p));
      const squash = h < 0.3 ? 0.08 * (1 - h / 0.3) : 0;
      return { dy: -24 * h, sx: 1 + squash, sy: 1 - squash, py: 175 };
    },
  },
  wiggle: { id: "wiggle", pose: (p) => ({ rot: 11 * Math.sin(TAU * p) }) },
  ring: { id: "ring", pose: (p) => ({ rot: 16 * Math.sin(TAU * 2 * p) * Math.sin(Math.PI * p), py: 38 }) },
  swing: { id: "swing", pose: (p) => ({ rot: 13 * Math.sin(TAU * p), py: 34 }) },
  spin: { id: "spin", pose: (p) => ({ rot: 360 * p }) },
  float: { id: "float", pose: (p) => ({ dy: 9 * Math.sin(TAU * p), rot: 3 * Math.sin(TAU * p + 1) }) },
  jelly: { id: "jelly", pose: (p) => ({ sx: 1 + 0.1 * Math.sin(TAU * p), sy: 1 - 0.1 * Math.sin(TAU * p), py: 170 }) },
  breathe: { id: "breathe", pose: (p) => ({ sx: 1 + 0.07 * Math.sin(TAU * p) }) },
  shake: { id: "shake", pose: (_p, f) => ({ dx: [0, -7, 7, -6, 6, -4, 4, -2, 0, 0, 0, 0][f], rot: [0, -3, 3, -2, 2, -1, 1, 0, 0, 0, 0, 0][f] }) },
  flip: { id: "flip", pose: (p) => ({ sx: Math.max(0.06, Math.abs(Math.cos(Math.PI * p))) * (Math.cos(Math.PI * p) < 0 ? -1 : 1), sy: 1 }) },
  tada: { id: "tada", pose: (_p, f) => ({ sx: [1, 0.92, 1.1, 1.1, 1.1, 1.1, 1.04, 1, 1, 1, 1, 1][f], rot: [0, -4, 6, -6, 6, -4, 2, 0, 0, 0, 0, 0][f] }) },
  draw: { id: "draw", pose: (p) => ({ draw: Math.min(1, p / 0.66) }) },
  twinkle: { id: "twinkle", pose: (p) => ({ sx: 1 + 0.06 * Math.sin(TAU * p), rot: 4 * Math.sin(TAU * p) }), sparkle: true },
  right: { id: "right", pose: (p) => ({ dx: 11 * Math.sin(TAU * p) }) },
  left: { id: "left", pose: (p) => ({ dx: -11 * Math.sin(TAU * p) }) },
  up: { id: "up", pose: (p) => ({ dy: -11 * Math.sin(TAU * p) }) },
  down: { id: "down", pose: (p) => ({ dy: 11 * Math.sin(TAU * p) }) },
  drive: { id: "drive", pose: (p, f) => ({ dx: 6 * Math.sin(TAU * p), dy: f % 2 ? -1.5 : 0 }) },
};
const DEFAULT_MOTIONS = ["draw", "bounce", "jelly", "wiggle", "tada", "flip", "breathe", "float", "twinkle"];

function motionFor(name: string): Motion {
  const rules: [RegExp, string][] = [
    [/^heart|pulse/, "beat"],
    [/^(bell|alarm|concierge)/, "ring"],
    [/^(loader|refresh|fan|disc|orbit|atom|ferris|life-buoy|aperture|flower$|clover|sun$|cog|settings|dices?$|volleyball|ship-wheel|galaxy|origami|candy$)/, "spin"],
    [/(right)$/, "right"],
    [/(left)$/, "left"],
    [/(^|-)up$/, "up"],
    [/(^|-)down$/, "down"],
    [/^(cloud|balloon|ghost|feather|leaf|bird|plane|sailboat|ship|fish|moon|rocket|kayak|helicopter|snowflake|umbrella|parasol|droplet)/, "float"],
    [/^(sparkle|star|gem|diamond|crown|trophy|medal|award|wand|zap|lightbulb|verified|badge-check|stars|rainbow)/, "twinkle"],
    [/^(gift|party|cake|cupcake|popsicle|ice-cream|candy)/, "tada"],
    [/^(thumbs|hand|smile|laugh|face|angry|annoyed|meh|frown|baby)/, "wiggle"],
    [/^(music|headphones|speaker|mic|radio|guitar|drum|piano|turntable|keyboard-music|clef|cassette|album|metronome|megaphone)/, "jelly"],
    [/^(dumbbell|biceps|sport-shoe|basketball|egg)/, "bounce"],
    [/^(car|bus|bike|truck|train|tram|scooter|motorbike|tractor|van|caravan)/, "drive"],
    [/^(phone|smartphone|vibrate)/, "shake"],
    [/^(hourglass|timer|clock|watch|lamp|anchor)/, "swing"],
    [/^(flame|flame-kindling)/, "jelly"],
    [/^(cat|dog|rabbit|panda|squirrel|turtle|snail|rat|paw)/, "bounce"],
    [/^(coins|banknote|piggy|wallet|credit-card|dollar|euro|bitcoin|badge-percent|tag)/, "flip"],
    [/^(mail|message|send|at-sign|share)/, "float"],
  ];
  const hit = rules.find(([re]) => re.test(name));
  const id = hit ? hit[1] : at(DEFAULT_MOTIONS, hash(name) % DEFAULT_MOTIONS.length);
  const motion = MOTIONS[id];
  if (!motion) throw new Error(`No motion ${id}`);
  return motion;
}

function poseTransform(p: Pose): string {
  const px = p.px ?? 100;
  const py = p.py ?? 100;
  const parts: string[] = [];
  if (p.dx || p.dy) parts.push(`translate(${r1(p.dx ?? 0)} ${r1(p.dy ?? 0)})`);
  const rot = p.rot ?? 0;
  const sx = p.sx ?? 1;
  const sy = p.sy ?? sx;
  if (rot || sx !== 1 || sy !== 1) {
    parts.push(`translate(${px} ${py})`);
    if (rot) parts.push(`rotate(${r1(rot)})`);
    if (sx !== 1 || sy !== 1) parts.push(`scale(${r2(sx)} ${r2(sy)})`);
    parts.push(`translate(${-px} ${-py})`);
  }
  return parts.join(" ");
}

const SPARKLE = "M0-10C1-3 3-1 10 0C3 1 1 3 0 10C-1 3-3 1-10 0C-3-1-1-3 0-10Z";

function sparkles(f: number, color: string): string {
  const spots: [number, number, number][] = [
    [30, 40, 0],
    [170, 52, 4],
    [160, 165, 8],
  ];
  return spots
    .map(([x, y, start]) => {
      const k = (f - start + 12) % 12;
      const s = k < 5 ? Math.sin((Math.PI * k) / 4) : 0;
      if (s <= 0.05) return "";
      return `<path d="${SPARKLE}" transform="translate(${x} ${y}) scale(${r2(s * 1.1)})" fill="${color}" stroke="#FFFFFF" stroke-width="2.5" paint-order="stroke"/>`;
    })
    .join("");
}

// ---------- icon stickers ----------

function buildIcons() {
  const icons = loadIcons();
  const pool: { name: string; theme: string }[] = [];
  for (const name of icons.keys()) {
    if (SKIP.test(name) || VARIANT.test(name)) continue;
    const theme = themeOf(name);
    if (theme) pool.push({ name, theme });
  }
  // Animated first for the icons that suggest a motion, then fill both lists in a stable order.
  const motionish = /^(heart|bell|alarm|sparkle|star|gem|crown|trophy|gift|party|cake|balloon|ghost|cloud|sun|moon|snowflake|rocket|plane|music|headphones|mic|thumbs|hand|smile|laugh|face|zap|flame|lightbulb|arrow|chevron|car|bus|bike|fish|bird|cat|dog|rabbit|dice|gamepad|megaphone|mail|message|send|camera|hourglass|timer|clock|coins|piggy|wand|rainbow|umbrella|drum|guitar)/;
  const sorted = [...pool].sort((a, b) => (hash(a.name) % 9973) - (hash(b.name) % 9973));
  const animated = sorted.filter((p) => motionish.test(p.name));
  const rest = sorted.filter((p) => !motionish.test(p.name));
  const ANIMATED = 520;
  const STATIC = 315;
  while (animated.length < ANIMATED && rest.length > STATIC) animated.push(rest.shift()!);
  const stat = rest.slice(0, STATIC);
  const anim = animated.slice(0, ANIMATED);
  if (stat.length < 300 || anim.length < 500) throw new Error(`Not enough icons: ${stat.length} static, ${anim.length} animated (pool ${pool.length})`);

  stat.forEach(({ name, theme }) => {
    const h = hash(name);
    const style = at(STYLES, h % STYLES.length);
    const pal = PALETTE[theme] ?? at(Object.values(PALETTE), 0);
    const color = at(pal, (h >>> 4) % pal.length);
    const svg =
      `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400" viewBox="0 0 200 200">` +
      `<defs><g id="i">${iconMarkup(icons.get(name)!)}</g></defs>${body(style, color, 5.6)}</svg>`;
    write(`s/${name}`, svg);
    claim(`s/${name}`);
    staticList.push([name, theme]);
  });

  anim.forEach(({ name, theme }) => {
    const h = hash(name);
    const style = at(STYLES, (h >>> 3) % STYLES.length);
    const pal = PALETTE[theme] ?? at(Object.values(PALETTE), 0);
    const color = at(pal, (h >>> 5) % pal.length);
    const motion = motionFor(name);
    const F = 12;
    let frames = "";
    for (let f = 0; f < F; f++) {
      const pose = motion.pose(f / F, f);
      const dash = pose.draw !== undefined ? ` stroke-dasharray="${r2(pose.draw)} 1"` : "";
      frames +=
        `<svg x="${f * 200}" width="200" height="200" viewBox="0 0 200 200" overflow="hidden">` +
        `<g transform="${poseTransform(pose)}">${body(style, color, 4.9, dash)}</g>` +
        (motion.sparkle ? sparkles(f, style === "badge" ? color : "#FFC531") : "") +
        `</svg>`;
    }
    const svg =
      `<svg xmlns="http://www.w3.org/2000/svg" width="${F * 400}" height="400" viewBox="0 0 ${F * 200} 200">` +
      `<defs><g id="i">${iconMarkup(icons.get(name)!, true)}</g></defs>${frames}</svg>`;
    write(`a/${name}`, svg);
    claim(`a/${name}`);
    animatedList.push([name, theme]);
  });
}

// ---------- overlays ----------

const ASPECTS = {
  tall: [1080, 1920],
  portrait: [1080, 1512],
  square: [1080, 1080],
  wide: [1920, 1080],
} as const;
type Aspect = keyof typeof ASPECTS;
const ASPECT_KEYS = Object.keys(ASPECTS) as Aspect[];

const C = {
  white: "#FFFFFF",
  black: "#111111",
  cream: "#F4EBDD",
  red: "#E5383B",
  pink: "#FF7EB6",
  yellow: "#FFC531",
  green: "#2FB872",
  blue: "#3B82F6",
  sky: "#7CC8F8",
  gold: "#D4A63A",
  sage: "#A8BFA0",
  terracotta: "#C8643B",
  butter: "#F6E3A1",
  blush: "#F6C9CF",
  kraft: "#C9A47E",
  coral: "#FF6B5B",
} as const;
type ColorName = keyof typeof C;
const cname = (c: ColorName) => c.charAt(0).toUpperCase() + c.slice(1);

/** A static overlay draws into W x H; an animated one also gets the frame index and count. */
type Draw = (W: number, H: number, f: number, F: number, rand: () => number) => string;
interface Overlay {
  slug: string;
  name: string;
  category: string;
  animated?: boolean;
  draw: Draw;
  /** Shared <defs> for every frame (particle shapes). */
  defs?: string;
}
const overlays: Overlay[] = [];
const add = (o: Overlay) => overlays.push(o);

const DOT_SHAPE = "M-12 0A12 12 0 1 0 12 0A12 12 0 1 0-12 0Z";
const HEART = "M0 6C-8-1-12-5-12-9.5C-12-13-9.5-15-6.5-15C-3.8-15-1.6-13.6 0-11.3C1.6-13.6 3.8-15 6.5-15C9.5-15 12-13 12-9.5C12-5 8-1 0 6Z";
const STAR4 = SPARKLE;
const STAR5 = "M0-12L3.5-4.2L12-3.7L5.5 2L7.4 10.5L0 6L-7.4 10.5L-5.5 2L-12-3.7L-3.5-4.2Z";
const PETAL = "M0-10C6-8 8-2 0 10C-8-2-6-8 0-10Z";
const LEAF = "M0-12C9-6 9 6 0 12C-9 6-9-6 0-12ZM0-12V12";
const NOTE = "M-7.5 7A4.4 3.4 0 1 0 1.3 7A4.4 3.4 0 1 0-7.5 7ZM-.6 7V-12H1.6V7ZM1.6-12L10-8.5V-4.5L1.6-8Z";

function staticOverlays() {
  const m = (W: number, H: number) => Math.min(W, H);
  // Borders
  for (const [label, k] of [["thin", 0.012], ["medium", 0.025], ["thick", 0.05]] as const)
    for (const c of ["white", "black", "cream", "red", "pink", "yellow", "blue", "green"] as ColorName[])
      add({
        slug: `border-${label}-${c}`,
        name: `${cname(c)} border, ${label}`,
        category: "Frames",
        draw: (W, H) => {
          const t = m(W, H) * k;
          return `<rect x="${t / 2}" y="${t / 2}" width="${W - t}" height="${H - t}" fill="none" stroke="${C[c]}" stroke-width="${t}"/>`;
        },
      });
  for (const c of ["white", "black", "cream", "red", "pink", "yellow", "blue", "gold"] as ColorName[])
    add({
      slug: `inset-${c}`,
      name: `${cname(c)} inset frame`,
      category: "Frames",
      draw: (W, H) => {
        const i = m(W, H) * 0.05;
        const t = m(W, H) * 0.01;
        return `<rect x="${i}" y="${i}" width="${W - 2 * i}" height="${H - 2 * i}" rx="${m(W, H) * 0.04}" fill="none" stroke="${C[c]}" stroke-width="${t}"/>`;
      },
    });
  for (const c of ["white", "black", "cream", "gold", "red", "blue"] as ColorName[])
    add({
      slug: `double-${c}`,
      name: `${cname(c)} double frame`,
      category: "Frames",
      draw: (W, H) => {
        const u = m(W, H);
        return [0.035, 0.055]
          .map((k, j) => `<rect x="${u * k}" y="${u * k}" width="${W - 2 * u * k}" height="${H - 2 * u * k}" fill="none" stroke="${C[c]}" stroke-width="${u * (j ? 0.004 : 0.009)}"/>`)
          .join("");
      },
    });
  for (const [kind, dash] of [["dashed", "6 4"], ["dotted", "0.1 3"]] as const)
    for (const c of ["white", "black", "red", "pink", "yellow", "blue"] as ColorName[])
      add({
        slug: `${kind}-${c}`,
        name: `${cname(c)} ${kind} frame`,
        category: "Frames",
        draw: (W, H) => {
          const u = m(W, H);
          const t = u * 0.01;
          const [a = 1, b = 1] = dash.split(" ").map(Number);
          return `<rect x="${u * 0.045}" y="${u * 0.045}" width="${W - u * 0.09}" height="${H - u * 0.09}" rx="${u * 0.02}" fill="none" stroke="${C[c]}" stroke-width="${t}" stroke-linecap="round" stroke-dasharray="${r1(a * t)} ${r1(b * t)}"/>`;
        },
      });
  for (const c of ["white", "black", "yellow", "red"] as ColorName[])
    for (const [label, k] of [["thin", 0.008], ["bold", 0.016]] as const)
      add({
        slug: `viewfinder-${c}-${label}`,
        name: `${cname(c)} viewfinder corners${label === "bold" ? ", bold" : ""}`,
        category: "Camera",
        draw: (W, H) => {
          const u = m(W, H);
          const i = u * 0.06;
          const L = u * 0.12;
          const t = u * k;
          const d = `M${i} ${i + L}V${i}H${i + L}M${W - i - L} ${i}H${W - i}V${i + L}M${W - i} ${H - i - L}V${H - i}H${W - i - L}M${i + L} ${H - i}H${i}V${H - i - L}`;
          return `<path d="${d}" fill="none" stroke="${C[c]}" stroke-width="${t}" stroke-linecap="round" stroke-linejoin="round"/>`;
        },
      });
  for (const c of ["white", "black", "gold", "cream"] as ColorName[])
    add({
      slug: `ornament-${c}`,
      name: `${cname(c)} corner ornaments`,
      category: "Frames",
      draw: (W, H) => {
        const u = m(W, H);
        const i = u * 0.05;
        const L = u * 0.16;
        const t = u * 0.006;
        const corner = (x: number, y: number, sx: number, sy: number) =>
          `<g transform="translate(${x} ${y}) scale(${sx} ${sy})"><path d="M0 ${L}V0H${L}M${u * 0.03} ${L * 0.6}V${u * 0.03}H${L * 0.6}" fill="none" stroke="${C[c]}" stroke-width="${t}"/><circle cx="${u * 0.055}" cy="${u * 0.055}" r="${u * 0.009}" fill="${C[c]}"/><path d="M${L + u * 0.02} 0l${u * 0.012} ${-u * 0.012}l${u * 0.012} ${u * 0.012}l${-u * 0.012} ${u * 0.012}Z" fill="${C[c]}"/></g>`;
        return corner(i, i, 1, 1) + corner(W - i, i, -1, 1) + corner(W - i, H - i, -1, -1) + corner(i, H - i, 1, -1);
      },
    });
  for (const c of ["white", "cream", "black", "blush", "sky", "butter"] as ColorName[])
    add({
      slug: `instant-${c}`,
      name: `${cname(c)} instant photo frame`,
      category: "Frames",
      draw: (W, H) => {
        const u = m(W, H);
        const s = u * 0.06;
        const b = u * 0.2;
        return `<path fill-rule="evenodd" d="M0 0H${W}V${H}H0ZM${s} ${s}V${H - b}H${W - s}V${s}Z" fill="${C[c]}"/>`;
      },
    });
  for (const c of ["black", "cream", "terracotta"] as ColorName[])
    add({
      slug: `film-${c}`,
      name: `${cname(c)} film strip`,
      category: "Camera",
      draw: (W, H) => {
        const vertical = H >= W;
        const L = vertical ? H : W;
        const band = Math.min(W, H) * 0.09;
        const hole = band * 0.42;
        const step = hole * 1.9;
        const n = Math.floor(L / step);
        const holes: string[] = [];
        for (let j = 0; j < n; j++) {
          const a = (L - n * step) / 2 + j * step + (step - hole) / 2;
          for (const side of [0, 1]) {
            const o = side ? (vertical ? W : H) - band + (band - hole) / 2 : (band - hole) / 2;
            holes.push(vertical ? `M${r1(o)} ${r1(a)}h${r1(hole)}v${r1(hole * 0.75)}h${r1(-hole)}Z` : `M${r1(a)} ${r1(o)}h${r1(hole * 0.75)}v${r1(hole)}h${r1(-hole * 0.75)}Z`);
          }
        }
        const bands = vertical ? `M0 0H${band}V${H}H0ZM${W - band} 0H${W}V${H}H${W - band}Z` : `M0 0H${W}V${band}H0ZM0 ${H - band}H${W}V${H}H0Z`;
        return `<path fill-rule="evenodd" d="${bands}${holes.join("")}" fill="${C[c]}"/>`;
      },
    });
  for (const c of ["white", "cream", "blush", "sky", "butter", "sage"] as ColorName[])
    add({
      slug: `stamp-${c}`,
      name: `${cname(c)} stamp edge`,
      category: "Frames",
      draw: (W, H) => {
        const u = m(W, H);
        const b = u * 0.07;
        const r = b * 0.32;
        let bites = "";
        const step = r * 3;
        for (let x = step / 2; x < W; x += step) bites += `<circle cx="${r1(x)}" cy="0" r="${r1(r)}"/><circle cx="${r1(x)}" cy="${H}" r="${r1(r)}"/>`;
        for (let y = step / 2; y < H; y += step) bites += `<circle cx="0" cy="${r1(y)}" r="${r1(r)}"/><circle cx="${W}" cy="${r1(y)}" r="${r1(r)}"/>`;
        return `<defs><mask id="m"><rect width="${W}" height="${H}" fill="#fff"/><g fill="#000">${bites}</g></mask></defs><path mask="url(#m)" fill-rule="evenodd" d="M0 0H${W}V${H}H0ZM${b} ${b}V${H - b}H${W - b}V${b}Z" fill="${C[c]}"/>`;
      },
    });
  for (const c of ["white", "cream", "pink", "yellow", "blue", "green", "red", "blush"] as ColorName[])
    add({
      slug: `scallop-${c}`,
      name: `${cname(c)} scalloped frame`,
      category: "Frames",
      draw: (W, H) => {
        const u = m(W, H);
        const r = u * 0.035;
        const step = r * 1.9;
        let d = "";
        for (let x = 0; x <= W + step; x += step) d += `M${r1(x + r)} 0A${r1(r)} ${r1(r)} 0 1 1 ${r1(x - r)} 0ZM${r1(x + r)} ${H}A${r1(r)} ${r1(r)} 0 1 1 ${r1(x - r)} ${H}Z`;
        for (let y = 0; y <= H + step; y += step) d += `M${r1(r)} ${r1(y)}A${r1(r)} ${r1(r)} 0 1 1 ${r1(-r)} ${r1(y)}ZM${r1(W + r)} ${r1(y)}A${r1(r)} ${r1(r)} 0 1 1 ${r1(W - r)} ${r1(y)}Z`;
        return `<path d="${d}" fill="${C[c]}"/><rect x="0" y="0" width="${W}" height="${H}" fill="none" stroke="${C[c]}" stroke-width="${r1(r * 1.1)}"/>`;
      },
    });
  for (const c of ["white", "cream", "black", "kraft"] as ColorName[])
    for (const both of [true, false])
      add({
        slug: `torn-${c}-${both ? "both" : "bottom"}`,
        name: `${cname(c)} torn paper, ${both ? "top and bottom" : "bottom"}`,
        category: "Paper",
        draw: (W, H, _f, _F, rand) => {
          const edge = (y0: number, down: boolean) => {
            const depth = H * 0.06;
            let d = down ? `M0 ${H}V${y0}` : `M0 0V${y0}`;
            for (let x = 0; x <= W; x += W / 60) d += `L${r1(x)} ${r1(y0 + (down ? -1 : 1) * rand() * depth * 0.5)}`;
            return d + (down ? `V${H}Z` : `V0Z`);
          };
          return `<path d="${edge(H * 0.92, true)}" fill="${C[c]}"/>${both ? `<path d="${edge(H * 0.08, false)}" fill="${C[c]}"/>` : ""}`;
        },
      });
  const tapes: [string, ColorName, ColorName][] = [
    ["pink stripes", "pink", "white"],
    ["yellow stripes", "yellow", "white"],
    ["blue stripes", "sky", "white"],
    ["green stripes", "sage", "white"],
    ["kraft", "kraft", "kraft"],
    ["red stripes", "red", "white"],
    ["cream dots", "cream", "terracotta"],
    ["black grid", "black", "white"],
  ];
  tapes.forEach(([label, base, accent], j) =>
    add({
      slug: `tape-${label.replace(/ /g, "-")}`,
      name: `Tape corners, ${label}`,
      category: "Paper",
      defs: "",
      draw: (W, H) => {
        const u = m(W, H);
        const tw = u * 0.28;
        const th = u * 0.07;
        const pat = `<pattern id="p" width="${r1(th * 0.5)}" height="${r1(th * 0.5)}" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="${r1(th * 0.25)}" height="${r1(th * 0.5)}" fill="${C[accent]}" opacity=".55"/></pattern>`;
        const dots = j === 6;
        const fillP = base === accent ? "" : dots ? `<circle cx="${r1(th * 0.25)}" cy="${r1(th * 0.25)}" r="${r1(th * 0.07)}" fill="${C[accent]}"/>` : "";
        const tape = (x: number, y: number, rot: number) =>
          `<g transform="translate(${r1(x)} ${r1(y)}) rotate(${rot})" opacity=".92"><rect x="${r1(-tw / 2)}" y="${r1(-th / 2)}" width="${r1(tw)}" height="${r1(th)}" fill="${C[base]}"/>${base === accent ? "" : `<rect x="${r1(-tw / 2)}" y="${r1(-th / 2)}" width="${r1(tw)}" height="${r1(th)}" fill="url(#p)"/>`}</g>`;
        const defs = dots ? `<pattern id="p" width="${r1(th * 0.5)}" height="${r1(th * 0.5)}" patternUnits="userSpaceOnUse">${fillP}</pattern>` : pat;
        return `<defs>${defs}</defs>` + tape(u * 0.06, u * 0.06, -45) + tape(W - u * 0.06, u * 0.06, 45) + tape(W - u * 0.06, H - u * 0.06, -45) + tape(u * 0.06, H - u * 0.06, 45);
      },
    }),
  );
  for (const c of ["black", "white", "red", "blue"] as ColorName[])
    add({
      slug: `sketch-${c}`,
      name: `${cname(c)} hand-drawn frame`,
      category: "Frames",
      draw: (W, H, _f, _F, rand) => {
        const u = m(W, H);
        const line = (inset: number) => {
          const j = () => (rand() - 0.5) * u * 0.012;
          const pts: [number, number][] = [
            [inset, inset],
            [W - inset, inset],
            [W - inset, H - inset],
            [inset, H - inset],
          ];
          let d = `M${r1(inset + j())} ${r1(inset + j())}`;
          for (let k = 1; k <= 4; k++) {
            const [x, y] = at(pts, k % 4);
            const [px, py] = at(pts, k - 1);
            d += `Q${r1((x + px) / 2 + j() * 2)} ${r1((y + py) / 2 + j() * 2)} ${r1(x + j())} ${r1(y + j())}`;
          }
          return `<path d="${d}" fill="none" stroke="${C[c]}" stroke-width="${r1(u * 0.006)}" stroke-linecap="round"/>`;
        };
        return line(u * 0.045) + line(u * 0.052);
      },
    });
  for (const c of ["white", "black"] as ColorName[])
    for (const dashed of [false, true])
      add({
        slug: `thirds-${c}${dashed ? "-dashed" : ""}`,
        name: `${cname(c)} thirds grid${dashed ? ", dashed" : ""}`,
        category: "Camera",
        draw: (W, H) => {
          const t = m(W, H) * 0.003;
          const d = `M${W / 3} 0V${H}M${(2 * W) / 3} 0V${H}M0 ${H / 3}H${W}M0 ${(2 * H) / 3}H${W}`;
          return `<path d="${d}" stroke="${C[c]}" stroke-opacity=".7" stroke-width="${r1(t)}"${dashed ? ` stroke-dasharray="${r1(t * 6)} ${r1(t * 4)}"` : ""}/>`;
        },
      });
  for (const c of ["black", "white", "cream"] as ColorName[])
    for (const [label, k] of [["thin", 0.07], ["medium", 0.11], ["thick", 0.15]] as const)
      add({
        slug: `bars-${c}-${label}`,
        name: `${cname(c)} cinema bars, ${label}`,
        category: "Camera",
        draw: (W, H) => `<rect width="${W}" height="${r1(H * k)}" fill="${C[c]}"/><rect y="${r1(H * (1 - k))}" width="${W}" height="${r1(H * k)}" fill="${C[c]}"/>`,
      });
  const fades: [string, string, ColorName, number, "bottom" | "top" | "both"][] = [
    ["fade-bottom-black-soft", "Black fade at the bottom, soft", "black", 0.45, "bottom"],
    ["fade-bottom-black", "Black fade at the bottom", "black", 0.7, "bottom"],
    ["fade-bottom-black-strong", "Black fade at the bottom, strong", "black", 0.92, "bottom"],
    ["fade-bottom-white", "White fade at the bottom", "white", 0.75, "bottom"],
    ["fade-bottom-cream", "Cream fade at the bottom", "cream", 0.8, "bottom"],
    ["fade-top-black", "Black fade at the top", "black", 0.7, "top"],
    ["fade-top-white", "White fade at the top", "white", 0.75, "top"],
    ["fade-both-black", "Black fade top and bottom", "black", 0.7, "both"],
    ["fade-both-white", "White fade top and bottom", "white", 0.7, "both"],
  ];
  for (const [slug, name, c, o, where] of fades)
    add({
      slug,
      name,
      category: "Light",
      draw: (W, H) => {
        const g = `<linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${C[c]}" stop-opacity="0"/><stop offset="1" stop-color="${C[c]}" stop-opacity="${o}"/></linearGradient>`;
        const h = H * 0.38;
        const bottom = `<rect y="${r1(H - h)}" width="${W}" height="${r1(h)}" fill="url(#g)"/>`;
        const top = `<rect width="${W}" height="${r1(h)}" fill="url(#g)" transform="rotate(180 ${W / 2} ${r1(h / 2)})"/>`;
        return `<defs>${g}</defs>${where !== "top" ? bottom : ""}${where !== "bottom" ? top : ""}`;
      },
    });
  for (const [label, c, o] of [["soft", "black", 0.45], ["medium", "black", 0.65], ["strong", "black", 0.85], ["white soft", "white", 0.5], ["white strong", "white", 0.8]] as [string, ColorName, number][])
    add({
      slug: `vignette-${label.replace(/ /g, "-")}`,
      name: `Vignette, ${label}`,
      category: "Light",
      draw: (W, H) =>
        `<defs><radialGradient id="g" cx=".5" cy=".5" r=".72"><stop offset=".45" stop-color="${C[c]}" stop-opacity="0"/><stop offset="1" stop-color="${C[c]}" stop-opacity="${o}"/></radialGradient></defs><rect width="${W}" height="${H}" fill="url(#g)"/>`,
    });
  const mats: [string, (W: number, H: number) => string][] = [
    ["rounded window", (W, H) => { const u = m(W, H); const i = u * 0.08; const r = u * 0.08; return `M${i + r} ${i}H${W - i - r}A${r} ${r} 0 0 1 ${W - i} ${i + r}V${H - i - r}A${r} ${r} 0 0 1 ${W - i - r} ${H - i}H${i + r}A${r} ${r} 0 0 1 ${i} ${H - i - r}V${i + r}A${r} ${r} 0 0 1 ${i + r} ${i}Z`; }],
    ["oval window", (W, H) => { const rx = W * 0.4; const ry = H * 0.4; return `M${W / 2 - rx} ${H / 2}A${rx} ${ry} 0 1 0 ${W / 2 + rx} ${H / 2}A${rx} ${ry} 0 1 0 ${W / 2 - rx} ${H / 2}Z`; }],
    ["arch window", (W, H) => { const u = m(W, H); const i = u * 0.1; const w = W - 2 * i; const r = w / 2; return `M${i} ${H - i}V${i + r}A${r} ${r} 0 0 1 ${W - i} ${i + r}V${H - i}Z`; }],
    ["heart window", (W, H) => { const s = m(W, H) / 34; return `M${W / 2} ${H / 2 + 13 * s}C${W / 2 - 22 * s} ${H / 2 - 2 * s} ${W / 2 - 14 * s} ${H / 2 - 18 * s} ${W / 2} ${H / 2 - 9 * s}C${W / 2 + 14 * s} ${H / 2 - 18 * s} ${W / 2 + 22 * s} ${H / 2 - 2 * s} ${W / 2} ${H / 2 + 13 * s}Z`; }],
  ];
  for (const [label, hole] of mats)
    for (const c of ["white", "cream", "black", "blush", "sage", "sky", "butter", "terracotta"] as ColorName[])
      add({
        slug: `mat-${label.split(" ")[0]}-${c}`,
        name: `${cname(c)} ${label}`,
        category: "Frames",
        draw: (W, H) => `<path fill-rule="evenodd" d="M0 0H${W}V${H}H0Z${hole(W, H)}" fill="${C[c]}"/>`,
      });
  for (const c of ["black", "white", "red", "blue", "yellow", "pink", "green", "cream"] as ColorName[])
    for (const accent of [false, true])
      add({
        slug: `lower-third-${c}${accent ? "-accent" : ""}`,
        name: `${cname(c)} lower third${accent ? " with accent" : ""}`,
        category: "Titles",
        draw: (W, H) => {
          const u = m(W, H);
          const y = H * 0.78;
          const h = u * 0.11;
          const x = W * 0.06;
          const w = W * (H > W ? 0.78 : 0.5);
          const bar = `<rect x="${r1(x)}" y="${r1(y)}" width="${r1(w)}" height="${r1(h)}" rx="${r1(u * 0.012)}" fill="${C[c]}" fill-opacity=".9"/>`;
          const acc = accent ? `<rect x="${r1(x)}" y="${r1(y + h + u * 0.012)}" width="${r1(w * 0.45)}" height="${r1(h * 0.35)}" rx="${r1(u * 0.01)}" fill="${C[c === "yellow" ? "black" : "yellow"]}"/>` : "";
          return bar + acc;
        },
      });
  for (const c of ["black", "red", "blue", "yellow", "pink", "green"] as ColorName[])
    add({
      slug: `band-${c}`,
      name: `${cname(c)} side band`,
      category: "Titles",
      draw: (W, H) => `<rect width="${r1(W * 0.06)}" height="${H}" fill="${C[c]}"/>`,
    });
  for (const c of ["black", "red", "blue", "green", "pink", "yellow"] as ColorName[])
    add({
      slug: `checker-${c}`,
      name: `${cname(c)} checker border`,
      category: "Frames",
      draw: (W, H) => {
        const s = m(W, H) * 0.03;
        return `<defs><pattern id="p" width="${r1(s * 2)}" height="${r1(s * 2)}" patternUnits="userSpaceOnUse"><rect width="${r1(s * 2)}" height="${r1(s * 2)}" fill="#FFFFFF"/><rect width="${r1(s)}" height="${r1(s)}" fill="${C[c]}"/><rect x="${r1(s)}" y="${r1(s)}" width="${r1(s)}" height="${r1(s)}" fill="${C[c]}"/></pattern></defs><path fill-rule="evenodd" d="M0 0H${W}V${H}H0ZM${r1(s * 2)} ${r1(s * 2)}V${r1(H - s * 2)}H${r1(W - s * 2)}V${r1(s * 2)}Z" fill="url(#p)"/>`;
      },
    });
  for (const c of ["black", "white", "red", "blue", "pink"] as ColorName[])
    add({
      slug: `halftone-${c}`,
      name: `${cname(c)} halftone corners`,
      category: "Paper",
      draw: (W, H) => {
        const u = m(W, H);
        const g = u * 0.03;
        let d = "";
        for (let y = 0; y < u * 0.45; y += g)
          for (let x = 0; x < u * 0.45; x += g) {
            const k = 1 - Math.hypot(x, y) / (u * 0.45);
            if (k <= 0.05) continue;
            const r = g * 0.45 * k;
            for (const [cx, cy] of [[x, y], [W - x, H - y]] as [number, number][]) d += `M${r1(cx + r)} ${r1(cy)}A${r1(r)} ${r1(r)} 0 1 0 ${r1(cx - r)} ${r1(cy)}A${r1(r)} ${r1(r)} 0 1 0 ${r1(cx + r)} ${r1(cy)}Z`;
          }
        return `<path d="${d}" fill="${C[c]}"/>`;
      },
    });
  const scatter = (slug: string, name: string, category: string, shape: string, colors: string[], count: number, size: number, edgeOnly = false) =>
    add({
      slug,
      name,
      category,
      draw: (W, H, _f, _F, rand) => {
        const u = m(W, H);
        let out = "";
        let placed = 0;
        while (placed < count) {
          const x = rand() * W;
          const y = rand() * H;
          if (edgeOnly && x > W * 0.14 && x < W * 0.86 && y > H * 0.1 && y < H * 0.9) continue;
          const s = (size * u * (0.6 + rand() * 0.8)) / 24;
          out += `<path d="${shape}" transform="translate(${r1(x)} ${r1(y)}) rotate(${Math.round(rand() * 60 - 30)}) scale(${r2(s)})" fill="${colors[placed % colors.length]}"/>`;
          placed++;
        }
        return out;
      },
    });
  scatter("hearts-edge-red", "Red hearts around the edge", "Love", HEART, [C.red, C.pink], 40, 0.05, true);
  scatter("hearts-edge-pink", "Pink hearts around the edge", "Love", HEART, [C.pink, C.blush], 40, 0.05, true);
  scatter("hearts-edge-white", "White hearts around the edge", "Love", HEART, [C.white], 40, 0.05, true);
  scatter("sparkles-white", "White sparkles", "Sparkle", STAR4, [C.white], 26, 0.05);
  scatter("sparkles-white-few", "A few white sparkles", "Sparkle", STAR4, [C.white], 10, 0.07);
  scatter("sparkles-gold", "Gold sparkles", "Sparkle", STAR4, [C.gold, C.butter], 26, 0.05);
  scatter("sparkles-gold-few", "A few gold sparkles", "Sparkle", STAR4, [C.gold], 10, 0.07);
  scatter("stars-yellow", "Yellow stars", "Sparkle", STAR5, [C.yellow], 24, 0.04);
  scatter("stars-yellow-edge", "Yellow stars around the edge", "Sparkle", STAR5, [C.yellow, C.white], 34, 0.04, true);
  scatter("confetti-static-mix", "Confetti, mixed colours", "Party", "M-6-3H6V3H-6Z", [C.red, C.yellow, C.blue, C.green, C.pink], 90, 0.05);
  scatter("confetti-static-gold", "Confetti, gold", "Party", "M-6-3H6V3H-6Z", [C.gold, C.butter, C.white], 90, 0.05);
  scatter("confetti-static-pastel", "Confetti, pastel", "Party", "M-6-3H6V3H-6Z", [C.blush, C.sky, C.butter, C.sage], 90, 0.05);
  for (const c of ["white", "black", "cream", "red"] as ColorName[])
    add({
      slug: `ticket-${c}`,
      name: `${cname(c)} ticket frame`,
      category: "Frames",
      draw: (W, H) => {
        const u = m(W, H);
        const r = u * 0.07;
        const b = u * 0.045;
        return `<path fill-rule="evenodd" d="M0 0H${W}V${H}H0ZM${b + r} ${b}H${W - b - r}A${r} ${r} 0 0 0 ${W - b} ${b + r}V${H - b - r}A${r} ${r} 0 0 0 ${W - b - r} ${H - b}H${b + r}A${r} ${r} 0 0 0 ${b} ${H - b - r}V${b + r}A${r} ${r} 0 0 0 ${b + r} ${b}Z" fill="${C[c]}"/>`;
      },
    });
  for (const c of ["white", "black", "blue"] as ColorName[])
    add({
      slug: `grid-paper-${c}`,
      name: `${cname(c)} grid paper lines`,
      category: "Paper",
      draw: (W, H) => {
        const s = m(W, H) / 12;
        return `<defs><pattern id="p" width="${r1(s)}" height="${r1(s)}" patternUnits="userSpaceOnUse"><path d="M${r1(s)} 0V${r1(s)}H0" fill="none" stroke="${C[c]}" stroke-opacity=".35" stroke-width="2"/></pattern></defs><rect width="${W}" height="${H}" fill="url(#p)"/>`;
      },
    });
  for (const c of ["white", "black"] as ColorName[])
    add({
      slug: `dot-grid-${c}`,
      name: `${cname(c)} dot grid`,
      category: "Paper",
      draw: (W, H) => {
        const s = m(W, H) / 16;
        return `<defs><pattern id="p" width="${r1(s)}" height="${r1(s)}" patternUnits="userSpaceOnUse"><circle cx="${r1(s / 2)}" cy="${r1(s / 2)}" r="${r1(s * 0.06)}" fill="${C[c]}" fill-opacity=".5"/></pattern></defs><rect width="${W}" height="${H}" fill="url(#p)"/>`;
      },
    });
  for (const [label, o] of [["light", 0.12], ["medium", 0.22]] as const)
    add({
      slug: `scanlines-${label}`,
      name: `Scanlines, ${label}`,
      category: "Retro",
      draw: (W, H) => `<defs><pattern id="p" width="8" height="8" patternUnits="userSpaceOnUse"><rect width="8" height="3" fill="#000" fill-opacity="${o}"/></pattern></defs><rect width="${W}" height="${H}" fill="url(#p)"/>`,
    });
  for (const [label, cols] of [["warm", [C.yellow, C.coral, C.butter]], ["cool", [C.sky, C.white, C.sage]], ["white", [C.white]], ["gold", [C.gold, C.butter]]] as [string, string[]][])
    add({
      slug: `bokeh-${label}`,
      name: `Bokeh, ${label}`,
      category: "Light",
      draw: (W, H, _f, _F, rand) => {
        let out = "";
        for (let j = 0; j < 22; j++) out += `<circle cx="${r1(rand() * W)}" cy="${r1(rand() * H)}" r="${r1(m(W, H) * (0.03 + rand() * 0.07))}" fill="${cols[j % cols.length]}" fill-opacity="${r2(0.12 + rand() * 0.25)}"/>`;
        return out;
      },
    });
  for (const [label, a, b] of [["warm", C.coral, C.yellow], ["red", C.red, C.coral], ["gold", C.gold, C.butter], ["peach", C.blush, C.butter], ["teal", "#14B8A6", C.sky]] as [string, string, string][])
    add({
      slug: `leak-${label}`,
      name: `Light leak, ${label}`,
      category: "Light",
      draw: (W, H) =>
        `<defs><radialGradient id="a" cx="0" cy=".2" r=".8"><stop offset="0" stop-color="${a}" stop-opacity=".75"/><stop offset="1" stop-color="${a}" stop-opacity="0"/></radialGradient><radialGradient id="b" cx="1" cy=".9" r=".6"><stop offset="0" stop-color="${b}" stop-opacity=".55"/><stop offset="1" stop-color="${b}" stop-opacity="0"/></radialGradient></defs><rect width="${W}" height="${H}" fill="url(#a)"/><rect width="${W}" height="${H}" fill="url(#b)"/>`,
    });
  for (const c of ["white", "black", "cream"] as ColorName[])
    add({
      slug: `corners-${c}`,
      name: `${cname(c)} rounded corners`,
      category: "Frames",
      draw: (W, H) => {
        const r = m(W, H) * 0.08;
        return `<path fill-rule="evenodd" d="M0 0H${W}V${H}H0ZM${r} 0H${W - r}A${r} ${r} 0 0 1 ${W} ${r}V${H - r}A${r} ${r} 0 0 1 ${W - r} ${H}H${r}A${r} ${r} 0 0 1 0 ${H - r}V${r}A${r} ${r} 0 0 1 ${r} 0Z" fill="${C[c]}"/>`;
      },
    });
  for (const [label, o] of [["soft", 0.55], ["strong", 0.8]] as const)
    add({
      slug: `spotlight-${label}`,
      name: `Spotlight, ${label}`,
      category: "Light",
      draw: (W, H) => `<defs><radialGradient id="g" cx=".5" cy=".45" r=".5"><stop offset=".55" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity="${o}"/></radialGradient></defs><rect width="${W}" height="${H}" fill="url(#g)"/>`,
    });
}

function animatedOverlays() {
  const m = (W: number, H: number) => Math.min(W, H);
  /** Particles live through one loop each, at their own phase, so every loop joins up. */
  const life = (opts: { slug: string; name: string; category: string; shape: string; colors: string[]; count: number; size: number; travel: number; dir: "up" | "down"; spin?: number; sway?: number; stroke?: boolean; /** Range of the starting angle in degrees (default any), around `angle`. */ tilt?: number; angle?: number }) =>
    add({
      slug: opts.slug,
      name: opts.name,
      category: opts.category,
      animated: true,
      defs: `<path id="q" d="${opts.shape}"/>`,
      draw: (W, H, f, F, rand) => {
        const u = m(W, H);
        // Grouped by colour so each particle carries only its transform and opacity.
        const byColor = new Map<string, string>();
        for (let j = 0; j < opts.count; j++) {
          const x0 = rand() * W;
          const y0 = rand() * H;
          const phase = rand();
          const s = (opts.size * u * (0.6 + rand() * 0.8)) / 24;
          const rot0 = (opts.angle ?? 0) + (rand() - 0.5) * (opts.tilt ?? 360);
          const sway = rand() * TAU;
          const col = at(opts.colors, j % opts.colors.length);
          const q = (f / F + phase) % 1;
          const a = Math.sin(Math.PI * q);
          if (a < 0.04) continue;
          const dy = (opts.dir === "up" ? -1 : 1) * (q - 0.5) * opts.travel * H;
          const dx = (opts.sway ?? 0) * u * Math.sin(TAU * q + sway);
          const rot = rot0 + (opts.spin ?? 0) * q;
          const tr = `translate(${Math.round(x0 + dx)} ${Math.round(y0 + dy)})${Math.round(rot) !== 0 && opts.shape !== DOT_SHAPE ? ` rotate(${Math.round(rot)})` : ""} scale(${num(s)})`;
          byColor.set(col, (byColor.get(col) ?? "") + `<use href="#q" transform="${tr}"${a > 0.95 ? "" : ` opacity="${num(Math.round(a * 10) / 10)}"`}/>`);
        }
        return [...byColor]
          .map(([col, uses]) => `<g ${opts.stroke ? `fill="none" stroke="${col}" stroke-width="2.4" stroke-linecap="round"` : `fill="${col}"`}>${uses}</g>`)
          .join("");
      },
    });
  life({ slug: "float-hearts-red", name: "Floating hearts, red", category: "Love", shape: HEART, colors: [C.red, C.pink], count: 26, size: 0.05, travel: 0.18, dir: "up", sway: 0.02, tilt: 50 });
  life({ slug: "float-hearts-pink", name: "Floating hearts, pink", category: "Love", shape: HEART, colors: [C.pink, C.blush], count: 26, size: 0.05, travel: 0.18, dir: "up", sway: 0.02, tilt: 50 });
  life({ slug: "float-hearts-white", name: "Floating hearts, white", category: "Love", shape: HEART, colors: [C.white], count: 26, size: 0.05, travel: 0.18, dir: "up", sway: 0.02, tilt: 50 });
  life({ slug: "float-hearts-mix", name: "Floating hearts, mixed", category: "Love", shape: HEART, colors: [C.red, C.pink, C.white, C.coral], count: 30, size: 0.05, travel: 0.18, dir: "up", sway: 0.02, tilt: 50 });
  life({ slug: "float-hearts-gold", name: "Floating hearts, gold", category: "Love", shape: HEART, colors: [C.gold, C.butter], count: 26, size: 0.05, travel: 0.18, dir: "up", sway: 0.02, tilt: 50 });
  const BUBBLE = "M12 0A12 12 0 1 1-12 0A12 12 0 1 1 12 0ZM5-7A4 3 -30 1 1-3-7";
  life({ slug: "bubbles-white", name: "Rising bubbles, white", category: "Sparkle", shape: BUBBLE, colors: [C.white], count: 26, size: 0.05, travel: 0.25, dir: "up", sway: 0.015, stroke: true, tilt: 0 });
  life({ slug: "bubbles-sky", name: "Rising bubbles, sky", category: "Sparkle", shape: BUBBLE, colors: [C.sky, C.white], count: 26, size: 0.05, travel: 0.25, dir: "up", sway: 0.015, stroke: true, tilt: 0 });
  life({ slug: "bubbles-pastel", name: "Rising bubbles, pastel", category: "Sparkle", shape: BUBBLE, colors: [C.blush, C.sky, C.butter, C.sage], count: 28, size: 0.05, travel: 0.25, dir: "up", sway: 0.015, stroke: true, tilt: 0 });
  life({ slug: "bubbles-pink", name: "Rising bubbles, pink", category: "Sparkle", shape: BUBBLE, colors: [C.pink, C.blush], count: 26, size: 0.05, travel: 0.25, dir: "up", sway: 0.015, stroke: true, tilt: 0 });
  for (const [label, cols] of [["white", [C.white]], ["gold", [C.gold, C.butter]], ["yellow", [C.yellow, C.white]]] as [string, string[]][])
    for (const [dens, n] of [["few", 12], ["many", 34]] as const)
      life({ slug: `twinkle-${label}-${dens}`, name: `Twinkling sparkles, ${label}${dens === "few" ? ", a few" : ""}`, category: "Sparkle", shape: STAR4, colors: cols, count: n, size: dens === "few" ? 0.07 : 0.045, travel: 0, dir: "up", spin: 45, tilt: 30 });
  life({ slug: "rising-stars-gold", name: "Rising stars, gold", category: "Sparkle", shape: STAR5, colors: [C.gold, C.yellow], count: 24, size: 0.04, travel: 0.2, dir: "up", spin: 90 });
  life({ slug: "rising-stars-white", name: "Rising stars, white", category: "Sparkle", shape: STAR5, colors: [C.white], count: 24, size: 0.04, travel: 0.2, dir: "up", spin: 90 });
  life({ slug: "glitter-gold", name: "Glitter, gold", category: "Sparkle", shape: "M-3 0A3 3 0 1 0 3 0A3 3 0 1 0-3 0", colors: [C.gold, C.butter, C.white], count: 70, size: 0.012, travel: 0, dir: "up" });
  life({ slug: "glitter-silver", name: "Glitter, silver", category: "Sparkle", shape: "M-3 0A3 3 0 1 0 3 0A3 3 0 1 0-3 0", colors: [C.white, "#D9DEE5"], count: 70, size: 0.012, travel: 0, dir: "up" });
  for (const [label, cols] of [["pink", [C.pink, C.blush]], ["white", [C.white, C.cream]], ["red", [C.red, C.coral]], ["yellow", [C.yellow, C.butter]]] as [string, string[]][])
    life({ slug: `petals-${label}`, name: `Falling petals, ${label}`, category: "Nature", shape: PETAL, colors: cols, count: 24, size: 0.04, travel: 0.25, dir: "down", spin: 160, sway: 0.03 });
  life({ slug: "leaves-autumn", name: "Falling leaves, autumn", category: "Nature", shape: LEAF, colors: [C.terracotta, C.yellow, C.coral], count: 20, size: 0.05, travel: 0.25, dir: "down", spin: 140, sway: 0.03 });
  life({ slug: "leaves-green", name: "Falling leaves, green", category: "Nature", shape: LEAF, colors: [C.green, C.sage], count: 20, size: 0.05, travel: 0.25, dir: "down", spin: 140, sway: 0.03 });
  const DOT = DOT_SHAPE;
  for (const [label, cols] of [["warm", [C.yellow, C.coral, C.butter]], ["cool", [C.sky, C.white]], ["white", [C.white]], ["gold", [C.gold, C.butter]]] as [string, string[]][])
    life({ slug: `bokeh-drift-${label}`, name: `Drifting bokeh, ${label}`, category: "Light", shape: DOT, colors: cols, count: 16, size: 0.16, travel: 0.05, dir: "up", sway: 0.02 });
  const PIECE = "M-6-3H6V3H-6Z";
  for (const [label, cols] of [["mixed", [C.red, C.yellow, C.blue, C.green, C.pink]], ["gold", [C.gold, C.butter, C.white]], ["pastel", [C.blush, C.sky, C.butter, C.sage]], ["red and white", [C.red, C.white]]] as [string, string[]][])
    life({ slug: `confetti-fall-${label.replace(/ /g, "-")}`, name: `Falling confetti, ${label}`, category: "Party", shape: PIECE, colors: cols, count: 50, size: 0.05, travel: 0.3, dir: "down", spin: 300, sway: 0.02 });
  for (const [label, n] of [["light", 35], ["heavy", 65]] as const)
    life({ slug: `snow-${label}`, name: `Snowfall, ${label}`, category: "Nature", shape: DOT, colors: [C.white], count: n, size: 0.016, travel: 0.3, dir: "down", sway: 0.015 });
  life({ slug: "snow-blue", name: "Snowfall, blue tint", category: "Nature", shape: DOT, colors: [C.white, C.sky], count: 50, size: 0.016, travel: 0.3, dir: "down", sway: 0.015 });
  for (const [label, n] of [["light", 35], ["heavy", 60]] as const)
    life({ slug: `rain-${label}`, name: `Rain, ${label}`, category: "Nature", shape: "M0-14V14", colors: ["#D6E4F5"], count: n, size: 0.04, travel: 0.4, dir: "down", stroke: true, tilt: 4, angle: 12 });
  for (const [label, cols] of [["white", [C.white]], ["black", [C.black]], ["mixed", [C.pink, C.sky, C.yellow, C.white]]] as [string, string[]][])
    life({ slug: `notes-${label}`, name: `Floating music notes, ${label}`, category: "Party", shape: NOTE, colors: cols, count: 16, size: 0.06, travel: 0.2, dir: "up", sway: 0.02, spin: 20, tilt: 40 });
  for (const [label, cols] of [["warm", [C.yellow, C.butter]], ["green", ["#C8F56A", C.sage]]] as [string, string[]][])
    life({ slug: `fireflies-${label}`, name: `Fireflies, ${label}`, category: "Light", shape: DOT, colors: cols, count: 30, size: 0.01, travel: 0.06, dir: "up", sway: 0.04 });

  // Film dust and scratches: new specks every frame.
  for (const [label, col] of [["dark", "#1A1A1A"], ["light", "#F2EEE6"]] as const)
    add({
      slug: `dust-${label}`,
      name: `Film dust and scratches, ${label}`,
      category: "Retro",
      animated: true,
      draw: (W, H, f) => {
        const rand = mulberry32(hash(label) + f * 7919);
        let out = "";
        for (let j = 0; j < 22; j++) out += `<circle cx="${r1(rand() * W)}" cy="${r1(rand() * H)}" r="${r1(1 + rand() * 4)}" fill="${col}" opacity="${r2(0.3 + rand() * 0.5)}"/>`;
        for (let j = 0; j < 2; j++) {
          if (rand() < 0.4) continue;
          const x = rand() * W;
          out += `<path d="M${r1(x)} 0Q${r1(x + (rand() - 0.5) * 30)} ${H / 2} ${r1(x + (rand() - 0.5) * 20)} ${H}" stroke="${col}" stroke-width="1.6" opacity=".45" fill="none"/>`;
        }
        return out;
      },
    });
  for (const c of ["white", "black", "yellow", "red", "blue", "pink", "green", "cream"] as ColorName[])
    add({
      slug: `marching-${c}`,
      name: `${cname(c)} moving dashed border`,
      category: "Frames",
      animated: true,
      draw: (W, H, f, F) => {
        const u = m(W, H);
        const t = u * 0.012;
        const period = t * 6;
        return `<rect x="${u * 0.04}" y="${u * 0.04}" width="${W - u * 0.08}" height="${H - u * 0.08}" rx="${u * 0.02}" fill="none" stroke="${C[c]}" stroke-width="${r1(t)}" stroke-linecap="round" stroke-dasharray="${r1(t * 3)} ${r1(t * 3)}" stroke-dashoffset="${r1((-f / F) * period)}"/>`;
      },
    });
  for (const c of ["white", "gold", "red", "blue", "pink", "green", "yellow", "sky"] as ColorName[])
    add({
      slug: `glow-${c}`,
      name: `${cname(c)} pulsing glow border`,
      category: "Light",
      animated: true,
      draw: (W, H, f, F) => {
        const u = m(W, H);
        const k = 0.5 + 0.5 * Math.sin(TAU * (f / F));
        return `<defs><filter id="b" x="-5%" y="-5%" width="110%" height="110%"><feGaussianBlur stdDeviation="${r1(u * 0.012)}"/></filter></defs><rect x="${u * 0.03}" y="${u * 0.03}" width="${W - u * 0.06}" height="${H - u * 0.06}" rx="${u * 0.03}" fill="none" stroke="${C[c]}" stroke-width="${r1(u * (0.012 + 0.012 * k))}" filter="url(#b)" opacity="${r2(0.55 + 0.45 * k)}"/><rect x="${u * 0.03}" y="${u * 0.03}" width="${W - u * 0.06}" height="${H - u * 0.06}" rx="${u * 0.03}" fill="none" stroke="${C[c]}" stroke-width="${r1(u * 0.004)}"/>`;
      },
    });
  for (const c of ["red", "pink"] as ColorName[])
    add({
      slug: `heartbeat-border-${c}`,
      name: `${cname(c)} heartbeat border`,
      category: "Love",
      animated: true,
      draw: (W, H, f, F) => {
        const u = m(W, H);
        const p = f / F;
        const k = bump(p, 0.12, 0.08) + 0.7 * bump(p, 0.36, 0.08);
        const t = u * (0.015 + 0.03 * k);
        return `<rect x="${r1(t / 2)}" y="${r1(t / 2)}" width="${r1(W - t)}" height="${r1(H - t)}" fill="none" stroke="${C[c]}" stroke-width="${r1(t)}" opacity="${r2(0.6 + 0.4 * k)}"/>`;
      },
    });
  for (const [label, o] of [["light", 0.1], ["strong", 0.2]] as const)
    add({
      slug: `scanlines-rolling-${label}`,
      name: `Rolling scanlines, ${label}`,
      category: "Retro",
      animated: true,
      draw: (W, H, f, F) => {
        const y = (f / F) * H;
        return `<defs><pattern id="p" width="8" height="8" patternUnits="userSpaceOnUse"><rect width="8" height="3" fill="#000" fill-opacity="${o}"/></pattern><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#fff" stop-opacity=".14"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient></defs><rect width="${W}" height="${H}" fill="url(#p)"/><rect y="${r1(y - H * 0.08)}" width="${W}" height="${r1(H * 0.16)}" fill="url(#g)"/>`;
      },
    });
  for (const c of ["white", "black"] as ColorName[])
    add({
      slug: `rec-${c}`,
      name: `${cname(c)} recording frame`,
      category: "Camera",
      animated: true,
      draw: (W, H, f) => {
        const u = m(W, H);
        const i = u * 0.06;
        const L = u * 0.1;
        const t = u * 0.008;
        const d = `M${i} ${i + L}V${i}H${i + L}M${W - i - L} ${i}H${W - i}V${i + L}M${W - i} ${H - i - L}V${H - i}H${W - i - L}M${i + L} ${H - i}H${i}V${H - i - L}`;
        const fs = u * 0.045;
        const dot = f < 6 ? `<circle cx="${r1(i + u * 0.06)}" cy="${r1(i + u * 0.07)}" r="${r1(u * 0.016)}" fill="${C.red}"/>` : "";
        const bat = `<rect x="${r1(W - i - u * 0.13)}" y="${r1(i + u * 0.05)}" width="${r1(u * 0.08)}" height="${r1(u * 0.04)}" rx="${r1(u * 0.006)}" fill="none" stroke="${C[c]}" stroke-width="${r1(t * 0.6)}"/><rect x="${r1(W - i - u * 0.123)}" y="${r1(i + u * 0.057)}" width="${r1(u * 0.05)}" height="${r1(u * 0.026)}" fill="${C[c]}"/><rect x="${r1(W - i - u * 0.048)}" y="${r1(i + u * 0.062)}" width="${r1(u * 0.008)}" height="${r1(u * 0.016)}" fill="${C[c]}"/>`;
        return `<path d="${d}" fill="none" stroke="${C[c]}" stroke-width="${r1(t)}" stroke-linecap="round"/>${dot}<text x="${r1(i + u * 0.09)}" y="${r1(i + u * 0.085)}" font-family="Arial, Helvetica, sans-serif" font-weight="700" font-size="${r1(fs)}" fill="${C[c]}">REC</text>${bat}`;
      },
    });
  for (const c of ["white", "yellow"] as ColorName[])
    add({
      slug: `focus-${c}`,
      name: `${cname(c)} focus box`,
      category: "Camera",
      animated: true,
      draw: (W, H, f, F) => {
        const u = m(W, H);
        const k = 1 + 0.06 * Math.sin(TAU * (f / F));
        const s = u * 0.18 * k;
        const L = s * 0.35;
        const cx = W / 2;
        const cy = H / 2;
        const d = `M${r1(cx - s)} ${r1(cy - s + L)}V${r1(cy - s)}H${r1(cx - s + L)}M${r1(cx + s - L)} ${r1(cy - s)}H${r1(cx + s)}V${r1(cy - s + L)}M${r1(cx + s)} ${r1(cy + s - L)}V${r1(cy + s)}H${r1(cx + s - L)}M${r1(cx - s + L)} ${r1(cy + s)}H${r1(cx - s)}V${r1(cy + s - L)}`;
        return `<path d="${d}" fill="none" stroke="${C[c]}" stroke-width="${r1(u * 0.007)}"/><path d="M${cx - u * 0.02} ${cy}H${cx + u * 0.02}M${cx} ${cy - u * 0.02}V${cy + u * 0.02}" stroke="${C[c]}" stroke-width="${r1(u * 0.004)}"/>`;
      },
    });
  for (const [label, a] of [["warm", C.coral], ["red", C.red], ["gold", C.gold]] as [string, string][])
    add({
      slug: `leak-drift-${label}`,
      name: `Moving light leak, ${label}`,
      category: "Light",
      animated: true,
      draw: (W, H, f, F) => {
        const p = f / F;
        const cx = r2(0.15 + 0.2 * Math.sin(TAU * p));
        const cy = r2(0.3 + 0.15 * Math.cos(TAU * p));
        return `<defs><radialGradient id="g" cx="${cx}" cy="${cy}" r=".7"><stop offset="0" stop-color="${a}" stop-opacity="${r2(0.55 + 0.2 * Math.sin(TAU * p))}"/><stop offset="1" stop-color="${a}" stop-opacity="0"/></radialGradient></defs><rect width="${W}" height="${H}" fill="url(#g)"/>`;
      },
    });
  for (const c of ["white", "gold"] as ColorName[])
    add({
      slug: `corner-sparkles-${c}`,
      name: `${cname(c)} sparkles in the corners`,
      category: "Sparkle",
      animated: true,
      draw: (W, H, f) => {
        const u = m(W, H);
        const spots: [number, number, number][] = [
          [u * 0.1, u * 0.1, 0], [u * 0.2, u * 0.07, 3], [u * 0.07, u * 0.2, 6],
          [W - u * 0.1, H - u * 0.1, 2], [W - u * 0.2, H - u * 0.07, 5], [W - u * 0.07, H - u * 0.2, 8],
        ];
        return spots
          .map(([x, y, st]) => {
            const k = (f - st + 12) % 12;
            const s = k < 6 ? Math.sin((Math.PI * k) / 5) : 0;
            return s > 0.05 ? `<path d="${STAR4}" transform="translate(${r1(x)} ${r1(y)}) scale(${r2((s * u * 0.06) / 10)})" fill="${C[c]}"/>` : "";
          })
          .join("");
      },
    });
  add({
    slug: "live-badge",
    name: "Blinking live badge",
    category: "Camera",
    animated: true,
    draw: (W, H, f) => {
      const u = m(W, H);
      const x = u * 0.06;
      const y = u * 0.06;
      const w = u * 0.2;
      const h = u * 0.075;
      return `<rect x="${r1(x)}" y="${r1(y)}" width="${r1(w)}" height="${r1(h)}" rx="${r1(u * 0.012)}" fill="${C.red}"/>${f < 6 ? `<circle cx="${r1(x + h * 0.5)}" cy="${r1(y + h / 2)}" r="${r1(h * 0.16)}" fill="#fff"/>` : ""}<text x="${r1(x + h * 0.9)}" y="${r1(y + h * 0.7)}" font-family="Arial, Helvetica, sans-serif" font-weight="700" font-size="${r1(h * 0.55)}" fill="#fff">LIVE</text>`;
    },
  });
  add({
    slug: "flash",
    name: "Camera flash",
    category: "Camera",
    animated: true,
    draw: (W, H, f) => (f < 4 ? `<rect width="${W}" height="${H}" fill="#fff" opacity="${r2(at([0.9, 0.55, 0.25, 0.08], f))}"/>` : ""),
  });
}

function buildOverlays() {
  staticOverlays();
  animatedOverlays();
  const F = 12;
  overlays.forEach((o) => {
    ASPECT_KEYS.forEach((aspect) => {
      const [W, H] = ASPECTS[aspect];
      claim(`o/${o.slug}-${aspect}`);
      const path = `o/${o.slug}-${aspect}`;
      if (!o.animated) {
        const content = o.draw(W, H, 0, 1, mulberry32(hash(o.slug)));
        write(path, `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${content}</svg>`);
        return;
      }
      // Animated overlays raster at half size per frame to keep the sprite sheet's memory reasonable.
      const fw = W / 2;
      const fh = H / 2;
      let frames = "";
      for (let f = 0; f < F; f++) {
        // Ids are per frame: patterns and gradients must not leak between frames.
        const content = o.draw(W, H, f, F, mulberry32(hash(o.slug))).replace(/id="(\w)"/g, `id="$1${f}"`).replace(/url\(#(\w)\)/g, `url(#$1${f})`);
        frames += `<svg x="${f * W}" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" overflow="hidden">${content}</svg>`;
      }
      write(path, `<svg xmlns="http://www.w3.org/2000/svg" width="${fw * F}" height="${fh}" viewBox="0 0 ${W * F} ${H}">${o.defs ? `<defs>${o.defs}</defs>` : ""}${frames}</svg>`);
    });
  });
}

// ---------- run ----------

for (const dir of ["s", "a", "o"]) {
  rmSync(join(OUT, dir), { recursive: true, force: true });
  mkdirSync(join(OUT, dir), { recursive: true });
}
buildIcons();
buildOverlays();
writeFileSync(join(OUT, "LICENSE-lucide.txt"), readFileSync(join(WEB, "node_modules", "lucide-react", "LICENSE"), "utf8"));

const categories = [...new Set([...staticList, ...animatedList].map(([, c]) => c).concat(overlays.map((o) => o.category)))];
const ci = (c: string) => categories.indexOf(c);
const ts =
  `/* Generated by scripts/build-stickers.ts (pnpm stickers:build). Do not edit by hand. */

` +
  `export const LIBRARY_CATEGORIES: readonly string[] = ${JSON.stringify(categories)};

` +
  `/** Static icon stickers under /stickers/s/: "slug:category index", comma separated. */
` +
  `export const STATIC_ICONS = ${JSON.stringify(staticList.map(([n, c]) => `${n}:${ci(c)}`).join(","))};

` +
  `/** Animated icon stickers under /stickers/a/ (12 frames at 12 fps), in the same form. */
` +
  `export const ANIMATED_ICONS = ${JSON.stringify(animatedList.map(([n, c]) => `${n}:${ci(c)}`).join(","))};

` +
  `/** Overlays under /stickers/o/: "slug|name|category index|animated", each in four aspect files. */
` +
  `export const OVERLAYS = ${JSON.stringify(overlays.map((o) => `${o.slug}|${o.name}|${ci(o.category)}|${o.animated ? 1 : 0}`).join(";"))};
`;
writeFileSync(join(WEB, "src", "shared", "sticker-library.ts"), ts);

console.log(`static ${staticList.length}, animated ${animatedList.length}, overlays ${overlays.length} (${overlays.filter((o) => o.animated).length} animated)`);
