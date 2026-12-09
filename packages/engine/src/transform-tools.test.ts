import { validateDoc, type Doc, type NodeId } from "@vash/schema";
import { describe, expect, it } from "vitest";
import { applyCommand, type Command } from "./commands";
import { alignNodes, distributeNodes, flipNodes, movableLayers, resetRotation, rotateNodes } from "./transform-tools";
import { apply } from "./math";
import { worldBounds } from "./hit-test";
import { worldMatrix } from "./scene";
import { docWith, group, rect } from "./test-docs";

const run = (doc: Doc, command: Command | null): Doc => {
  if (!command) throw new Error("expected a command");
  return applyCommand(doc, command).doc;
};
const bounds = (doc: Doc, id: NodeId) => {
  const box = worldBounds(doc, id);
  if (!box) throw new Error(`no bounds for ${id}`);
  return box;
};
const near = (a: number, b: number) => expect(a).toBeCloseTo(b, 6);

describe("movableLayers", () => {
  it("keeps top-level unlocked layers in document order and drops group children and locked layers", () => {
    const doc = docWith(
      [rect("a", { x: 100 }), rect("locked", { x: 200 }), group("g", { x: 500 }, ["inner"])],
      [rect("inner", { x: 0 })],
    );
    doc.nodes.locked = { ...doc.nodes.locked!, lock: "locked" };
    expect(movableLayers(doc, ["g", "locked", "inner", "a"])).toEqual(["a", "g"]);
  });
});

describe("alignNodes", () => {
  const doc = docWith([rect("a", { x: 200, y: 300 }, 100, 100), rect("b", { x: 600, y: 500 }, 200, 50)]);

  it("aligns the left edges of two layers to the leftmost one", () => {
    const next = run(doc, alignNodes(doc, ["a", "b"], "left", "selection"));
    near(bounds(next, "a").minX, 150);
    near(bounds(next, "b").minX, 150);
    expect(bounds(next, "a").minY).toBe(bounds(doc, "a").minY);
  });

  it("aligns right edges, top edges and bottom edges to the combined bounds", () => {
    const right = run(doc, alignNodes(doc, ["a", "b"], "right", "selection"));
    near(bounds(right, "a").maxX, 700);
    near(bounds(right, "b").maxX, 700);

    // a spans y 250..350, b spans y 475..525.
    const top = run(doc, alignNodes(doc, ["a", "b"], "top", "selection"));
    near(bounds(top, "a").minY, 250);
    near(bounds(top, "b").minY, 250);

    const bottom = run(doc, alignNodes(doc, ["a", "b"], "bottom", "selection"));
    near(bounds(bottom, "a").maxY, 525);
    near(bounds(bottom, "b").maxY, 525);
  });

  it("aligns centres on both axes", () => {
    // Combined x span is 150..700 (centre 425); combined y span is 250..525 (centre 387.5).
    const cx = run(doc, alignNodes(doc, ["a", "b"], "center-x", "selection"));
    near((bounds(cx, "a").minX + bounds(cx, "a").maxX) / 2, 425);
    near((bounds(cx, "b").minX + bounds(cx, "b").maxX) / 2, 425);

    const cy = run(doc, alignNodes(doc, ["a", "b"], "center-y", "selection"));
    near((bounds(cy, "a").minY + bounds(cy, "a").maxY) / 2, 387.5);
    near((bounds(cy, "b").minY + bounds(cy, "b").maxY) / 2, 387.5);
  });

  it("aligns each layer to the artboard edges", () => {
    const next = run(doc, alignNodes(doc, ["a"], "right", "artboard"));
    near(bounds(next, "a").maxX, 1000);
    expect(bounds(next, "a").minY).toBe(bounds(doc, "a").minY);

    const centred = run(doc, alignNodes(doc, ["a"], "center-x", "artboard"));
    near((bounds(centred, "a").minX + bounds(centred, "a").maxX) / 2, 500);
  });

  it("aligns to the artboard when several layers are chosen", () => {
    const next = run(doc, alignNodes(doc, ["a", "b"], "top", "artboard"));
    near(bounds(next, "a").minY, 0);
    near(bounds(next, "b").minY, 0);
  });

  it("uses rotated bounds for a rotated layer", () => {
    const tilted = docWith([rect("r", { x: 300, y: 300, rotation: 45 }, 100, 100), rect("s", { x: 700, y: 300 }, 100, 100)]);
    // A 100 square turned 45 degrees reaches 50 * sqrt(2) either side of its centre.
    const half = 50 * Math.SQRT2;
    near(bounds(tilted, "r").minX, 300 - half);
    const next = run(tilted, alignNodes(tilted, ["r", "s"], "left", "selection"));
    near(bounds(next, "r").minX, bounds(next, "s").minX);
    near(bounds(next, "s").minX, 300 - half);
  });

  it("returns null for a single layer when aligning to the selection", () => {
    expect(alignNodes(doc, ["a"], "left", "selection")).toBeNull();
  });

  it("returns null when nothing would move", () => {
    const aligned = docWith([rect("a", { x: 100 }, 100, 100), rect("b", { x: 100 }, 50, 50)]);
    expect(alignNodes(aligned, ["a", "b"], "center-x", "selection")).toBeNull();
    expect(alignNodes(doc, [], "left", "selection")).toBeNull();
  });

  it("ignores group children and locked layers", () => {
    const withGroup = docWith([rect("a", { x: 200 }), group("g", { x: 600 }, ["inner"]), rect("b", { x: 400 })], [rect("inner", { x: 900 })]);
    withGroup.nodes.b = { ...withGroup.nodes.b!, lock: "content-only" };
    // a's left edge (150) is the target: the group (left edge 500) moves, the locked b and the group child do not.
    const next = run(withGroup, alignNodes(withGroup, ["a", "g", "inner", "b"], "left", "selection"));
    expect(next.nodes.b).toEqual(withGroup.nodes.b);
    expect(next.nodes.inner).toEqual(withGroup.nodes.inner);
    expect(next.nodes.a).toEqual(withGroup.nodes.a);
    expect(next.nodes.g!.transform.x).toBe(250);
  });

  it("returns null when only locked layers are chosen", () => {
    const locked = docWith([rect("a", { x: 200 }), rect("b", { x: 400 })]);
    locked.nodes.a = { ...locked.nodes.a!, lock: "locked" };
    locked.nodes.b = { ...locked.nodes.b!, lock: "locked" };
    expect(alignNodes(locked, ["a", "b"], "left", "artboard")).toBeNull();
  });
});

