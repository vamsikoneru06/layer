import { createEmptyDoc, parseDoc, type Doc, type GroupNode, type TextNode } from "@vash/schema";
import { describe, expect, it } from "vitest";
import { mergeDocs, normalise } from "./merge";

const text = (id: string, content = id, x = 100): TextNode => ({
  id,
  type: "text",
  name: id,
  transform: { x, y: 100, rotation: 0, scaleX: 1, scaleY: 1 },
  width: 300,
  height: 80,
  opacity: 1,
  visible: true,
  lock: "free",
  content,
  font: { family: "Poppins", weight: 400, style: "normal" },
  size: 32,
  color: "#111111",
  align: "left",
  lineHeight: 1.2,
  letterSpacing: 0,
  fit: "shrink",
  maxChars: null,
});

const group = (id: string, children: string[]): GroupNode => ({
  id,
  type: "group",
  name: id,
  transform: { x: 200, y: 200, rotation: 0, scaleX: 1, scaleY: 1 },
  width: 400,
  height: 400,
  opacity: 1,
  visible: true,
  lock: "free",
  children,
});

function page(nodes: (TextNode | GroupNode)[], root: string[]): Doc {
  return { ...createEmptyDoc({ id: "p1", kind: "design", title: "Page", format: "ig-post" }), nodes: Object.fromEntries(nodes.map((n) => [n.id, n])), root };
}

const valid = (doc: Doc) => parseDoc(doc, { kind: "design" }).ok;

describe("mergeDocs", () => {
  const base = page([text("a"), text("b"), text("c")], ["a", "b", "c"]);

  it("keeps a change made on either side to different layers", () => {
    const mine = page([text("a", "mine"), text("b"), text("c")], ["a", "b", "c"]);
    const theirs = page([text("a"), text("b", "theirs"), text("c")], ["a", "b", "c"]);
    const merged = mergeDocs(base, mine, theirs);
    expect((merged.nodes.a as TextNode).content).toBe("mine");
    expect((merged.nodes.b as TextNode).content).toBe("theirs");
    expect(valid(merged)).toBe(true);
  });

  it("keeps mine when both changed the same layer", () => {
    const mine = page([text("a", "mine"), text("b"), text("c")], ["a", "b", "c"]);
    const theirs = page([text("a", "theirs"), text("b"), text("c")], ["a", "b", "c"]);
    expect((mergeDocs(base, mine, theirs).nodes.a as TextNode).content).toBe("mine");
  });

  it("keeps layers added on both sides, theirs after mine", () => {
    const mine = page([text("a"), text("b"), text("c"), text("m")], ["a", "b", "c", "m"]);
    const theirs = page([text("a"), text("b"), text("c"), text("t")], ["a", "b", "c", "t"]);
    const merged = mergeDocs(base, mine, theirs);
    expect(merged.root).toEqual(["a", "b", "c", "m", "t"]);
    expect(valid(merged)).toBe(true);
  });

  it("deletes a layer one side deleted, unless the other side changed it", () => {
    const mine = page([text("a"), text("b")], ["a", "b"]); // I deleted c
    const theirsUntouched = page([text("a"), text("b"), text("c")], ["a", "b", "c"]);
    expect(mergeDocs(base, mine, theirsUntouched).nodes.c).toBeUndefined();

    const theirsEdited = page([text("a"), text("b"), text("c", "edited")], ["a", "b", "c"]);
    const kept = mergeDocs(base, mine, theirsEdited);
    expect((kept.nodes.c as TextNode).content).toBe("edited");
    expect(kept.root).toContain("c");
    expect(valid(kept)).toBe(true);
  });

  it("follows the side that reordered the layers", () => {
    const mine = page([text("a"), text("b"), text("c")], ["a", "b", "c"]);
    const theirs = page([text("a"), text("b"), text("c")], ["c", "b", "a"]);
    expect(mergeDocs(base, mine, theirs).root).toEqual(["c", "b", "a"]);
    expect(mergeDocs(base, theirs, mine).root).toEqual(["c", "b", "a"]);
  });

  it("takes artboard and meta changes key by key", () => {
    const mine: Doc = { ...base, meta: { ...base.meta, title: "Mine" } };
    const theirs: Doc = { ...base, artboard: { ...base.artboard, background: { type: "solid", color: "#000000" } } };
    const merged = mergeDocs(base, mine, theirs);
    expect(merged.meta.title).toBe("Mine");
    expect(merged.artboard.background).toEqual({ type: "solid", color: "#000000" });
  });

  it("stays valid when one side grouped layers the other side deleted", () => {
    const mine = page([text("a"), text("b"), text("c"), group("g", ["a", "b"])], ["g", "c"]);
    const theirs = page([text("b"), text("c")], ["b", "c"]); // they deleted a
    const merged = mergeDocs(base, mine, theirs);
    expect(valid(merged)).toBe(true);
    expect(merged.nodes.a).toBeUndefined();
    expect((merged.nodes.g as GroupNode).children).toEqual(["b"]);
    expect(merged.root).toEqual(["g", "c"]);
  });
});

describe("normalise", () => {
  it("places each layer once, drops missing ids and breaks cycles", () => {
    const doc = page([text("a"), group("g", ["a", "missing", "h"]), group("h", ["g"])], ["a", "g", "a"]);
    const out = normalise(doc);
    expect(out.root).toEqual(["a", "g"]);
    expect((out.nodes.g as GroupNode).children).toEqual(["h"]);
    expect((out.nodes.h as GroupNode).children).toEqual([]);
  });

  it("puts layers nothing refers to at the top", () => {
    const out = normalise(page([text("a"), text("lost")], ["a"]));
    expect(out.root).toEqual(["a", "lost"]);
  });
});
