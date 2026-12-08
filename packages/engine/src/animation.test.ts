import { createEmptyDoc, validateDoc, type Doc, type LayerAnimation, type LayerMotion, type MotionKind } from "@vash/schema";
import { describe, expect, it } from "vitest";
import { ANIMATION_PRESETS, animateView, layerLooks, loopAt, motionAt, setAnimation } from "./animation";
import { applyCommand } from "./commands";
import { docWith, group, rect } from "./test-docs";

const KINDS: MotionKind[] = ["none", "fade", "slide-up", "slide-down", "slide-left", "slide-right", "zoom-in", "zoom-out", "pop"];
const motion = (kind: MotionKind, durationMs = 1000, delayMs = 0): LayerMotion => ({ kind, durationMs, delayMs });
const onlyIn = (m: LayerMotion): LayerAnimation => ({ in: m, out: motion("none", 0, 0) });
const onlyOut = (m: LayerMotion): LayerAnimation => ({ in: motion("none", 0, 0), out: m });
const REST = { alpha: 1, dx: 0, dy: 0, scale: 1, rotation: 0, flip: 1, blur: 0, wipe: 1 };

describe("motionAt: in motions", () => {
  it("leaves the layer alone when there is no motion", () => {
    expect(motionAt({ in: motion("none", 0, 0), out: motion("none", 0, 0) }, 100, 1000)).toEqual(REST);
  });

  it("fades in with an ease-out curve, hidden before it starts", () => {
    const anim = onlyIn(motion("fade", 500, 0));
    expect(motionAt(anim, 0, 3000).alpha).toBe(0);
    expect(motionAt(anim, 250, 3000).alpha).toBeCloseTo(0.875, 9);
    expect(motionAt(anim, 250, 3000).alpha).toBeGreaterThan(0.5);
    expect(motionAt(anim, 500, 3000)).toEqual(REST);
    expect(motionAt(anim, 2000, 3000)).toEqual(REST);
  });

  it("waits for the delay before starting", () => {
    const anim = onlyIn(motion("fade", 500, 1000));
    expect(motionAt(anim, 0, 3000).alpha).toBe(0);
    expect(motionAt(anim, 999, 3000).alpha).toBe(0);
    expect(motionAt(anim, 1000, 3000).alpha).toBe(0);
    expect(motionAt(anim, 1500, 3000)).toEqual(REST);
  });

  it("slide-up comes in from below and moves up into place", () => {
    const anim = onlyIn(motion("slide-up"));
    const start = motionAt(anim, 0, 3000);
    expect(start.dy).toBeCloseTo(0.1, 9);
    expect(start.dx).toBe(0);
    expect(start.alpha).toBe(1);
    expect(motionAt(anim, 500, 3000).dy).toBeLessThan(start.dy);
    expect(motionAt(anim, 500, 3000).dy).toBeGreaterThan(0);
    expect(motionAt(anim, 1000, 3000).dy).toBe(0);
  });

  it("slide-down, slide-left and slide-right start from the opposite side", () => {
    expect(motionAt(onlyIn(motion("slide-down")), 0, 3000).dy).toBeCloseTo(-0.1, 9);
    expect(motionAt(onlyIn(motion("slide-left")), 0, 3000).dx).toBeCloseTo(0.1, 9);
    expect(motionAt(onlyIn(motion("slide-right")), 0, 3000).dx).toBeCloseTo(-0.1, 9);
  });

  it("zoom-in grows from 0.6 to 1", () => {
    const anim = onlyIn(motion("zoom-in"));
    expect(motionAt(anim, 0, 3000).scale).toBeCloseTo(0.6, 9);
    expect(motionAt(anim, 500, 3000).scale).toBeGreaterThan(0.6);
    expect(motionAt(anim, 1000, 3000).scale).toBe(1);
  });

  it("zoom-out shrinks from 1.3 to 1", () => {
    const anim = onlyIn(motion("zoom-out"));
    expect(motionAt(anim, 0, 3000).scale).toBeCloseTo(1.3, 9);
    expect(motionAt(anim, 1000, 3000).scale).toBe(1);
  });

  it("pop starts at nothing, overshoots to 1.1 and settles at 1 while fading in", () => {
    const anim = onlyIn(motion("pop", 1000));
    expect(motionAt(anim, 0, 3000)).toEqual({ ...REST, alpha: 0, scale: 0 });
    expect(motionAt(anim, 700, 3000).scale).toBeCloseTo(1.1, 9);
    const peak = Math.max(...Array.from({ length: 101 }, (_, i) => motionAt(anim, i * 10, 3000).scale));
    expect(peak).toBeGreaterThan(1);
    expect(peak).toBeLessThanOrEqual(1.1 + 1e-9);
    expect(motionAt(anim, 1000, 3000)).toEqual(REST);
    expect(motionAt(anim, 250, 3000).alpha).toBeGreaterThan(0.5);
  });
});

