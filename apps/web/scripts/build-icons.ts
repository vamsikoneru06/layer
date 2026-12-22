/**
 * Generates src/frontend/lib/icon-paths.ts from lucide's icon data. Each icon's elements (path, circle, ellipse,
 * rect, line, polyline, polygon) become one path in the 0 to 1 unit box (lucide draws on a 24 by 24 grid).
 *
 *   corepack pnpm --filter @vash/web exec tsx scripts/build-icons.ts
 */
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { type IconNode, iconNodeToPathData } from "../src/frontend/lib/svg-to-path";

const ICON_ENTRIES: ReadonlyArray<readonly [id: string, category: string]> = [
  // Arrows & UI (keeping original icons first)
  ["arrow-right", "UI & Arrows"],
  ["arrow-up-right", "UI & Arrows"],
  ["arrow-left", "UI & Arrows"],
  ["arrow-down", "UI & Arrows"],
  ["arrow-up", "UI & Arrows"],
  ["check", "UI & Arrows"],
  ["check-check", "UI & Arrows"],
  ["x", "UI & Arrows"],
  ["plus", "UI & Arrows"],
  ["minus", "UI & Arrows"],
  ["search", "UI & Arrows"],
  ["settings", "UI & Arrows"],
  ["sliders-horizontal", "UI & Arrows"],
  ["filter", "UI & Arrows"],
  ["bookmark", "UI & Arrows"],
  ["menu", "UI & Arrows"],
  ["grid-2x2", "UI & Arrows"],
  ["layers", "UI & Arrows"],
  ["lock", "UI & Arrows"],
  ["unlock", "UI & Arrows"],
  ["eye", "UI & Arrows"],
  ["download", "UI & Arrows"],
  ["upload", "UI & Arrows"],
  ["external-link", "UI & Arrows"],

  // Social & Creator
  ["heart", "Social"],
  ["star", "Social"],
  ["thumbs-up", "Social"],
  ["smile", "Social"],
  ["bell", "Social"],
  ["message-circle", "Social"],
  ["share-2", "Social"],
  ["send", "Social"],
  ["link", "Social"],
  ["at-sign", "Social"],
  ["hash", "Social"],
  ["user", "Social"],
  ["users", "Social"],
  ["mic", "Social"],
  ["headphones", "Social"],
  ["video", "Social"],
  ["play", "Social"],
  ["radio", "Social"],
  ["podcast", "Social"],
  ["rss", "Social"],
  ["megaphone", "Social"],

  // Celebration & Occasions
  ["gift", "Celebration"],
  ["cake", "Celebration"],
  ["party-popper", "Celebration"],
  ["sparkles", "Celebration"],
  ["sparkle", "Celebration"],
  ["crown", "Celebration"],
  ["award", "Celebration"],
  ["trophy", "Celebration"],
  ["medal", "Celebration"],
  ["graduation-cap", "Celebration"],
  ["ribbon", "Celebration"],
  ["gem", "Celebration"],
  ["ticket", "Celebration"],
  ["music", "Celebration"],
  ["guitar", "Celebration"],
  ["flame", "Celebration"],

  // Nature & Weather
  ["sun", "Nature"],
  ["moon", "Nature"],
  ["moon-star", "Nature"],
  ["cloud", "Nature"],
  ["cloud-sun", "Nature"],
  ["cloud-rain", "Nature"],
  ["snowflake", "Nature"],
  ["umbrella", "Nature"],
  ["leaf", "Nature"],
  ["flower", "Nature"],
  ["flower-2", "Nature"],
  ["sprout", "Nature"],
  ["trees", "Nature"],
  ["mountain", "Nature"],
  ["waves", "Nature"],
  ["wind", "Nature"],
  ["droplet", "Nature"],
  ["rainbow", "Nature"],
  ["feather", "Nature"],

  // Food & Cafe
  ["coffee", "Food & Cafe"],
  ["cup-soda", "Food & Cafe"],
  ["utensils", "Food & Cafe"],
  ["chef-hat", "Food & Cafe"],
  ["croissant", "Food & Cafe"],
  ["pizza", "Food & Cafe"],
  ["apple", "Food & Cafe"],
  ["cherry", "Food & Cafe"],
  ["grape", "Food & Cafe"],
  ["carrot", "Food & Cafe"],
  ["wine", "Food & Cafe"],
  ["cookie", "Food & Cafe"],
  ["ice-cream-cone", "Food & Cafe"],

  // Travel & Places
  ["map-pin", "Travel"],
  ["map", "Travel"],
  ["compass", "Travel"],
  ["globe", "Travel"],
  ["plane", "Travel"],
  ["train-front", "Travel"],
  ["car", "Travel"],
  ["bike", "Travel"],
  ["ship", "Travel"],
  ["anchor", "Travel"],
  ["luggage", "Travel"],
  ["tent", "Travel"],
  ["house", "Travel"],
  ["building-2", "Travel"],
  ["landmark", "Travel"],

  // Business & Productivity
  ["briefcase", "Business"],
  ["calendar", "Business"],
  ["clock", "Business"],
  ["phone", "Business"],
  ["mail", "Business"],
  ["shopping-bag", "Business"],
  ["shopping-cart", "Business"],
  ["credit-card", "Business"],
  ["wallet", "Business"],
  ["tag", "Business"],
  ["percent", "Business"],
  ["trending-up", "Business"],
  ["bar-chart-3", "Business"],
  ["pie-chart", "Business"],
  ["target", "Business"],
  ["shield-check", "Business"],
  ["file-text", "Business"],
  ["folder", "Business"],

  // Creative & Tools
  ["camera", "Creative"],
  ["image", "Creative"],
  ["palette", "Creative"],
  ["paintbrush", "Creative"],
  ["pen-tool", "Creative"],
  ["pencil", "Creative"],
  ["scissors", "Creative"],
  ["wand-sparkles", "Creative"],
  ["zap", "Creative"],
  ["lightbulb", "Creative"],
  ["book-open", "Creative"],
  ["code-2", "Creative"],
  ["cpu", "Creative"],
  ["monitor", "Creative"],
  ["smartphone", "Creative"],
  ["printer", "Creative"],
];

