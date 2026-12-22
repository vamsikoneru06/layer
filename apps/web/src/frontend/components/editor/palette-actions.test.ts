import { EditorCore, insertChart, insertTable } from "@vash/engine";
import { parseDoc, type Doc } from "@vash/schema";
import { describe, expect, it, vi } from "vitest";
import film from "../../../../templates/seed/s-film-today-noir.json";
import contactSheet from "../../../../templates/seed/e-contact-sheet-bone.json";
import margin from "../../../../templates/seed/e-margin-note-bone.json";
import birthday from "../../../../templates/seed/video-birthday-story.json";
import { DEFAULT_VIEW } from "@/frontend/lib/guides";
import { buildActions, type ActionHost, type ActionId } from "./editor-actions";

const docs = [birthday, contactSheet, margin, film].map((d) => ({ ...parseOk(d), kind: "design" }) as Doc);

function parseOk(raw: unknown): Doc {
  const result = parseDoc(structuredClone(raw));
  if (!result.ok) throw new Error(JSON.stringify(result));
  return result.doc;
}

const host = (over: Partial<ActionHost> = {}) => ({ view: DEFAULT_VIEW, measure: (text: string, _f: unknown, size: number) => text.length * size * 0.5, ...over }) as ActionHost;
const actionsOf = (core: EditorCore, h = host()) => buildActions(core.getState(), core, h);

/** Nothing, every single layer, the first three pairs and everything: the selections people make. */
function selections(doc: Doc): string[][] {
  const ids = doc.root;
  return [[], ...ids.map((id) => [id]), ...ids.slice(0, 6).flatMap((a, i) => ids.slice(i + 1, i + 4).map((b) => [a, b])), [...ids]];
}

const EDITS: ActionId[] = [
  "matchRotation", "matchOpacity", "diagonalLineUp", "goldenTopLeft", "goldenTopRight", "goldenBottomLeft", "goldenBottomRight", "cascadeLines",
  "textHierarchy", "cyclePhotos", "resetPhotoFilters", "copyMotion", "depthStagger", "motionTrail", "easeAllSmooth", "easeAllSpring", "insertWatermark",
];

/** A page with what the templates lack: a layer with line breaks, a group, a filtered photo and one animated layer. */
function workbench(): Doc {
  const doc = structuredClone(docs[0]!);
  const text = Object.values(doc.nodes).find((n) => n.type === "text" && doc.root.includes(n.id))!;
  if (text.type === "text") text.content = "One\nTwo\nThree";
  // Templates lock layers in place, which rightly stops most of these: here every layer is free to move.
  for (const n of Object.values(doc.nodes)) n.lock = "free";
  for (const n of Object.values(doc.nodes)) if (n.type === "frame") n.filters = { ...n.filters, brightness: 0.2 } as typeof n.filters;
  doc.video!.layers[text.id] = {
    ...doc.video!.layers[text.id]!,
    animation: { in: { kind: "fade", durationMs: 400, delayMs: 0 }, out: { kind: "none", durationMs: 300, delayMs: 0 } },
  };
  const core = new EditorCore(doc);
  core.select(doc.root.filter((id) => id !== text.id).slice(0, 2));
  actionsOf(core).group.run();
  return parseOk(core.doc);
}

describe("the palette's extra actions", () => {
  it.each(EDITS)("%s leaves a valid design that one undo puts back, on every selection it's offered for", (id) => {
    let ran = 0;
    for (const doc of [workbench(), ...docs]) {
      for (const selection of selections(doc)) {
        const core = new EditorCore(doc);
        core.select(selection);
        const action = actionsOf(core)[id];
        if (action.disabled !== undefined) {
          expect(action.disabled).not.toBe("");
          continue;
        }
        action.run();
        if (core.doc === doc) continue;
        ran++;
        const result = parseDoc(structuredClone(core.doc));
        expect(result.ok ? "ok" : `${doc.id} [${selection.map((s) => doc.nodes[s]!.type)}] ${JSON.stringify(result).slice(0, 300)}`).toBe("ok");
        core.undo();
        expect(core.doc).toEqual(doc);
      }
    }
    expect(ran).toBeGreaterThan(0);
  });

  it("selects every layer of a kind, and says when there are none", () => {
    const core = new EditorCore(structuredClone(docs[1]!));
    const pick = (id: ActionId) => {
      actionsOf(core)[id].run();
      return new Set(core.getState().selection.map((s) => core.doc.nodes[s]!.type));
    };
    expect(pick("selectAllText")).toEqual(new Set(["text"]));
    expect(pick("selectAllPhotos")).toEqual(new Set(["frame"]));
    expect(actionsOf(core).selectAllCharts.disabled).toBe("This page has none.");
    insertChart(core);
    insertTable(core);
    expect(pick("selectAllCharts")).toEqual(new Set(["chart"]));
    expect(pick("selectAllTables")).toEqual(new Set(["table"]));
    const shapes = new EditorCore(structuredClone(docs[3]!));
    actionsOf(shapes).selectAllShapes.run();
    expect(new Set(shapes.getState().selection.map((s) => shapes.doc.nodes[s]!.type))).toEqual(new Set(["shape"]));
  });

  it("hands guides around the selection to the host", () => {
    const core = new EditorCore(structuredClone(docs[1]!));
    const addGuides = vi.fn();
    expect(actionsOf(core).guidesAroundSelection.disabled).toBeDefined();
    core.select([core.doc.root[1]!]);
    actionsOf(core, host({ addGuides })).guidesAroundSelection.run();
    const guides = addGuides.mock.calls[0]![0] as { axis: string; at: number }[];
    expect(new Set(guides.map((g) => g.axis))).toEqual(new Set(["x", "y"]));
    expect(guides.every((g) => Number.isFinite(g.at))).toBe(true);
  });
});