describe("motionAt: out motions", () => {
  it("fades out before the scene ends, ending delayMs before the end", () => {
    // Window: 1400 to 1800 of a 2000 ms scene (delay 200, length 400).
    const anim = onlyOut(motion("fade", 400, 200));
    expect(motionAt(anim, 1399, 2000)).toEqual(REST);
    expect(motionAt(anim, 1600, 2000).alpha).toBeCloseTo(0.875, 9);
    expect(motionAt(anim, 1800, 2000).alpha).toBe(0);
    expect(motionAt(anim, 1999, 2000).alpha).toBe(0);
  });

  it("is the in motion played backwards", () => {
    const sceneMs = 3000;
    for (const kind of KINDS) {
      for (const tau of [0, 0.1, 0.25, 0.5, 0.8, 1]) {
        const D = 1000;
        const out = motionAt(onlyOut(motion(kind, D, 0)), sceneMs - D + tau * D, sceneMs);
        const inMirror = motionAt(onlyIn(motion(kind, D, 0)), (1 - tau) * D, sceneMs);
        expect(out.alpha).toBeCloseTo(inMirror.alpha, 9);
        expect(out.dx).toBeCloseTo(inMirror.dx, 9);
        expect(out.dy).toBeCloseTo(inMirror.dy, 9);
        expect(out.scale).toBeCloseTo(inMirror.scale, 9);
      }
    }
  });

  it("slide-up out ends below the resting place, the mirror of its in", () => {
    const anim = onlyOut(motion("slide-up", 1000, 0));
    expect(motionAt(anim, 2000, 3000)).toEqual(REST);
    expect(motionAt(anim, 3000, 3000).dy).toBeCloseTo(0.1, 9);
  });
});

describe("motionAt: combined and degenerate inputs", () => {
  it("multiplies the in and out effects where they overlap", () => {
    // 600 ms scene: out window runs 100 to 600. At 200 ms the in fade is at 0.784 and the out fade at 0.992.
    const anim: LayerAnimation = { in: motion("fade", 500, 0), out: motion("fade", 500, 0) };
    expect(motionAt(anim, 200, 600).alpha).toBeCloseTo(0.784 * 0.992, 9);
  });

  it("switches at once for zero-length motions", () => {
    const fadeIn = onlyIn(motion("fade", 0, 300));
    expect(motionAt(fadeIn, 299, 1000).alpha).toBe(0);
    expect(motionAt(fadeIn, 300, 1000).alpha).toBe(1);
    const fadeOut = onlyOut(motion("fade", 0, 100));
    expect(motionAt(fadeOut, 899, 1000).alpha).toBe(1);
    expect(motionAt(fadeOut, 900, 1000).alpha).toBe(0);
  });

  it("treats negative durations and delays as zero", () => {
    expect(motionAt(onlyIn(motion("fade", -500, -10)), 0, 1000).alpha).toBe(1);
  });

  it("never returns NaN or -0, and keeps every value in range", () => {
    for (const kind of KINDS) {
      for (const dur of [0, 1, 5000]) {
        for (const delay of [0, 2999, 60000]) {
          for (const anim of [onlyIn(motion(kind, dur, delay)), onlyOut(motion(kind, dur, delay))]) {
            for (const sceneMs of [0, 500, 3000]) {
              for (let local = -100; local <= 3500; local += 137) {
                const m = motionAt(anim, local, sceneMs);
                for (const v of [m.alpha, m.dx, m.dy, m.scale]) {
                  expect(Number.isFinite(v)).toBe(true);
                  expect(Object.is(v, -0)).toBe(false);
                }
                expect(m.alpha).toBeGreaterThanOrEqual(0);
                expect(m.alpha).toBeLessThanOrEqual(1);
                expect(m.scale).toBeGreaterThanOrEqual(0);
              }
            }
          }
        }
      }
    }
  });

  it("survives non-finite times", () => {
    const m = motionAt({ in: motion("zoom-in"), out: motion("fade") }, Number.NaN, Number.NaN);
    expect(Object.values(m).every(Number.isFinite)).toBe(true);
  });
});