describe("distributeNodes", () => {
  it("spaces three layers horizontally with equal gaps and keeps the outer two in place", () => {
    const doc = docWith([rect("a", { x: 100 }, 100, 100), rect("b", { x: 320 }, 60, 100), rect("c", { x: 800 }, 200, 100)]);
    const next = run(doc, distributeNodes(doc, ["a", "b", "c"], "x"));
    expect(bounds(next, "a")).toEqual(bounds(doc, "a"));
    expect(bounds(next, "c")).toEqual(bounds(doc, "c"));
    const gapLeft = bounds(next, "b").minX - bounds(next, "a").maxX;
    const gapRight = bounds(next, "c").minX - bounds(next, "b").maxX;
    near(gapLeft, gapRight);
    near(gapLeft, (bounds(doc, "c").maxX - bounds(doc, "a").minX - (100 + 60 + 200)) / 2);
  });

  it("spaces layers vertically in the order they sit on the artboard, not the order they were picked", () => {
    // 50-high layers spanning y 75..925 in total: 200 of layer, so each gap is (850 - 200) / 3.
    const doc = docWith([rect("a", { y: 100 }, 50, 50), rect("b", { y: 500 }, 50, 50), rect("c", { y: 250 }, 50, 50), rect("d", { y: 900 }, 50, 50)]);
    const next = run(doc, distributeNodes(doc, ["d", "b", "a", "c"], "y"));
    const order = ["a", "c", "b", "d"];
    expect(bounds(next, "a").minY).toBe(bounds(doc, "a").minY);
    expect(bounds(next, "d").minY).toBe(bounds(doc, "d").minY);
    for (let i = 1; i < order.length; i++) {
      near(bounds(next, order[i]!).minY - bounds(next, order[i - 1]!).maxY, 650 / 3);
    }
  });

  it("returns null with fewer than three layers", () => {
    const doc = docWith([rect("a", { x: 100 }), rect("b", { x: 500 })]);
    expect(distributeNodes(doc, ["a", "b"], "x")).toBeNull();
  });

  it("returns null when the gaps are already equal", () => {
    const doc = docWith([rect("a", { x: 100 }, 100, 100), rect("b", { x: 300 }, 100, 100), rect("c", { x: 500 }, 100, 100)]);
    expect(distributeNodes(doc, ["a", "b", "c"], "x")).toBeNull();
  });
});

