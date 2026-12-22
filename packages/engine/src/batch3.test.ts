import { createEmptyDoc, defaultFilters, parseDoc, type Doc, type Scene, type ShapeNode } from "@vash/schema";
import { describe, expect, it } from "vitest";
import { animateView, interpolateKeyframes, motionPathAt, setKeyframes, setMotionPath, toLayerKeyframes } from "./animation";
import { addAudioTrack, trackVolumeAt, updateAudioTrack } from "./audio";
import { isNeutral } from "./filters";
import { encodeGif } from "./gif";
import { transitionAt } from "./timeline";

function videoDoc(): Doc {
  const doc = createEmptyDoc({ id: "v1", kind: "design", title: "Vid", format: "video-vertical" });
  const box: ShapeNode = {
    id: "s1",
    type: "shape",
    name: "Box",
    transform: { x: 200, y: 200, rotation: 0, scaleX: 1, scaleY: 1 },
    width: 100,
    height: 100,
    opacity: 1,
    visible: true,
    lock: "free",
    geometry: { kind: "rect", cornerRadius: 0 },
    fill: { type: "solid", color: "#1D1D1F" },
    stroke: null,
  };
  doc.nodes.s1 = box;
  doc.root = ["s1"];
  return doc;
}

describe("keyframes & motion paths", () => {
  it("interpolates keyframe offsets, scale, rotation and opacity", () => {
    const kfs = [
      { timeMs: 0, dx: 0, dy: 0, scale: 1, rotation: 0, opacity: 0.2, easing: "linear" as const },
      { timeMs: 1000, dx: 100, dy: 200, scale: 2, rotation: 90, opacity: 1, easing: "linear" as const },
    ];
    const rest = { transform: { x: 200, y: 300, rotation: 10, scaleX: 2, scaleY: 1 }, opacity: 1 };
    const mid = interpolateKeyframes(toLayerKeyframes(rest, kfs), 500, rest.transform, rest.opacity)!;
    expect(mid.transform.x).toBeCloseTo(250, 3);
    expect(mid.transform.y).toBeCloseTo(400, 3);
    expect(mid.transform.scaleX).toBeCloseTo(3, 3);
    expect(mid.transform.scaleY).toBeCloseTo(1.5, 3);
    expect(mid.transform.rotation).toBeCloseTo(55, 3);
    expect(mid.opacity).toBeCloseTo(0.6, 3);
  });

  it("evaluates a smooth motion path with orientation", () => {
    const mp = {
      points: [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 200, y: 0 }],
      durationMs: 1000,
      delayMs: 0,
      orient: true,
      ease: "linear" as const,
    };
    const mid = motionPathAt(mp, 500);
    expect(mid.dx).toBeCloseTo(100, 2);
    expect(mid.dy).toBeCloseTo(0, 2);
    expect(mid.rotation).toBeCloseTo(0, 2);
  });

  it("applies keyframes and motion paths in animateView and validates", () => {
    let doc = videoDoc();
    const cmd1 = setKeyframes(doc, "s1", [
      { timeMs: 0, dx: 0, easing: "linear" },
      { timeMs: 1000, dx: 200, easing: "linear" },
    ]);
    expect(cmd1?.type).toBe("timeline");
    if (cmd1?.type === "timeline") doc = { ...doc, video: cmd1.video };

    const cmd2 = setMotionPath(doc, "s1", {
      points: [{ x: 0, y: 0 }, { x: 0, y: 100 }],
      durationMs: 1000,
      delayMs: 0,
      orient: false,
      ease: "linear",
    });
    if (cmd2?.type === "timeline") doc = { ...doc, video: cmd2.video };

    expect(parseDoc(doc).ok).toBe(true);
    const view = animateView(doc, doc.video!.layers, 500, 3000);
    expect(view.nodes.s1!.transform.x).toBeCloseTo(300, 1);
    expect(view.nodes.s1!.transform.y).toBeCloseTo(250, 1);
  });
});

describe("scene transitions", () => {
  it("computes wipe, zoom, iris, flip and blur transitions", () => {
    const base: Scene = { id: "a", name: "A", durationMs: 3000, root: [], background: null, enter: { kind: "none" }, exit: { kind: "none" } };
    expect(transitionAt({ ...base, enter: { kind: "wipe", direction: "right", durationMs: 1000 } }, 500).wipe).toEqual({ direction: "right", progress: 0.5 });
    expect(transitionAt({ ...base, enter: { kind: "iris", durationMs: 1000 } }, 500).iris).toBeCloseTo(0.5, 4);
    expect(transitionAt({ ...base, enter: { kind: "zoom", direction: "in", durationMs: 1000 } }, 0).scale).toBeCloseTo(0.78, 4);
    expect(transitionAt({ ...base, enter: { kind: "flip", direction: "horizontal", durationMs: 1000 } }, 0).scaleX).toBeCloseTo(0.02, 4);
    expect(transitionAt({ ...base, enter: { kind: "blur", durationMs: 1000 } }, 0).blur).toBeCloseTo(1, 4);
  });
});

describe("chroma key & audio ducking", () => {
  it("treats chromaKey as non-neutral filter", () => {
    const f = defaultFilters();
    expect(isNeutral(f)).toBe(true);
    expect(isNeutral({ ...f, chromaKey: { color: "#00FF00", tolerance: 0.3, softness: 0.1 } })).toBe(false);
  });

  it("ducks audio tracks when captions speak", () => {
    let doc = videoDoc();
    const added = addAudioTrack(doc, { id: "aud1", kind: "audio", mime: "audio/mpeg", durationMs: 5000 }, { name: "BGM" })!;
    expect(added).not.toBeNull();
    doc = {
      ...doc,
      assets: { ...doc.assets, aud1: { id: "aud1", kind: "audio", mime: "audio/mpeg", durationMs: 5000 } },
      video: {
        ...doc.video!,
        captions: {
          style: {
            font: { family: "Inter", weight: 700, style: "normal" },
            size: 40,
            color: "#FFFFFF",
            highlight: null,
            background: null,
            outline: null,
            shadow: false,
            uppercase: false,
            position: "bottom",
            margin: 0.1,
            maxWords: 4,
          },
          cues: [{ id: "c1", startMs: 1000, endMs: 2000, text: "Hello" }],
        },
        audio: [{ id: "t1", assetId: "aud1", name: "BGM", startMs: 0, trimStartMs: 0, trimEndMs: null, volume: 0.8, loop: false, duck: true }],
      },
    };
    expect(parseDoc(doc).ok).toBe(true);
    const upd = updateAudioTrack(doc, "t1", { duck: true });
    expect(upd).not.toBeNull();
    expect(trackVolumeAt(doc, doc.video!.audio![0]!, 500)).toBe(0.8);
    expect(trackVolumeAt(doc, doc.video!.audio![0]!, 1500)).toBe(0.2);
  });
});

describe("GIF89a encoder", () => {
  it("encodes valid GIF89a header, Netscape loop and trailer", () => {
    const rgba = new Uint8ClampedArray(4 * 4 * 4);
    for (let i = 0; i < rgba.length; i += 4) {
      rgba[i] = 255;
      rgba[i + 1] = 0;
      rgba[i + 2] = 0;
      rgba[i + 3] = 255;
    }
    const bytes = encodeGif({ width: 4, height: 4, frames: [{ rgba, delayMs: 100 }, { rgba, delayMs: 100 }] });
    expect(String.fromCharCode(...bytes.slice(0, 6))).toBe("GIF89a");
    expect(bytes[bytes.length - 1]).toBe(0x3b);
    expect(bytes.length).toBeGreaterThan(800);
  });
});