describe("animateView", () => {
  const base = () => docWith([rect("a", { x: 100, y: 200 }), group("g", { x: 500, y: 500 }, ["c"], 200, 200), rect("b", { x: 300, y: 300 })], [rect("c", { x: 10, y: 10 })]);

  it("returns the same document when nothing is animated at that moment", () => {
    const doc = base();
    expect(animateView(doc, {}, 0, 1000)).toBe(doc);
    const done = { a: { animation: onlyIn(motion("fade", 500, 0)), clip: null } };
    expect(animateView(doc, done, 800, 1000)).toBe(doc);
  });

  it("moves a slide by a fraction of the artboard, in pixels", () => {
    const doc = base();
    const out = animateView(doc, { a: { animation: onlyIn(motion("slide-up")), clip: null } }, 0, 1000);
    expect(out.nodes.a!.transform.y).toBeCloseTo(200 + 0.1 * doc.artboard.height, 9);
    expect(out.nodes.a!.transform.x).toBe(100);
  });

  it("scales about the centre and multiplies the existing opacity", () => {
    const doc = docWith([{ ...rect("a", { x: 100, y: 200, scaleX: 2, scaleY: 1 }), opacity: 0.5 }]);
    const out = animateView(doc, { a: { animation: onlyIn(motion("zoom-in")), clip: null } }, 0, 1000);
    const node = out.nodes.a!;
    expect(node.transform.x).toBe(100);
    expect(node.transform.y).toBe(200);
    expect(node.transform.scaleX).toBeCloseTo(2 * 0.6, 9);
    expect(node.transform.scaleY).toBeCloseTo(0.6, 9);
    expect(node.width).toBe(doc.nodes.a!.width);
    const faded = animateView(doc, { a: { animation: onlyIn(motion("fade", 500, 0)), clip: null } }, 250, 1000);
    expect(faded.nodes.a!.opacity).toBeCloseTo(0.5 * 0.875, 9);
  });

  it("only touches top-level layers and leaves other nodes as they were", () => {
    const doc = base();
    const out = animateView(doc, { g: { animation: onlyIn(motion("fade")), clip: null }, c: { animation: onlyIn(motion("fade")), clip: null } }, 0, 1000);
    expect(out.nodes.g!.opacity).toBe(0);
    expect(out.nodes.c).toBe(doc.nodes.c);
    expect(out.nodes.a).toBe(doc.nodes.a);
    expect(out.nodes.b).toBe(doc.nodes.b);
  });

  it("does not change the input document", () => {
    const doc = base();
    const before = JSON.stringify(doc);
    animateView(doc, { a: { animation: onlyOut(motion("pop")), clip: null } }, 900, 1000);
    expect(JSON.stringify(doc)).toBe(before);
  });
});

