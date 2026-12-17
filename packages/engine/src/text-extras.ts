import { LIMITS, type Doc, type NodeId, type TextNode } from "@vash/schema";
import type { Command } from "./commands";
import type { EditMode } from "./policy";
import { checked, refuse, type Plan } from "./selection-utils";
import { formatTextContent, graphemes, layoutText, type Measure } from "./text";

/** Tightly resizes the selected TextNode's height (and optionally width) to fit its laid-out lines. */
export function planFitTextBox(doc: Doc, id: NodeId | undefined, measure: Measure, mode: EditMode): Plan {
  if (!id) return refuse("Select a text layer first.");
  const node = doc.nodes[id];
  if (node?.type !== "text") return refuse("Select a text layer first.");
  const wideNode: TextNode = { ...node, width: Math.min(LIMITS.coordinate, Math.max(node.width, 40)), height: 10_000, fit: "none" };
  const layout = layoutText(wideNode, measure);
  const longestLine = Math.max(40, ...layout.lines.map((l) => l.width));
  const nextW = Math.min(node.width, Math.max(40, Math.ceil(longestLine + 8)));
  const exact = layoutText({ ...node, width: nextW, height: 10_000, fit: "none" }, measure);
  const nextH = Math.max(24, Math.min(LIMITS.coordinate, Math.ceil(exact.height + 8)));
  return checked(doc, { type: "update", id, patch: { width: nextW, height: nextH } }, mode, [id], "Fitted box to text content.");
}

/** Syncs font, colour and tracking from `sourceId` to all other text layers (`all`) or matching heading/body role (`role`). */
export function planSyncTextStyle(doc: Doc, sourceId: NodeId | undefined, scope: "all" | "role", mode: EditMode): Plan {
  if (!sourceId) return refuse("Select a text layer to sync its style from.");
  const src = doc.nodes[sourceId];
  if (src?.type !== "text") return refuse("Select a text layer first.");
  const srcHeading = src.size >= 28;
  const commands: Command[] = [];
  for (const node of Object.values(doc.nodes)) {
    if (node.id === src.id || node.type !== "text") continue;
    if (scope === "role" && (node.size >= 28) !== srcHeading) continue;
    commands.push({
      type: "update",
      id: node.id,
      patch: {
        font: { ...src.font },
        color: src.color,
        letterSpacing: src.letterSpacing,
        ...(scope === "role" ? { size: src.size, lineHeight: src.lineHeight } : {}),
      },
    });
  }
  if (commands.length === 0) return refuse("No other matching text layers on this page.");
  return checked(doc, { type: "batch", commands }, mode, [src.id], `Synced style to ${commands.length} text layer${commands.length === 1 ? "" : "s"}.`);
}

/** Snaps stray font sizes on the page to the closest step in a modular typography scale (`base * ratio^k`). */
export function planSnapTypographyScale(doc: Doc, baseSize: number, ratio: number, mode: EditMode): Plan {
  const steps = [-1, 0, 1, 2, 3, 4].map((k) => Math.max(10, Math.min(LIMITS.fontSizeMax, Math.round(baseSize * Math.pow(ratio, k)))));
  const commands: Command[] = [];
  for (const node of Object.values(doc.nodes)) {
    if (node.type !== "text") continue;
    const nearest = steps.reduce((best, s) => (Math.abs(s - node.size) < Math.abs(best - node.size) ? s : best), steps[0]!);
    if (Math.abs(nearest - node.size) >= 1) {
      commands.push({ type: "update", id: node.id, patch: { size: nearest } });
    }
  }
  if (commands.length === 0) return refuse("All text sizes already align with the scale.");
  return checked(doc, { type: "batch", commands }, mode, [], `Snapped ${commands.length} layer size${commands.length === 1 ? "" : "s"} to scale.`);
}

const TOKEN_RE = /\{\{\s*([a-zA-Z0-9_.-]+)\s*\}\}/g;

/** Lists every unique `{{token}}` placeholder present across all text layers on the page. */
export function extractMergeFields(doc: Doc): string[] {
  const seen = new Set<string>();
  for (const node of Object.values(doc.nodes)) {
    if (node.type !== "text") continue;
    for (const m of node.content.matchAll(TOKEN_RE)) {
      if (m[1]) seen.add(m[1]);
    }
  }
  return [...seen];
}

/** Replaces `{{field}}` tokens across every `TextNode` using values from `row` (`Record<string, string>`). */
export function planDataMerge(doc: Doc, row: Record<string, string>, mode: EditMode): Plan {
  const commands: Command[] = [];
  for (const node of Object.values(doc.nodes)) {
    if (node.type !== "text") continue;
    let changed = false;
    const next = node.content.replace(TOKEN_RE, (full, key: string) => {
      if (Object.prototype.hasOwnProperty.call(row, key)) {
        changed = true;
        return String(row[key] ?? "");
      }
      return full;
    });
    if (changed) {
      const capped = graphemes(next).length > LIMITS.textChars ? next.slice(0, LIMITS.textChars) : next;
      commands.push({ type: "update", id: node.id, patch: { content: capped } });
    }
  }
  if (commands.length === 0) return refuse("No `{{field}}` tokens matched keys in that row.");
  return checked(doc, { type: "batch", commands }, mode, [], `Merged data into ${commands.length} text layer${commands.length === 1 ? "" : "s"}.`);
}

/** Generates direct, punchy headline variations from a plain topic phrase (no fluff or invented claims). */
export function generateHookHeadlines(topicRaw: string): string[] {
  const topic = formatTextContent(topicRaw.trim() || "Design Systems", "none");
  return [
    `How to build ${topic} faster`,
    `5 lessons from shipping ${topic}`,
    `Stop guessing with ${topic}`,
    `Inside our workflow for ${topic}`,
    `A practical guide to ${topic}`,
  ];
}