const LABEL_OVERRIDES: Record<string, string> = {
  house: "Home",
  "share-2": "Share",
  "message-circle": "Message",
  x: "Close",
  "bar-chart-3": "Bar chart",
  "code-2": "Code",
  "building-2": "Building",
  "grid-2x2": "Grid",
};

const FILE_OVERRIDES: Record<string, string> = { smile: "face-slightly-smiling" };

function labelFor(name: string): string {
  if (name in LABEL_OVERRIDES) return LABEL_OVERRIDES[name]!;
  const words = name.replace(/-/g, " ");
  return words.charAt(0).toUpperCase() + words.slice(1);
}

const outFile = fileURLToPath(new URL("../src/frontend/lib/icon-paths.ts", import.meta.url));

interface LucideModule {
  __iconData: { name: string; node: IconNode };
}

const icons: { id: string; name: string; category: string; d: string }[] = [];
const skipped: string[] = [];

for (const [id, category] of ICON_ENTRIES) {
  let mod: LucideModule;
  try {
    mod = (await import(`lucide-react/dist/esm/icons/${FILE_OVERRIDES[id] ?? id}.mjs`)) as LucideModule;
  } catch {
    skipped.push(id);
    continue;
  }
  if (!mod?.__iconData?.node) {
    skipped.push(id);
    continue;
  }
  icons.push({ id, name: labelFor(id), category, d: iconNodeToPathData(mod.__iconData.node) });
}

const header = `// Generated by apps/web/scripts/build-icons.ts from lucide (https://lucide.dev), ISC License,
// Copyright (c) for portions of Lucide are held by Cole Bemis 2013-2022 as part of Feather (MIT). All other copyright (c) for Lucide are held by Lucide Contributors 2022.
// Do not edit by hand.
export interface IconPath { id: string; name: string; category: string; d: string }
export const ICONS: readonly IconPath[] = [
`;

const body = icons
  .map((icon) => `  {\n    id: ${JSON.stringify(icon.id)},\n    name: ${JSON.stringify(icon.name)},\n    category: ${JSON.stringify(icon.category)},\n    d: ${JSON.stringify(icon.d)},\n  },\n`)
  .join("");

writeFileSync(outFile, `${header}${body}];\n`);
console.log(`wrote ${icons.length} icons to ${outFile}${skipped.length ? `; skipped: ${skipped.join(", ")}` : ""}`);