describe("setAnimation", () => {
  const design = () => {
    let doc = createEmptyDoc({ id: "v", kind: "design", title: "Reel", format: "video-vertical" });
    doc = applyCommand(doc, { type: "insert", nodes: [rect("r1", { x: 100, y: 100 })], parent: null, index: 0 }).doc;
    return doc;
  };
  const apply = (doc: Doc, cmd: ReturnType<typeof setAnimation>): Doc => {
    expect(cmd).not.toBeNull();
    return applyCommand(doc, cmd!).doc;
  };
  const valid = (doc: Doc) => {
    const r = validateDoc(doc);
    expect(r.ok ? [] : r.issues).toEqual([]);
    return doc;
  };
  const fade = onlyIn(motion("fade", 500, 0));

  it("returns null for a still design", () => {
    const still = createEmptyDoc({ id: "s", kind: "design", title: "Post", format: "ig-post" });
    expect(setAnimation(still, "r1", fade)).toBeNull();
  });

  it("builds a timeline command that stores the animation", () => {
    const doc = design();
    const cmd = setAnimation(doc, "r1", fade);
    expect(cmd?.type).toBe("timeline");
    const next = valid(apply(doc, cmd));
    expect(next.video!.layers.r1).toEqual({ animation: fade, clip: null });
    expect(next.root).toEqual(doc.root);
  });

  it("keeps the layer's clip settings", () => {
    const doc = design();
    const clip = { trimStartMs: 100, trimEndMs: null, speed: 1, loop: true };
    const withClip = { ...doc, video: { ...doc.video!, layers: { r1: { animation: null, clip } } } };
    const next = valid(apply(withClip, setAnimation(withClip, "r1", fade)));
    expect(next.video!.layers.r1).toEqual({ animation: fade, clip });
  });

  it("removes the entry when both settings end up empty, and keeps it when a clip remains", () => {
    const start = design();
    const doc = valid(apply(start, setAnimation(start, "r1", fade)));
    const removed = valid(apply(doc, setAnimation(doc, "r1", null)));
    expect(removed.video!.layers).toEqual({});
    const clip = { trimStartMs: 0, trimEndMs: null, speed: 1, loop: false };
    const withClip = { ...doc, video: { ...doc.video!, layers: { r1: { animation: fade, clip } } } };
    expect(apply(withClip, setAnimation(withClip, "r1", null)).video!.layers.r1).toEqual({ animation: null, clip });
  });

  it("returns null when nothing would change", () => {
    const doc = design();
    expect(setAnimation(doc, "r1", null)).toBeNull();
    const set = apply(doc, setAnimation(doc, "r1", fade));
    expect(setAnimation(set, "r1", fade)).toBeNull();
  });

  it("clamps durations and delays to the limits, in whole milliseconds", () => {
    const doc = design();
    const next = valid(apply(doc, setAnimation(doc, "r1", { in: { kind: "fade", durationMs: 9999, delayMs: 70000 }, out: { kind: "slide-left", durationMs: -5, delayMs: 123.6 } })));
    expect(next.video!.layers.r1!.animation).toEqual({
      in: { kind: "fade", durationMs: 5000, delayMs: 60000 },
      out: { kind: "slide-left", durationMs: 0, delayMs: 124 },
    });
  });

  it("every preset is valid and they have distinct names", () => {
    const doc = design();
    expect(ANIMATION_PRESETS.length).toBeGreaterThanOrEqual(3);
    expect(new Set(ANIMATION_PRESETS.map((p) => p.name)).size).toBe(ANIMATION_PRESETS.length);
    for (const preset of ANIMATION_PRESETS) {
      const next = valid(apply(doc, setAnimation(doc, "r1", preset.animation)));
      expect(next.video!.layers.r1!.animation).toEqual(preset.animation);
    }
  });
});

