import { describe, expect, it } from "vitest";
import { createEmptyDoc, parseDoc, type ShapeNode, type TextNode } from "@vash/schema";
import { EditorCore } from "./editor-core";
import {
  applyOccasionTemplateToDoc,
  BEGINNER_GUIDE_TOPICS,
  beginnerGuideForSelection,
  createOccasionDoc,
  OCCASION_DOMAINS,
  OCCASION_THEMES,
  planSwitchOccasionTheme,
} from "./index";

describe("Occasion Domains (15), Switchable Themes (5), and Beginner Guide", () => {
  it("ships 15 distinct occasion/industry domains and 5 distinct themes (75 valid themed templates)", () => {
    expect(OCCASION_DOMAINS.length).toBe(15);
    expect(OCCASION_THEMES.length).toBe(5);
    expect(new Set(OCCASION_DOMAINS.map((d) => d.id)).size).toBe(15);
    expect(new Set(OCCASION_THEMES.map((t) => t.id)).size).toBe(5);

    for (const domain of OCCASION_DOMAINS) {
      for (const theme of OCCASION_THEMES) {
        const doc = createOccasionDoc(domain.id, theme.id, "ig-post");
        const parsed = parseDoc(doc, { kind: "design" });
        expect(parsed.ok, `${domain.id} + ${theme.id}`).toBe(true);
        expect(doc.root.length).toBeGreaterThanOrEqual(7);
        for (const node of Object.values(doc.nodes)) {
          if (node.type === "shape" && node.geometry.kind === "path") {
            const nums = node.geometry.d.match(/-?\d+(\.\d+)?/g)?.map(Number) ?? [];
            expect(nums.length).toBeGreaterThan(0);
            for (const n of nums) {
              expect(n).toBeGreaterThanOrEqual(0);
              expect(n).toBeLessThanOrEqual(1);
            }
          }
        }
      }
    }
  });

  it("applies templates onto the active canvas and re-themes without losing custom edited text", () => {
    const core = new EditorCore(createEmptyDoc({ id: "occ-1", kind: "design", title: "Invite", format: "invitation" }));
    expect(applyOccasionTemplateToDoc(core, "wedding", "botanical-ivory", true)).toBe(true);
    const headlineNode = Object.values(core.doc.nodes).find((n): n is TextNode => n.type === "text" && n.name === "Headline")!;
    expect(headlineNode).toBeTruthy();

    // User customizes text, then switches theme
    core.dispatch({ type: "update", id: headlineNode.id, patch: { content: "Maya & Leo" } });
    const themePlan = planSwitchOccasionTheme(core.doc, "midnight-gold", "design");
    expect(themePlan.ok).toBe(true);
    if (themePlan.ok) expect(core.dispatch(themePlan.command)).toBe(true);

    const updatedHeadline = core.doc.nodes[headlineNode.id] as TextNode;
    expect(updatedHeadline.content).toBe("Maya & Leo");
    expect(core.doc.artboard.background).toEqual({ type: "solid", color: "#111216" });

    // Also verifies landscape formatting proportionally fits
    const wideCore = new EditorCore(createEmptyDoc({ id: "wide", kind: "design", title: "Slide", format: "presentation" }));
    expect(applyOccasionTemplateToDoc(wideCore, "tech-saas", "coastal-sky", true)).toBe(true);
    expect(wideCore.doc.root.length).toBeGreaterThan(0);
  });

  it("provides plain-English What/Why/How beginner topics matched to every selection state", () => {
    expect(BEGINNER_GUIDE_TOPICS.length).toBeGreaterThanOrEqual(8);
    for (const topic of BEGINNER_GUIDE_TOPICS) {
      expect(topic.what.length).toBeGreaterThan(10);
      expect(topic.why.length).toBeGreaterThan(10);
      expect(topic.how.length).toBe(3);
      expect(topic.what + topic.why + topic.how.join("")).not.toContain("\u2014");
    }

    const core = new EditorCore(createEmptyDoc({ id: "bg-1", kind: "design", title: "Learn", format: "ig-post" }));
    expect(beginnerGuideForSelection(core.doc, []).id).toBe("occasion-templates");

    expect(applyOccasionTemplateToDoc(core, "birthday", "botanical-ivory", true)).toBe(true);
    const txtId = Object.values(core.doc.nodes).find((n) => n.type === "text")!.id;
    const shpId = Object.values(core.doc.nodes).find((n): n is ShapeNode => n.type === "shape")!.id;

    expect(beginnerGuideForSelection(core.doc, []).id).toBe("canvas");
    expect(beginnerGuideForSelection(core.doc, [txtId]).id).toBe("text");
    expect(beginnerGuideForSelection(core.doc, [shpId]).id).toBe("shape");
    expect(beginnerGuideForSelection(core.doc, [txtId, shpId]).id).toBe("arrange");
  });
});