describe("flipNodes", () => {
  it("mirrors an unrotated layer in place by negating its scale", () => {
    const doc = docWith([rect("a", { x: 300, y: 200, scaleX: 1.5, scaleY: 1 }, 100, 80)]);
    const flipped = run(doc, flipNodes(doc, ["a"], "x"));
    expect(flipped.nodes.a!.transform).toEqual({ x: 300, y: 200, rotation: 0, scaleX: -1.5, scaleY: 1 });
    expect(bounds(flipped, "a")).toEqual(bounds(doc, "a"));
    expect(run(doc, flipNodes(doc, ["a"], "y")).nodes.a!.transform.scaleY).toBe(-1);
  });

  it("gives a rotated layer the mirror image on screen across the vertical and horizontal axes", () => {
    const doc = docWith([rect("a", { x: 400, y: 300, rotation: 30, scaleX: 1.2, scaleY: 0.8 }, 100, 60)]);
    const points = [
      { x: 10, y: -20 },
      { x: -35, y: 22 },
      { x: 0, y: 0 },
    ];
    const before = worldMatrix(doc, "a");
    const centre = { x: 400, y: 300 };

    const mirrorX = worldMatrix(run(doc, flipNodes(doc, ["a"], "x")), "a");
    for (const p of points) {
      const onScreen = apply(before, p);
      const got = apply(mirrorX, p);
      near(got.x, 2 * centre.x - onScreen.x);
      near(got.y, onScreen.y);
    }

    const mirrorY = worldMatrix(run(doc, flipNodes(doc, ["a"], "y")), "a");
    for (const p of points) {
      const onScreen = apply(before, p);
      const got = apply(mirrorY, p);
      near(got.x, onScreen.x);
      near(got.y, 2 * centre.y - onScreen.y);
    }
  });

  it("keeps the centre and the rotated bounds of a layer when flipped", () => {
    const doc = docWith([rect("a", { x: 400, y: 300, rotation: 30 }, 100, 60)]);
    const flipped = run(doc, flipNodes(doc, ["a"], "x"));
    expect(flipped.nodes.a!.transform.x).toBe(400);
    expect(flipped.nodes.a!.transform.y).toBe(300);
    const a = bounds(doc, "a");
    const b = bounds(flipped, "a");
    near(a.minX, b.minX);
    near(a.maxX, b.maxX);
    near(a.minY, b.minY);
    near(a.maxY, b.maxY);
  });

  it("flips several layers as one undo step and validates", () => {
    const doc = docWith([rect("a", { x: 200 }), rect("b", { x: 600, rotation: 90 })]);
    const command = flipNodes(doc, ["a", "b"], "x");
    expect(command?.type).toBe("batch");
    const next = run(doc, command);
    expect(validateDoc(next)).toMatchObject({ ok: true });
    expect(applyCommand(next, applyCommand(doc, command!).inverse).doc).toEqual(doc);
  });

  it("returns null when nothing is selected at top level", () => {
    const doc = docWith([group("g", { x: 500 }, ["inner"])], [rect("inner", { x: 0 })]);
    expect(flipNodes(doc, ["inner"], "x")).toBeNull();
  });
});

describe("rotateNodes", () => {
  it("turns each layer clockwise about its own centre", () => {
    const doc = docWith([rect("a", { x: 300, y: 300 }, 200, 100), rect("b", { x: 700, y: 300 }, 100, 100)]);
    const next = run(doc, rotateNodes(doc, ["a", "b"], 90));
    expect(next.nodes.a!.transform).toMatchObject({ x: 300, y: 300, rotation: 90 });
    expect(next.nodes.b!.transform).toMatchObject({ x: 700, y: 300, rotation: 90 });
    const a = bounds(next, "a");
    near(a.maxX - a.minX, 100);
    near(a.maxY - a.minY, 200);
  });

  it("wraps the result into 0 to 360 degrees", () => {
    const doc = docWith([rect("a", { x: 300 }), rect("b", { x: 700, rotation: 270 })]);
    const next = run(doc, rotateNodes(doc, ["a", "b"], -90));
    expect(next.nodes.a!.transform.rotation).toBe(270);
    expect(next.nodes.b!.transform.rotation).toBe(180);
    const full = run(next, rotateNodes(next, ["b"], 180));
    expect(full.nodes.b!.transform.rotation).toBe(0);
  });

  it("does not move the layer's centre", () => {
    const doc = docWith([rect("a", { x: 333, y: 222 })]);
    const next = run(doc, rotateNodes(doc, ["a"], -90));
    expect(next.nodes.a!.transform).toMatchObject({ x: 333, y: 222 });
  });

  it("returns null for a whole turn, a zero turn, or a non-finite angle", () => {
    const doc = docWith([rect("a", { x: 300 })]);
    expect(rotateNodes(doc, ["a"], 0)).toBeNull();
    expect(rotateNodes(doc, ["a"], 360)).toBeNull();
    expect(rotateNodes(doc, ["a"], Number.NaN)).toBeNull();
  });

  it("leaves locked layers and group children alone", () => {
    const doc = docWith([rect("a", { x: 300 }), group("g", { x: 600 }, ["inner"])], [rect("inner", { x: 0 })]);
    doc.nodes.a = { ...doc.nodes.a!, lock: "content-only" };
    expect(rotateNodes(doc, ["a", "inner"], 90)).toBeNull();
  });

  it("validates the result", () => {
    const doc = docWith([rect("a", { x: 300 })]);
    expect(validateDoc(run(doc, rotateNodes(doc, ["a"], 45)))).toMatchObject({ ok: true });
  });
});

describe("resetRotation", () => {
  it("straightens rotated layers and keeps their centres", () => {
    const doc = docWith([rect("a", { x: 300, y: 300, rotation: 45 }), rect("b", { x: 700 })]);
    const next = run(doc, resetRotation(doc, ["a", "b"]));
    expect(next.nodes.a!.transform).toMatchObject({ x: 300, y: 300, rotation: 0 });
    expect(next.nodes.b).toEqual(doc.nodes.b);
  });

  it("returns null when every layer is already straight", () => {
    const doc = docWith([rect("a", { x: 300 })]);
    expect(resetRotation(doc, ["a"])).toBeNull();
  });
});