describe("blur, flip, bounce and wipe", () => {
  it("blur starts soft and transparent and ends sharp", () => {
    const anim = onlyIn(motion("blur"));
    expect(motionAt(anim, 0, 3000)).toMatchObject({ alpha: 0, blur: 1 });
    expect(motionAt(anim, 500, 3000).blur).toBeGreaterThan(0);
    expect(motionAt(anim, 1000, 3000)).toEqual(REST);
  });

  it("flip opens from edge-on to full height", () => {
    const anim = onlyIn(motion("flip"));
    expect(motionAt(anim, 0, 3000).flip).toBe(0);
    expect(motionAt(anim, 500, 3000).flip).toBeGreaterThan(0.5);
    expect(motionAt(anim, 1000, 3000)).toEqual(REST);
  });

  it("bounce drops from above, overshoots back up, then rests", () => {
    const anim = onlyIn(motion("bounce"));
    expect(motionAt(anim, 0, 3000).dy).toBeLessThan(0);
    expect(motionAt(anim, 550, 3000).dy).toBeCloseTo(0, 9);
    expect(motionAt(anim, 680, 3000).dy).toBeLessThan(0);
    expect(motionAt(anim, 1000, 3000)).toEqual(REST);
  });

  it("wipe reveals from the left, and the out wipe hides it again", () => {
    expect(motionAt(onlyIn(motion("wipe")), 0, 3000).wipe).toBe(0);
    expect(motionAt(onlyIn(motion("wipe")), 300, 3000).wipe).toBeGreaterThan(0);
    expect(motionAt(onlyOut(motion("wipe")), 3000, 3000).wipe).toBe(0);
  });

  it("lists only blurred or part-wiped layers for the renderer", () => {
    const doc = docWith([rect("a", { x: 100, y: 200 }), rect("b", { x: 300, y: 300 })]);
    const layers = { a: { animation: onlyIn(motion("wipe")), clip: null }, b: { animation: onlyIn(motion("fade")), clip: null } };
    expect(Object.keys(layerLooks(doc, layers, 300, 3000)!)).toEqual(["a"]);
    expect(layerLooks(doc, layers, 2000, 3000)).toBeNull();
  });

  it("flips and turns the layer through its transform", () => {
    const doc = docWith([rect("a", { x: 100, y: 200 })]);
    const flipped = animateView(doc, { a: { animation: onlyIn(motion("flip")), clip: null } }, 250, 3000);
    expect(flipped.nodes.a!.transform.scaleY).toBeLessThan(1);
    expect(flipped.nodes.a!.transform.scaleX).toBe(1);
    const spun = animateView(doc, { a: { animation: { ...onlyIn(motion("none", 0, 0)), loop: "spin" }, clip: null } }, 1000, 3000);
    expect(spun.nodes.a!.transform.rotation).toBeCloseTo(90, 9);
  });
});

describe("loops", () => {
  it("each loop moves the layer a little and repeats", () => {
    expect(loopAt("pulse", 250).scale).toBeCloseTo(1.05, 9);
    expect(loopAt("pulse", 1250).scale).toBeCloseTo(1.05, 9);
    expect(loopAt("float", 625).dy).toBeLessThan(0);
    expect(loopAt("spin", 2000).rotation).toBeCloseTo(180, 9);
    expect(Math.abs(loopAt("wiggle", 100).rotation)).toBeLessThanOrEqual(4);
    expect(Math.abs(loopAt("swing", 312.5).rotation)).toBeCloseTo(8, 9);
    expect(loopAt("heartbeat", 120).scale).toBeGreaterThan(1.07);
    expect(loopAt("heartbeat", 900).scale).toBe(1);
  });

  it("starts with the in motion's delay", () => {
    const anim: LayerAnimation = { in: motion("none", 0, 1000), out: motion("none", 0, 0), loop: "spin" };
    expect(motionAt(anim, 500, 3000).rotation).toBe(0);
    expect(motionAt(anim, 2000, 3000).rotation).toBeCloseTo(90, 9);
  });

  it("is kept by setAnimation and passes validation", () => {
    let doc = createEmptyDoc({ id: "v", kind: "design", title: "Reel", format: "video-vertical" });
    doc = applyCommand(doc, { type: "insert", nodes: [rect("r1", { x: 100, y: 100 })], parent: null, index: 0 }).doc;
    const next = applyCommand(doc, setAnimation(doc, "r1", { ...onlyIn(motion("bounce", 800, 0)), loop: "float" })!).doc;
    expect(next.video!.layers.r1!.animation!.loop).toBe("float");
    const r = validateDoc(next);
    expect(r.ok ? [] : r.issues).toEqual([]);
    const bad = { ...next, video: { ...next.video!, layers: { r1: { animation: { ...next.video!.layers.r1!.animation!, loop: "tornado" }, clip: null } } } };
    expect(validateDoc(bad).ok).toBe(false);
  });
});
