import {
  AUTO_LAYOUT_ALIGNS,
  AUTO_LAYOUT_DIRECTIONS,
  BLEND_MODES,
  CATEGORIES,
  CHART_KINDS,
  CURRENT_SCHEMA_VERSION,
  FONT_FAMILIES,
  FORMAT_KEYS,
  LIMITS,
  PATTERN_KINDS,
  RESERVED_KEYS,
  SELECTIVE_RANGES,
  TEXT_CASES,
  TEXT_DECORATIONS,
  TEXTURE_KINDS,
} from "./constants";
import { validatePathData } from "./path";
import type { Doc, ValidationIssue, ValidationResult } from "./types";

/**
 * Hand-written, strict validator for the document format.
 * - Unknown keys are rejected everywhere (nothing can be smuggled through the format).
 * - Every issue carries a dotted path so the UI and API can point at the exact value.
 * - Structural rules (every node reachable exactly once, no cycles, all references resolve)
 *   are checked after the shape checks pass.
 */

const ID = /^[A-Za-z0-9_-]{1,64}$/;
const COLOR = /^#(?:[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/;
const PRESET = /^[a-z0-9-]{1,32}$/;

type Obj = Record<string, unknown>;

class Checker {
  readonly issues: ValidationIssue[] = [];

  fail(path: string, message: string): false {
    this.issues.push({ path, message });
    return false;
  }

  /** `keys` are required; `optional` keys may also appear. Anything else is rejected. */
  object(value: unknown, path: string, keys: readonly string[], optional: readonly string[] = []): value is Obj {
    if (typeof value !== "object" || value === null || Array.isArray(value)) {
      return this.fail(path, "expected object");
    }
    let ok = true;
    for (const key of keys) {
      if (!Object.hasOwn(value, key)) ok = this.fail(join(path, key), "is required");
    }
    for (const key of Object.keys(value)) {
      if (!keys.includes(key) && !optional.includes(key)) ok = this.fail(join(path, key), "is not allowed");
    }
    return ok;
  }

  number(value: unknown, path: string, min: number, max: number): boolean {
    if (typeof value !== "number" || !Number.isFinite(value)) return this.fail(path, "expected finite number");
    if (value < min || value > max) return this.fail(path, `must be between ${min} and ${max}`);
    return true;
  }

  integer(value: unknown, path: string, min: number, max: number): boolean {
    if (!this.number(value, path, min, max)) return false;
    return Number.isInteger(value) || this.fail(path, "expected integer");
  }

  string(value: unknown, path: string, min: number, max: number): value is string {
    if (typeof value !== "string") return this.fail(path, "expected string");
    if (value.length < min || value.length > max) return this.fail(path, `length must be between ${min} and ${max}`);
    return true;
  }

  boolean(value: unknown, path: string): boolean {
    return typeof value === "boolean" || this.fail(path, "expected boolean");
  }

  oneOf<T extends string>(value: unknown, path: string, options: readonly T[]): value is T {
    return (typeof value === "string" && (options as readonly string[]).includes(value)) ||
      this.fail(path, `must be one of: ${options.join(", ")}`);
  }

  color(value: unknown, path: string): boolean {
    return (typeof value === "string" && COLOR.test(value)) || this.fail(path, "expected #RRGGBB or #RRGGBBAA");
  }

  id(value: unknown, path: string): value is string {
    if (typeof value !== "string" || !ID.test(value)) return this.fail(path, "expected id [A-Za-z0-9_-]{1,64}");
    if (RESERVED_KEYS.has(value)) return this.fail(path, "reserved id");
    return true;
  }

  array(value: unknown, path: string, min: number, max: number): value is unknown[] {
    if (!Array.isArray(value)) return this.fail(path, "expected array");
    if (value.length < min || value.length > max) return this.fail(path, `must have between ${min} and ${max} items`);
    return true;
  }

  nullable<T>(value: unknown, path: string, check: (v: unknown, p: string) => T): boolean {
    return value === null || Boolean(check(value, path));
  }
}

function join(path: string, key: string | number): string {
  return path === "" ? String(key) : `${path}.${key}`;
}

const BASE_NODE_KEYS = ["id", "type", "name", "transform", "width", "height", "opacity", "visible", "lock"] as const;
const NODE_KEYS: Record<string, readonly string[]> = {
  frame: [...BASE_NODE_KEYS, "shape", "content", "filters", "placeholder"],
  text: [...BASE_NODE_KEYS, "content", "font", "size", "color", "align", "lineHeight", "letterSpacing", "fit", "maxChars"],
  shape: [...BASE_NODE_KEYS, "geometry", "fill", "stroke"],
  sticker: [...BASE_NODE_KEYS, "assetId"],
  group: [...BASE_NODE_KEYS, "children"],
  chart: [...BASE_NODE_KEYS, "chart", "data", "colors", "textColor", "font", "labels", "values"],
  table: [...BASE_NODE_KEYS, "rows", "headerRow", "headerFill", "headerTextColor", "cellFill", "altRowFill", "textColor", "borderColor", "borderWidth", "font", "fontSize", "align"],
};
/** Optional on every node type. Omitted means absent, like `null`. */
const OPTIONAL_NODE_KEYS = ["shadow", "alt", "blend", "glow", "innerShadow"] as const;
/** Optional keys of one node type only. */
const TYPE_OPTIONAL_KEYS: Record<string, readonly string[]> = {
  text: ["outline", "highlight", "list", "transformCase", "decoration", "curve", "fill", "extrude", "paraGap", "smallCaps"],
  shape: ["texture", "extrude"],
  frame: ["border", "dieCut", "erase", "retouch"],
  sticker: ["dieCut"],
  group: ["mask", "layout"],
};
/** Optional on frame filters. Omitted means absent, like `null`. */
const FILTER_OPTIONAL_KEYS = ["duotone", "pixelate", "selective", "chromaKey", "splitTone", "chromatic", "posterize", "threshold", "invert", "sepia", "levels", "tiltShift", "halftone", "glitch", "hueRotate", "edgeFade", "vignetteColor", "matteLift", "vibrance", "tintWash", "radialFocus"] as const;
const TEXT_LISTS = ["none", "bullet", "number", "check"] as const;
const FILTER_SIGNED = ["brightness", "contrast", "saturation", "warmth", "tint", "highlights", "shadows"] as const;
const FILTER_UNSIGNED = ["vignette", "grain", "blur", "sharpen"] as const;
const STROKE_CAPS = ["butt", "round"] as const;
const STROKE_JOINS = ["miter", "round", "bevel"] as const;
const STROKE_DASHES = ["solid", "dashed", "dotted", "long-dash", "dash-dot", "morse"] as const;
const STROKE_ARROWS = ["none", "arrow", "triangle", "dot", "diamond"] as const;
const AUDIO_EQ_PRESETS = ["flat", "voice-clarity", "warm-podcast", "radio-cut", "bass-boost"] as const;

/** C0 and C1 control characters (tab and newline included). Written as a loop: a regex would trip no-control-regex. */
function hasControlChar(s: string): boolean {
  for (let i = 0; i < s.length; i++) {
    const code = s.charCodeAt(i);
    if (code < 0x20 || (code >= 0x7f && code <= 0x9f)) return true;
  }
  return false;
}

function checkShadow(c: Checker, v: unknown, path: string): void {
  if (v === null) return;
  if (!c.object(v, path, ["color", "blur", "offsetX", "offsetY"])) return;
  c.color(v.color, join(path, "color"));
  c.number(v.blur, join(path, "blur"), 0, LIMITS.shadowBlurMax);
  c.number(v.offsetX, join(path, "offsetX"), -LIMITS.shadowOffsetMax, LIMITS.shadowOffsetMax);
  c.number(v.offsetY, join(path, "offsetY"), -LIMITS.shadowOffsetMax, LIMITS.shadowOffsetMax);
}

function checkOutline(c: Checker, v: unknown, path: string): void {
  if (v === null) return;
  if (!c.object(v, path, ["color", "width"])) return;
  c.color(v.color, join(path, "color"));
  c.number(v.width, join(path, "width"), 0, LIMITS.textOutlineMax);
}

function checkFrameBorder(c: Checker, v: unknown, path: string): void {
  if (v === null) return;
  if (!c.object(v, path, ["color", "width"])) return;
  c.color(v.color, join(path, "color"));
  c.number(v.width, join(path, "width"), 0, LIMITS.strokeWidthMax);
}

function checkGlow(c: Checker, v: unknown, path: string): void {
  if (v === null) return;
  if (!c.object(v, path, ["color", "blur"])) return;
  c.color(v.color, join(path, "color"));
  c.number(v.blur, join(path, "blur"), 0, LIMITS.glowBlurMax);
}

function checkExtrude(c: Checker, v: unknown, path: string): void {
  if (v === null) return;
  if (!c.object(v, path, ["depth", "angle", "color"])) return;
  c.number(v.depth, join(path, "depth"), 0, LIMITS.extrudeDepthMax);
  c.number(v.angle, join(path, "angle"), -360, 360);
  c.color(v.color, join(path, "color"));
}

function checkRectCorners(c: Checker, v: unknown, path: string): void {
  if (!c.array(v, path, 4, 4)) return;
  v.forEach((r, i) => c.number(r, join(path, i), 0, LIMITS.coordinate));
}

function checkDieCut(c: Checker, v: unknown, path: string): void {
  if (v === null) return;
  if (!c.object(v, path, ["color", "width"])) return;
  c.color(v.color, join(path, "color"));
  c.number(v.width, join(path, "width"), 0, LIMITS.dieCutMax);
}

function checkErase(c: Checker, v: unknown, path: string): void {
  if (!c.array(v, path, 0, LIMITS.eraseStrokes)) return;
  v.forEach((stroke, i) => {
    const sp = join(path, i);
    if (!c.object(stroke, sp, ["restore", "size", "points"])) return;
    c.boolean(stroke.restore, join(sp, "restore"));
    c.number(stroke.size, join(sp, "size"), 0.0001, 1);
    const pp = join(sp, "points");
    if (!c.array(stroke.points, pp, 2, LIMITS.erasePoints)) return;
    if (stroke.points.length % 2 !== 0) c.fail(pp, "must hold x, y pairs");
    // Points may sit a little outside the photo, where a brush edge still reaches in.
    stroke.points.forEach((n, j) => c.number(n, join(pp, j), -1, 2));
  });
}

function checkRetouch(c: Checker, v: unknown, path: string): void {
  if (!c.array(v, path, 0, LIMITS.eraseStrokes)) return;
  v.forEach((stroke, i) => {
    const sp = join(path, i);
    if (!c.object(stroke, sp, ["kind", "size", "points"])) return;
    c.oneOf(stroke.kind, join(sp, "kind"), ["blur", "pixelate", "restore"] as const);
    c.number(stroke.size, join(sp, "size"), 0.0001, 1);
    const pp = join(sp, "points");
    if (!c.array(stroke.points, pp, 2, LIMITS.erasePoints)) return;
    if (stroke.points.length % 2 !== 0) c.fail(pp, "must hold x, y pairs");
    stroke.points.forEach((n, j) => c.number(n, join(pp, j), -1, 2));
  });
}

/** `allowUpload` lets the font name an uploaded font file (text layers); charts use the built-in families only. */
function checkFont(c: Checker, v: unknown, fp: string, allowUpload = true): void {
  if (!c.object(v, fp, ["family", "weight", "style"], allowUpload ? ["assetId"] : [])) return;
  if (v.assetId !== undefined) {
    // An uploaded font: the family is only its display name.
    c.id(v.assetId, join(fp, "assetId"));
    c.string(v.family, join(fp, "family"), 1, LIMITS.nameChars);
  } else {
    c.oneOf(v.family, join(fp, "family"), FONT_FAMILIES);
  }
  if (c.integer(v.weight, join(fp, "weight"), 100, 900) && (v.weight as number) % 100 !== 0) {
    c.fail(join(fp, "weight"), "must be a multiple of 100");
  }
  c.oneOf(v.style, join(fp, "style"), ["normal", "italic"] as const);
}

function checkHighlight(c: Checker, v: unknown, path: string): void {
  if (v === null) return;
  if (!c.object(v, path, ["color"], ["padding", "radius"])) return;
  c.color(v.color, join(path, "color"));
  if (v.padding !== undefined) c.number(v.padding, join(path, "padding"), 0, LIMITS.highlightPaddingMax);
  if (v.radius !== undefined) c.number(v.radius, join(path, "radius"), 0, LIMITS.highlightRadiusMax);
}

function checkAutoLayout(c: Checker, v: unknown, path: string): void {
  if (v === null) return;
  if (!c.object(v, path, ["direction", "gap", "padding", "align"])) return;
  c.oneOf(v.direction, join(path, "direction"), AUTO_LAYOUT_DIRECTIONS);
  c.number(v.gap, join(path, "gap"), 0, LIMITS.autoLayoutGapMax);
  c.number(v.padding, join(path, "padding"), 0, LIMITS.autoLayoutPaddingMax);
  c.oneOf(v.align, join(path, "align"), AUTO_LAYOUT_ALIGNS);
}

function checkTexture(c: Checker, v: unknown, path: string): void {
  if (v === null) return;
  if (!c.object(v, path, ["kind", "color", "scale"])) return;
  c.oneOf(v.kind, join(path, "kind"), TEXTURE_KINDS);
  c.color(v.color, join(path, "color"));
  c.number(v.scale, join(path, "scale"), LIMITS.textureScaleMin, LIMITS.textureScaleMax);
}

function checkAlt(c: Checker, v: unknown, path: string): void {
  if (!c.string(v, path, 0, LIMITS.altChars)) return;
  if (hasControlChar(v)) c.fail(path, "must not contain control characters");
}

function checkStops(c: Checker, v: unknown, path: string): void {
  if (!c.array(v, path, 2, LIMITS.gradientStops)) return;
  v.forEach((stop, i) => {
    const sp = join(path, i);
    if (c.object(stop, sp, ["offset", "color"])) {
      c.number(stop.offset, join(sp, "offset"), 0, 1);
      c.color(stop.color, join(sp, "color"));
    }
  });
}

const FILL_TYPES = "solid, linear, radial, conic, pattern";

/** `allowImage` is set only for the artboard background: shape fills are colours, gradients and patterns. */
function checkFill(c: Checker, v: unknown, path: string, allowImage = false): boolean {
  if (typeof v !== "object" || v === null) return c.fail(path, "expected fill object");
  const type = (v as Obj).type;
  if (type === "solid") {
    if (!c.object(v, path, ["type", "color"])) return false;
    return c.color(v.color, join(path, "color"));
  }
  if (type === "image" && allowImage) {
    if (!c.object(v, path, ["type", "assetId", "fit"])) return false;
    c.id(v.assetId, join(path, "assetId"));
    return c.oneOf(v.fit, join(path, "fit"), ["cover"] as const);
  }
  if (type === "linear" || type === "conic") {
    if (!c.object(v, path, ["type", "angle", "stops"])) return false;
    c.number(v.angle, join(path, "angle"), -360, 360);
    checkStops(c, v.stops, join(path, "stops"));
    return true;
  }
  if (type === "radial") {
    if (!c.object(v, path, ["type", "stops"])) return false;
    checkStops(c, v.stops, join(path, "stops"));
    return true;
  }
  if (type === "pattern") {
    if (!c.object(v, path, ["type", "pattern", "color", "background", "scale", "angle"])) return false;
    c.oneOf(v.pattern, join(path, "pattern"), PATTERN_KINDS);
    c.color(v.color, join(path, "color"));
    c.color(v.background, join(path, "background"));
    c.number(v.scale, join(path, "scale"), LIMITS.patternScaleMin, LIMITS.patternScaleMax);
    c.number(v.angle, join(path, "angle"), -360, 360);
    return true;
  }
  return c.fail(join(path, "type"), allowImage ? `must be one of: ${FILL_TYPES}, image` : `must be one of: ${FILL_TYPES}`);
}

function checkPath(c: Checker, d: unknown, path: string): void {
  if (!c.string(d, path, 1, LIMITS.pathChars)) return;
  const result = validatePathData(d, LIMITS.pathChars);
  if (!result.ok) c.fail(path, result.error);
}

function checkTransform(c: Checker, v: unknown, path: string): void {
  if (!c.object(v, path, ["x", "y", "rotation", "scaleX", "scaleY"], ["skewX", "skewY"])) return;
  c.number(v.x, join(path, "x"), -LIMITS.coordinate, LIMITS.coordinate);
  c.number(v.y, join(path, "y"), -LIMITS.coordinate, LIMITS.coordinate);
  c.number(v.rotation, join(path, "rotation"), -LIMITS.rotation, LIMITS.rotation);
  for (const axis of ["scaleX", "scaleY"] as const) {
    const s = v[axis];
    if (c.number(s, join(path, axis), -LIMITS.scaleMax, LIMITS.scaleMax) && Math.abs(s as number) < LIMITS.scaleMin) {
      c.fail(join(path, axis), `magnitude must be at least ${LIMITS.scaleMin}`);
    }
  }
  if (v.skewX !== undefined) c.number(v.skewX, join(path, "skewX"), -LIMITS.skewMax, LIMITS.skewMax);
  if (v.skewY !== undefined) c.number(v.skewY, join(path, "skewY"), -LIMITS.skewMax, LIMITS.skewMax);
}

function checkDuotone(c: Checker, v: unknown, path: string): void {
  if (v === null) return;
  if (!c.object(v, path, ["light", "dark"])) return;
  c.color(v.light, join(path, "light"));
  c.color(v.dark, join(path, "dark"));
}

function checkSelective(c: Checker, v: unknown, path: string): void {
  if (v === null) return;
  if (typeof v !== "object" || Array.isArray(v)) {
    c.fail(path, "expected object");
    return;
  }
  const obj = v as Obj;
  for (const key of Object.keys(obj)) {
    if (!(SELECTIVE_RANGES as readonly string[]).includes(key)) {
      c.fail(join(path, key), "is not allowed");
      continue;
    }
    const entry = obj[key];
    const ep = join(path, key);
    if (entry === undefined) continue;
    if (!c.object(entry, ep, ["hue", "saturation", "lightness"])) continue;
    c.number(entry.hue, join(ep, "hue"), -1, 1);
    c.number(entry.saturation, join(ep, "saturation"), -1, 1);
    c.number(entry.lightness, join(ep, "lightness"), -1, 1);
  }
}

function checkChromaKey(c: Checker, v: unknown, path: string): void {
  if (v === null) return;
  if (!c.object(v, path, ["color", "tolerance", "softness"])) return;
  c.color(v.color, join(path, "color"));
  c.number(v.tolerance, join(path, "tolerance"), 0, 1);
  c.number(v.softness, join(path, "softness"), 0, 1);
}

function checkSplitTone(c: Checker, v: unknown, path: string): void {
  if (v === null) return;
  if (!c.object(v, path, ["highlights", "shadows", "balance"])) return;
  c.color(v.highlights, join(path, "highlights"));
  c.color(v.shadows, join(path, "shadows"));
  c.number(v.balance, join(path, "balance"), -1, 1);
}

function checkFilters(c: Checker, v: unknown, path: string): void {
  if (!c.object(v, path, ["preset", ...FILTER_SIGNED, ...FILTER_UNSIGNED], FILTER_OPTIONAL_KEYS)) return;
  if (v.preset !== null && (typeof v.preset !== "string" || !PRESET.test(v.preset))) {
    c.fail(join(path, "preset"), "expected null or preset key [a-z0-9-]{1,32}");
  }
  for (const k of FILTER_SIGNED) c.number(v[k], join(path, k), -1, 1);
  for (const k of FILTER_UNSIGNED) c.number(v[k], join(path, k), 0, 1);
  if (v.duotone !== undefined) checkDuotone(c, v.duotone, join(path, "duotone"));
  if (v.pixelate !== undefined) c.number(v.pixelate, join(path, "pixelate"), 0, LIMITS.pixelateMax);
  if (v.selective !== undefined) checkSelective(c, v.selective, join(path, "selective"));
  if (v.chromaKey !== undefined) checkChromaKey(c, v.chromaKey, join(path, "chromaKey"));
  if (v.splitTone !== undefined) checkSplitTone(c, v.splitTone, join(path, "splitTone"));
  if (v.chromatic !== undefined) c.number(v.chromatic, join(path, "chromatic"), 0, 1);
  if (v.posterize !== undefined && c.integer(v.posterize, join(path, "posterize"), 0, 16) && v.posterize === 1) {
    c.fail(join(path, "posterize"), "must be 0 (off) or between 2 and 16");
  }
  if (v.threshold !== undefined) c.nullable(v.threshold, join(path, "threshold"), (n, p) => c.number(n, p, 0, 1));
  if (v.invert !== undefined) c.boolean(v.invert, join(path, "invert"));
  if (v.sepia !== undefined) c.number(v.sepia, join(path, "sepia"), 0, 1);
  if (v.levels !== undefined && v.levels !== null) {
    const lp = join(path, "levels");
    if (c.object(v.levels, lp, ["black", "gamma", "white"])) {
      c.number(v.levels.black, join(lp, "black"), 0, 0.9);
      c.number(v.levels.gamma, join(lp, "gamma"), 0.2, 3);
      c.number(v.levels.white, join(lp, "white"), 0.1, 1);
    }
  }
  if (v.tiltShift !== undefined && v.tiltShift !== null) {
    const tp = join(path, "tiltShift");
    if (c.object(v.tiltShift, tp, ["y", "band", "blur"])) {
      c.number(v.tiltShift.y, join(tp, "y"), 0, 1);
      c.number(v.tiltShift.band, join(tp, "band"), 0.05, 0.8);
      c.number(v.tiltShift.blur, join(tp, "blur"), 0, 1);
    }
  }
  if (v.halftone !== undefined) c.number(v.halftone, join(path, "halftone"), 0, 64);
  if (v.glitch !== undefined) c.number(v.glitch, join(path, "glitch"), 0, 1);
  if (v.hueRotate !== undefined) c.number(v.hueRotate, join(path, "hueRotate"), -180, 180);
  if (v.edgeFade !== undefined) c.number(v.edgeFade, join(path, "edgeFade"), 0, 1);
  if (v.vignetteColor !== undefined) c.nullable(v.vignetteColor, join(path, "vignetteColor"), (col, p) => c.color(col, p));
  if (v.matteLift !== undefined) c.number(v.matteLift, join(path, "matteLift"), 0, 1);
  if (v.vibrance !== undefined) c.number(v.vibrance, join(path, "vibrance"), -1, 1);
  if (v.tintWash !== undefined) c.nullable(v.tintWash, join(path, "tintWash"), (col, p) => c.color(col, p));
  if (v.radialFocus !== undefined) c.number(v.radialFocus, join(path, "radialFocus"), 0, 1);
}

function checkNode(c: Checker, key: string, v: unknown, path: string): void {
  if (typeof v !== "object" || v === null || Array.isArray(v)) {
    c.fail(path, "expected node object");
    return;
  }
  const type = (v as Obj).type;
  const keys = typeof type === "string" ? NODE_KEYS[type] : undefined;
  if (!keys) {
    c.fail(join(path, "type"), "must be one of: frame, text, shape, sticker, group, chart, table");
    return;
  }
  const optional = [...OPTIONAL_NODE_KEYS, ...(TYPE_OPTIONAL_KEYS[type as string] ?? [])];
  if (!c.object(v, path, keys, optional)) return;
  if (c.id(v.id, join(path, "id")) && v.id !== key) c.fail(join(path, "id"), "must match its key in nodes");
  c.string(v.name, join(path, "name"), 0, LIMITS.nameChars);
  checkTransform(c, v.transform, join(path, "transform"));
  c.number(v.width, join(path, "width"), 0.001, LIMITS.coordinate);
  c.number(v.height, join(path, "height"), 0.001, LIMITS.coordinate);
  c.number(v.opacity, join(path, "opacity"), 0, 1);
  c.boolean(v.visible, join(path, "visible"));
  c.oneOf(v.lock, join(path, "lock"), ["free", "content-only", "locked"] as const);
  if (v.shadow !== undefined) checkShadow(c, v.shadow, join(path, "shadow"));
  if (v.alt !== undefined) checkAlt(c, v.alt, join(path, "alt"));
  if (v.blend !== undefined) c.oneOf(v.blend, join(path, "blend"), BLEND_MODES);
  if (v.glow !== undefined) checkGlow(c, v.glow, join(path, "glow"));
  if (v.innerShadow !== undefined) checkShadow(c, v.innerShadow, join(path, "innerShadow"));

  switch (type) {
    case "frame": {
      const sp = join(path, "shape");
      const shape = v.shape as Obj | null;
      const kind = shape && typeof shape === "object" ? shape.kind : undefined;
      if (kind === "rect") {
        if (c.object(shape, sp, ["kind", "cornerRadius"], ["corners"])) {
          c.number(shape.cornerRadius, join(sp, "cornerRadius"), 0, LIMITS.coordinate);
          if (shape.corners !== undefined) checkRectCorners(c, shape.corners, join(sp, "corners"));
        }
      } else if (kind === "ellipse") {
        c.object(shape, sp, ["kind"]);
      } else if (kind === "path") {
        if (c.object(shape, sp, ["kind", "d"])) checkPath(c, shape.d, join(sp, "d"));
      } else {
        c.fail(join(sp, "kind"), "must be one of: rect, ellipse, path");
      }
      if (v.content !== null) {
        const cp = join(path, "content");
        if (c.object(v.content, cp, ["assetId", "offsetX", "offsetY", "scale"])) {
          c.id(v.content.assetId, join(cp, "assetId"));
          c.number(v.content.offsetX, join(cp, "offsetX"), -LIMITS.coordinate, LIMITS.coordinate);
          c.number(v.content.offsetY, join(cp, "offsetY"), -LIMITS.coordinate, LIMITS.coordinate);
          c.number(v.content.scale, join(cp, "scale"), 1, LIMITS.scaleMax);
        }
      }
      checkFilters(c, v.filters, join(path, "filters"));
      c.boolean(v.placeholder, join(path, "placeholder"));
      if (v.border !== undefined) checkFrameBorder(c, v.border, join(path, "border"));
      if (v.dieCut !== undefined) checkDieCut(c, v.dieCut, join(path, "dieCut"));
      if (v.erase !== undefined) checkErase(c, v.erase, join(path, "erase"));
      if (v.retouch !== undefined) checkRetouch(c, v.retouch, join(path, "retouch"));
      break;
    }
    case "text": {
      c.string(v.content, join(path, "content"), 0, LIMITS.textChars);
      checkFont(c, v.font, join(path, "font"));
      c.number(v.size, join(path, "size"), LIMITS.fontSizeMin, LIMITS.fontSizeMax);
      c.color(v.color, join(path, "color"));
      c.oneOf(v.align, join(path, "align"), ["left", "center", "right", "justify"] as const);
      c.number(v.lineHeight, join(path, "lineHeight"), 0.5, 5);
      c.number(v.letterSpacing, join(path, "letterSpacing"), -100, 500);
      c.oneOf(v.fit, join(path, "fit"), ["none", "shrink"] as const);
      c.nullable(v.maxChars, join(path, "maxChars"), (m, p) => c.integer(m, p, 1, LIMITS.textChars));
      if (v.outline !== undefined) checkOutline(c, v.outline, join(path, "outline"));
      if (v.highlight !== undefined) checkHighlight(c, v.highlight, join(path, "highlight"));
      if (v.list !== undefined) c.oneOf(v.list, join(path, "list"), TEXT_LISTS);
      if (v.transformCase !== undefined) c.oneOf(v.transformCase, join(path, "transformCase"), TEXT_CASES);
      if (v.decoration !== undefined) c.oneOf(v.decoration, join(path, "decoration"), TEXT_DECORATIONS);
      if (v.curve !== undefined) c.number(v.curve, join(path, "curve"), -LIMITS.curveMax, LIMITS.curveMax);
      // Letters take gradients and patterns; a photo fill is only for the artboard.
      if (v.fill !== undefined) c.nullable(v.fill, join(path, "fill"), (f, p) => checkFill(c, f, p));
      if (v.extrude !== undefined) checkExtrude(c, v.extrude, join(path, "extrude"));
      if (v.paraGap !== undefined) c.number(v.paraGap, join(path, "paraGap"), 0, LIMITS.paraGapMax);
      if (v.smallCaps !== undefined) c.boolean(v.smallCaps, join(path, "smallCaps"));
      break;
    }
    case "shape": {
      const gp = join(path, "geometry");
      const geometry = v.geometry as Obj | null;
      const kind = geometry && typeof geometry === "object" ? geometry.kind : undefined;
      if (kind === "rect") {
        if (c.object(geometry, gp, ["kind", "cornerRadius"], ["corners"])) {
          c.number(geometry.cornerRadius, join(gp, "cornerRadius"), 0, LIMITS.coordinate);
          if (geometry.corners !== undefined) checkRectCorners(c, geometry.corners, join(gp, "corners"));
        }
      } else if (kind === "ellipse") {
        c.object(geometry, gp, ["kind"]);
      } else if (kind === "polygon") {
        if (c.object(geometry, gp, ["kind", "sides"])) c.integer(geometry.sides, join(gp, "sides"), LIMITS.polygonSidesMin, LIMITS.polygonSidesMax);
      } else if (kind === "path") {
        if (c.object(geometry, gp, ["kind", "d"])) checkPath(c, geometry.d, join(gp, "d"));
      } else {
        c.fail(join(gp, "kind"), "must be one of: rect, ellipse, polygon, path");
      }
      c.nullable(v.fill, join(path, "fill"), (f, p) => checkFill(c, f, p));
      if (v.stroke !== null) {
        const sp = join(path, "stroke");
        if (c.object(v.stroke, sp, ["color", "width"], ["dash", "cap", "join", "dashOffset", "startArrow", "endArrow"])) {
          c.color(v.stroke.color, join(sp, "color"));
          c.number(v.stroke.width, join(sp, "width"), 0, LIMITS.strokeWidthMax);
          if (v.stroke.dash !== undefined) c.oneOf(v.stroke.dash, join(sp, "dash"), STROKE_DASHES);
          if (v.stroke.cap !== undefined) c.oneOf(v.stroke.cap, join(sp, "cap"), STROKE_CAPS);
          if (v.stroke.join !== undefined) c.oneOf(v.stroke.join, join(sp, "join"), STROKE_JOINS);
          if (v.stroke.dashOffset !== undefined) c.number(v.stroke.dashOffset, join(sp, "dashOffset"), 0, 200);
          if (v.stroke.startArrow !== undefined) c.oneOf(v.stroke.startArrow, join(sp, "startArrow"), STROKE_ARROWS);
          if (v.stroke.endArrow !== undefined) c.oneOf(v.stroke.endArrow, join(sp, "endArrow"), STROKE_ARROWS);
        }
      }
      if (v.texture !== undefined) checkTexture(c, v.texture, join(path, "texture"));
      if (v.extrude !== undefined) checkExtrude(c, v.extrude, join(path, "extrude"));
      break;
    }
    case "sticker":
      c.id(v.assetId, join(path, "assetId"));
      if (v.dieCut !== undefined) checkDieCut(c, v.dieCut, join(path, "dieCut"));
      break;
    case "group":
      if (c.array(v.children, join(path, "children"), 1, LIMITS.designNodes)) {
        v.children.forEach((child, i) => c.id(child, join(join(path, "children"), i)));
      }
      if (v.mask !== undefined) {
        c.boolean(v.mask, join(path, "mask"));
        if (v.mask === true && Array.isArray(v.children) && v.children.length < 2) c.fail(join(path, "mask"), "a mask group needs a mask and at least one layer");
      }
      if (v.layout !== undefined) checkAutoLayout(c, v.layout, join(path, "layout"));
      break;
    case "chart": {
      c.oneOf(v.chart, join(path, "chart"), CHART_KINDS);
      const dp = join(path, "data");
      if (c.array(v.data, dp, 1, LIMITS.chartValues)) {
        v.data.forEach((item, i) => {
          const ip = join(dp, i);
          if (!c.object(item, ip, ["label", "value"])) return;
          if (c.string(item.label, join(ip, "label"), 0, LIMITS.chartLabelChars) && hasControlChar(item.label)) c.fail(join(ip, "label"), "must not contain control characters");
          // Pie and donut slices are shares of a whole, so they can't be negative; bars and lines can.
          const min = v.chart === "pie" || v.chart === "donut" ? 0 : -LIMITS.chartValueMax;
          c.number(item.value, join(ip, "value"), min, LIMITS.chartValueMax);
        });
      }
      const cp = join(path, "colors");
      if (c.array(v.colors, cp, 1, LIMITS.chartColors)) v.colors.forEach((col, i) => c.color(col, join(cp, i)));
      c.color(v.textColor, join(path, "textColor"));
      checkFont(c, v.font, join(path, "font"), false);
      c.boolean(v.labels, join(path, "labels"));
      c.boolean(v.values, join(path, "values"));
      break;
    }
    case "table": {
      const rp = join(path, "rows");
      if (c.array(v.rows, rp, 1, LIMITS.tableRowsMax)) {
        let cols: number | null = null;
        v.rows.forEach((row, r) => {
          const rrp = join(rp, r);
          if (!c.array(row, rrp, 1, LIMITS.tableColsMax)) return;
          if (cols === null) cols = row.length;
          else if (row.length !== cols) c.fail(rrp, `must have ${cols} columns`);
          row.forEach((cell, j) => {
            const cp = join(rrp, j);
            if (c.string(cell, cp, 0, LIMITS.tableCellChars) && hasControlChar(cell)) c.fail(cp, "must not contain control characters");
          });
        });
      }
      c.boolean(v.headerRow, join(path, "headerRow"));
      c.color(v.headerFill, join(path, "headerFill"));
      c.color(v.headerTextColor, join(path, "headerTextColor"));
      c.color(v.cellFill, join(path, "cellFill"));
      c.nullable(v.altRowFill, join(path, "altRowFill"), (col, p) => c.color(col, p));
      c.color(v.textColor, join(path, "textColor"));
      c.color(v.borderColor, join(path, "borderColor"));
      c.number(v.borderWidth, join(path, "borderWidth"), 0, 20);
      checkFont(c, v.font, join(path, "font"), false);
      c.number(v.fontSize, join(path, "fontSize"), LIMITS.fontSizeMin, LIMITS.fontSizeMax);
      c.oneOf(v.align, join(path, "align"), ["left", "center", "right"] as const);
      break;
    }
  }
}

function checkLayoutGrid(c: Checker, v: unknown, path: string): void {
  if (v === null) return;
  if (!c.object(v, path, ["columns", "gutter", "margin", "visible"], ["rows", "rowGutter", "color", "opacity"])) return;
  c.integer(v.columns, join(path, "columns"), 1, LIMITS.layoutGridMax);
  c.number(v.gutter, join(path, "gutter"), 0, LIMITS.artboardMax);
  c.number(v.margin, join(path, "margin"), 0, LIMITS.artboardMax);
  c.boolean(v.visible, join(path, "visible"));
  if (v.rows !== undefined) c.integer(v.rows, join(path, "rows"), 0, LIMITS.layoutGridMax);
  if (v.rowGutter !== undefined) c.number(v.rowGutter, join(path, "rowGutter"), 0, LIMITS.artboardMax);
  if (v.color !== undefined) c.color(v.color, join(path, "color"));
  if (v.opacity !== undefined) c.number(v.opacity, join(path, "opacity"), 0, 1);
}

const AUDIO_MIMES = ["audio/mpeg", "audio/mp4", "audio/wav", "audio/ogg"] as const;
const FONT_MIMES = ["font/ttf", "font/otf", "font/woff2"] as const;

function checkAsset(c: Checker, key: string, v: unknown, path: string): void {
  if (typeof v === "object" && v !== null && (v as Obj).kind === "font") {
    // A font file has no picture and no length.
    if (!c.object(v, path, ["id", "kind", "mime"])) return;
    if (c.id(v.id, join(path, "id")) && v.id !== key) c.fail(join(path, "id"), "must match its key in assets");
    c.oneOf(v.mime, join(path, "mime"), FONT_MIMES);
    return;
  }
  if (typeof v === "object" && v !== null && (v as Obj).kind === "audio") {
    // A sound file has no picture, so no pixel size.
    if (!c.object(v, path, ["id", "kind", "mime", "durationMs"])) return;
    if (c.id(v.id, join(path, "id")) && v.id !== key) c.fail(join(path, "id"), "must match its key in assets");
    c.oneOf(v.mime, join(path, "mime"), AUDIO_MIMES);
    c.integer(v.durationMs, join(path, "durationMs"), 1, LIMITS.audioMsMax);
    return;
  }
  const video = typeof v === "object" && v !== null && (v as Obj).kind === "video";
  if (!c.object(v, path, video ? ["id", "kind", "mime", "width", "height", "durationMs"] : ["id", "kind", "mime", "width", "height"])) return;
  if (c.id(v.id, join(path, "id")) && v.id !== key) c.fail(join(path, "id"), "must match its key in assets");
  const kind = c.oneOf(v.kind, join(path, "kind"), ["photo", "sticker", "video", "audio", "font"] as const) ? v.kind : null;
  const mimes =
    kind === "video"
      ? (["video/mp4", "video/webm"] as const)
      : kind === "sticker"
        ? (["image/png", "image/webp", "image/svg+xml"] as const)
        : (["image/jpeg", "image/png", "image/webp", "image/gif"] as const);
  c.oneOf(v.mime, join(path, "mime"), mimes);
  c.integer(v.width, join(path, "width"), 1, 20_000);
  c.integer(v.height, join(path, "height"), 1, 20_000);
  if (video) c.integer(v.durationMs, join(path, "durationMs"), 1, LIMITS.clipMsMax);
}

const DIRECTIONS = ["left", "right", "up", "down"] as const;
const ZOOM_DIRECTIONS = ["in", "out"] as const;

function checkTransition(c: Checker, v: unknown, path: string): number {
  const kind = typeof v === "object" && v !== null ? (v as Obj).kind : undefined;
  if (kind === "none") {
    c.object(v, path, ["kind"]);
    return 0;
  }
  if (kind === "fade" || kind === "dissolve" || kind === "blur" || kind === "iris" || kind === "slide" || kind === "wipe" || kind === "zoom") {
    const keys = kind === "slide" || kind === "wipe" || kind === "zoom" ? ["kind", "direction", "durationMs"] : ["kind", "durationMs"];
    if (!c.object(v, path, keys)) return 0;
    if (kind === "slide" || kind === "wipe") c.oneOf(v.direction, join(path, "direction"), DIRECTIONS);
    if (kind === "zoom") c.oneOf(v.direction, join(path, "direction"), ZOOM_DIRECTIONS);
    return c.integer(v.durationMs, join(path, "durationMs"), LIMITS.transitionMsMin, LIMITS.transitionMsMax) ? (v.durationMs as number) : 0;
  }
  if (kind === "flip") {
    if (!c.object(v, path, ["kind", "direction", "durationMs"])) return 0;
    c.oneOf(v.direction, join(path, "direction"), ["horizontal", "vertical"] as const);
    return c.integer(v.durationMs, join(path, "durationMs"), LIMITS.transitionMsMin, LIMITS.transitionMsMax) ? (v.durationMs as number) : 0;
  }
  c.fail(join(path, "kind"), "must be one of: none, fade, dissolve, blur, slide, wipe, zoom, iris, flip");
  return 0;
}

/** The timeline's shape. Which scene holds which layers is checked with the rest of the structure. */
const MOTIONS = ["none", "fade", "slide-up", "slide-down", "slide-left", "slide-right", "zoom-in", "zoom-out", "pop", "typewriter", "blur", "flip", "bounce", "wipe"] as const;
const LOOPS = ["pulse", "float", "spin", "wiggle", "swing", "heartbeat"] as const;
const EASINGS = ["linear", "ease-in", "ease-out", "ease-in-out", "spring"] as const;
const CAMERAS = ["zoom-in", "zoom-out", "pan-left", "pan-right", "pan-up", "pan-down"] as const;
const FX_KINDS = [
  "none",
  "glow",
  "halation",
  "streak",
  "prism",
  "rays",
  "glitch",
  "scanlines",
  "kaleido",
  "shake",
  "film",
  "duotone",
  "mosaic",
  "halftone",
  "leak",
  "vhs",
  "vignette",
  "zoomblur",
  "neon",
  "snow",
  "rain",
  "confetti",
  "chromakey",
  "pixelate",
  "sepia",
  "invert",
  "posterize",
  "letterbox",
  "rgb-split",
  "vignette-pulse",
] as const;
const SFX_PRESETS = [
  "whoosh",
  "pop",
  "click",
  "shutter",
  "chime",
  "ding",
  "riser",
  "impact",
  "bass-drop",
  "swipe",
  "sparkle",
  "glitch-zap",
  "typewriter",
  "notify",
  "swoosh-out",
  "drum-hit",
  "heartbeat",
  "coin",
  "camera-flash",
  "error",
  "level-up",
  "tick-tock",
] as const;

function checkMotion(c: Checker, v: unknown, path: string): void {
  if (!c.object(v, path, ["kind", "durationMs", "delayMs"], ["easing"])) return;
  c.oneOf(v.kind, join(path, "kind"), MOTIONS);
  c.integer(v.durationMs, join(path, "durationMs"), 0, LIMITS.motionMsMax);
  c.integer(v.delayMs, join(path, "delayMs"), 0, LIMITS.sceneMsMax);
  if (v.easing !== undefined) c.oneOf(v.easing, join(path, "easing"), EASINGS);
}

function checkLayerSettings(c: Checker, v: unknown, path: string): void {
  if (!c.object(v, path, ["animation", "clip"], ["camera", "timing", "keyframes", "motionPath"])) return;
  if (v.camera !== undefined) {
    c.nullable(v.camera, join(path, "camera"), (cam, p) => {
      if (!c.object(cam, p, ["kind", "amount"])) return;
      c.oneOf(cam.kind, join(p, "kind"), CAMERAS);
      c.number(cam.amount, join(p, "amount"), LIMITS.cameraAmountMin, LIMITS.cameraAmountMax);
    });
  }
  if (v.timing !== undefined) {
    c.nullable(v.timing, join(path, "timing"), (timing, p) => {
      if (!c.object(timing, p, ["startMs", "endMs"])) return;
      const start = c.integer(timing.startMs, join(p, "startMs"), 0, LIMITS.sceneMsMax);
      c.nullable(timing.endMs, join(p, "endMs"), (end, ep) => {
        if (c.integer(end, ep, 1, LIMITS.sceneMsMax) && start && (end as number) <= (timing.startMs as number)) c.fail(ep, "must be after startMs");
      });
    });
  }
  if (v.keyframes !== undefined && c.array(v.keyframes, join(path, "keyframes"), 0, LIMITS.keyframesMax)) {
    const kfIds = new Set<string>();
    v.keyframes.forEach((kf, i) => {
      const kp = join(join(path, "keyframes"), i);
      if (!c.object(kf, kp, ["id", "timeMs"], ["x", "y", "scaleX", "scaleY", "rotation", "opacity", "easing"])) return;
      if (c.id(kf.id, join(kp, "id"))) {
        if (kfIds.has(kf.id)) c.fail(join(kp, "id"), "duplicate keyframe id");
        kfIds.add(kf.id);
      }
      c.integer(kf.timeMs, join(kp, "timeMs"), 0, LIMITS.sceneMsMax);
      if (kf.x !== undefined) c.number(kf.x, join(kp, "x"), -LIMITS.coordinate, LIMITS.coordinate);
      if (kf.y !== undefined) c.number(kf.y, join(kp, "y"), -LIMITS.coordinate, LIMITS.coordinate);
      if (kf.scaleX !== undefined) c.number(kf.scaleX, join(kp, "scaleX"), LIMITS.scaleMin, LIMITS.scaleMax);
      if (kf.scaleY !== undefined) c.number(kf.scaleY, join(kp, "scaleY"), LIMITS.scaleMin, LIMITS.scaleMax);
      if (kf.rotation !== undefined) c.number(kf.rotation, join(kp, "rotation"), -LIMITS.rotation, LIMITS.rotation);
      if (kf.opacity !== undefined) c.number(kf.opacity, join(kp, "opacity"), 0, 1);
      if (kf.easing !== undefined) c.oneOf(kf.easing, join(kp, "easing"), EASINGS);
    });
  }
  if (v.motionPath !== undefined) {
    c.nullable(v.motionPath, join(path, "motionPath"), (mp, p) => {
      if (!c.object(mp, p, ["points", "durationMs", "delayMs", "orient", "ease"])) return;
      if (c.array(mp.points, join(p, "points"), 2, LIMITS.motionPathPointsMax)) {
        mp.points.forEach((pt, i) => {
          const pp = join(join(p, "points"), i);
          if (!c.object(pt, pp, ["x", "y"])) return;
          c.number(pt.x, join(pp, "x"), -LIMITS.coordinate, LIMITS.coordinate);
          c.number(pt.y, join(pp, "y"), -LIMITS.coordinate, LIMITS.coordinate);
        });
      }
      c.integer(mp.durationMs, join(p, "durationMs"), LIMITS.transitionMsMin, LIMITS.sceneMsMax);
      c.integer(mp.delayMs, join(p, "delayMs"), 0, LIMITS.sceneMsMax);
      c.boolean(mp.orient, join(p, "orient"));
      c.oneOf(mp.ease, join(p, "ease"), EASINGS);
    });
  }
  c.nullable(v.animation, join(path, "animation"), (a, p) => {
    if (!c.object(a, p, ["in", "out"], ["loop"])) return;
    if (a.loop !== undefined) c.oneOf(a.loop, join(p, "loop"), LOOPS);
    checkMotion(c, a.in, join(p, "in"));
    checkMotion(c, a.out, join(p, "out"));
  });
  c.nullable(v.clip, join(path, "clip"), (clip, p) => {
    if (!c.object(clip, p, ["trimStartMs", "trimEndMs", "speed", "loop"], ["volume", "reversed", "freezeAtMs"])) return;
    const start = c.integer(clip.trimStartMs, join(p, "trimStartMs"), 0, LIMITS.clipMsMax);
    c.nullable(clip.trimEndMs, join(p, "trimEndMs"), (end, ep) => {
      if (c.integer(end, ep, 1, LIMITS.clipMsMax) && start && (end as number) <= (clip.trimStartMs as number)) c.fail(ep, "must be after trimStartMs");
    });
    c.number(clip.speed, join(p, "speed"), LIMITS.clipSpeedMin, LIMITS.clipSpeedMax);
    c.boolean(clip.loop, join(p, "loop"));
    if (clip.volume !== undefined) c.number(clip.volume, join(p, "volume"), 0, 1);
    if (clip.reversed !== undefined) c.boolean(clip.reversed, join(p, "reversed"));
    if (clip.freezeAtMs !== undefined) c.nullable(clip.freezeAtMs, join(p, "freezeAtMs"), (f, fp) => c.integer(f, fp, 0, LIMITS.clipMsMax));
  });
}

function checkVideo(c: Checker, v: unknown, maxNodes: number): void {
  const keys = ["scenes", "current", "layers"];
  if (typeof v === "object" && v !== null && !Array.isArray(v)) {
    if (Object.hasOwn(v, "fx")) keys.push("fx");
    if (Object.hasOwn(v, "sfx")) keys.push("sfx");
    if (Object.hasOwn(v, "markers")) keys.push("markers");
    if (Object.hasOwn(v, "captions")) keys.push("captions");
    if (Object.hasOwn(v, "audio")) keys.push("audio");
  }
  if (!c.object(v, "video", keys)) return;
  if (c.object(v.layers, "video.layers", Object.keys((v.layers ?? {}) as object))) {
    const entries = Object.entries(v.layers);
    if (entries.length > maxNodes) c.fail("video.layers", `at most ${maxNodes} entries`);
    for (const [id, settings] of entries) if (c.id(id, `video.layers.${id}`)) checkLayerSettings(c, settings, `video.layers.${id}`);
  }
  if (!c.array(v.scenes, "video.scenes", 1, LIMITS.scenes)) return;
  c.integer(v.current, "video.current", 0, v.scenes.length - 1);
  const ids = new Set<string>();
  let total = 0;
  v.scenes.forEach((scene, i) => {
    const path = `video.scenes.${i}`;
    if (!c.object(scene, path, ["id", "name", "durationMs", "root", "background", "enter", "exit"], ["notes"])) return;
    if (c.id(scene.id, join(path, "id"))) {
      if (ids.has(scene.id)) c.fail(join(path, "id"), "duplicate scene id");
      ids.add(scene.id);
    }
    c.string(scene.name, join(path, "name"), 0, LIMITS.nameChars);
    if (scene.notes !== undefined) c.string(scene.notes, join(path, "notes"), 0, 1000);
    const duration = c.integer(scene.durationMs, join(path, "durationMs"), LIMITS.sceneMsMin, LIMITS.sceneMsMax) ? (scene.durationMs as number) : 0;
    total += duration;
    if (c.array(scene.root, join(path, "root"), 0, maxNodes)) scene.root.forEach((id, j) => c.id(id, join(join(path, "root"), j)));
    c.nullable(scene.background, join(path, "background"), (f, p) => checkFill(c, f, p));
    const enter = checkTransition(c, scene.enter, join(path, "enter"));
    const exit = checkTransition(c, scene.exit, join(path, "exit"));
    if (duration > 0 && enter + exit > duration) c.fail(path, "transitions must fit within the scene");
  });
  if (total > LIMITS.videoMsMax) c.fail("video.scenes", `the video must be at most ${LIMITS.videoMsMax / 1000} seconds long`);
  if (Object.hasOwn(v, "fx") && c.object(v.fx, "video.fx", Object.keys((v.fx ?? {}) as object))) {
    const entries = Object.entries(v.fx);
    if (entries.length > maxNodes + LIMITS.scenes) c.fail("video.fx", `at most ${maxNodes + LIMITS.scenes} entries`);
    for (const [key, effect] of entries) {
      const fp = `video.fx.${key}`;
      if (c.id(key, fp) && c.object(effect, fp, ["kind", "intensity", "secondary", "color"])) {
        c.oneOf(effect.kind, join(fp, "kind"), FX_KINDS);
        c.number(effect.intensity, join(fp, "intensity"), 0, 1);
        c.number(effect.secondary, join(fp, "secondary"), 0, 1);
        c.color(effect.color, join(fp, "color"));
      }
    }
  }
  if (Object.hasOwn(v, "sfx") && c.array(v.sfx, "video.sfx", 0, LIMITS.sfxCuesMax)) {
    const sfxIds = new Set<string>();
    v.sfx.forEach((cue, i) => {
      const sp = `video.sfx.${i}`;
      if (!c.object(cue, sp, ["id", "preset", "name", "timeMs", "volume"])) return;
      if (c.id(cue.id, join(sp, "id"))) {
        if (sfxIds.has(cue.id)) c.fail(join(sp, "id"), "duplicate sfx cue id");
        sfxIds.add(cue.id);
      }
      c.oneOf(cue.preset, join(sp, "preset"), SFX_PRESETS);
      c.string(cue.name, join(sp, "name"), 1, LIMITS.nameChars);
      c.integer(cue.timeMs, join(sp, "timeMs"), 0, LIMITS.videoMsMax);
      c.number(cue.volume, join(sp, "volume"), 0, 1);
    });
  }
  if (Object.hasOwn(v, "markers") && c.array(v.markers, "video.markers", 0, LIMITS.markersMax)) {
    const markerIds = new Set<string>();
    v.markers.forEach((m, i) => {
      const mp = `video.markers.${i}`;
      if (!c.object(m, mp, ["id", "timeMs", "label"], ["color"])) return;
      if (c.id(m.id, join(mp, "id"))) {
        if (markerIds.has(m.id)) c.fail(join(mp, "id"), "duplicate marker id");
        markerIds.add(m.id);
      }
      c.integer(m.timeMs, join(mp, "timeMs"), 0, LIMITS.videoMsMax);
      c.string(m.label, join(mp, "label"), 1, LIMITS.nameChars);
      if (m.color !== undefined) c.color(m.color, join(mp, "color"));
    });
  }
  if (Object.hasOwn(v, "audio") && c.array(v.audio, "video.audio", 0, LIMITS.audioTracksMax)) {
    const trackIds = new Set<string>();
    v.audio.forEach((track, i) => {
      const ap = `video.audio.${i}`;
      if (!c.object(track, ap, ["id", "assetId", "name", "startMs", "trimStartMs", "trimEndMs", "volume", "loop"], ["duck", "fadeInMs", "fadeOutMs", "muted", "speed", "eqPreset"])) return;
      if (c.id(track.id, join(ap, "id"))) {
        if (trackIds.has(track.id)) c.fail(join(ap, "id"), "duplicate audio track id");
        trackIds.add(track.id);
      }
      c.id(track.assetId, join(ap, "assetId"));
      c.string(track.name, join(ap, "name"), 0, LIMITS.nameChars);
      c.integer(track.startMs, join(ap, "startMs"), 0, LIMITS.videoMsMax);
      const start = c.integer(track.trimStartMs, join(ap, "trimStartMs"), 0, LIMITS.audioMsMax);
      c.nullable(track.trimEndMs, join(ap, "trimEndMs"), (end, ep) => {
        if (c.integer(end, ep, 1, LIMITS.audioMsMax) && start && (end as number) <= (track.trimStartMs as number)) c.fail(ep, "must be after trimStartMs");
      });
      c.number(track.volume, join(ap, "volume"), 0, 1);
      c.boolean(track.loop, join(ap, "loop"));
      if (track.duck !== undefined) c.boolean(track.duck, join(ap, "duck"));
      if (track.fadeInMs !== undefined) c.integer(track.fadeInMs, join(ap, "fadeInMs"), 0, LIMITS.audioFadeMsMax);
      if (track.fadeOutMs !== undefined) c.integer(track.fadeOutMs, join(ap, "fadeOutMs"), 0, LIMITS.audioFadeMsMax);
      if (track.muted !== undefined) c.boolean(track.muted, join(ap, "muted"));
      if (track.speed !== undefined) c.number(track.speed, join(ap, "speed"), LIMITS.audioSpeedMin, LIMITS.audioSpeedMax);
      if (track.eqPreset !== undefined) c.oneOf(track.eqPreset, join(ap, "eqPreset"), AUDIO_EQ_PRESETS);
    });
  }
  if (Object.hasOwn(v, "captions")) checkCaptions(c, v.captions, "video.captions");
}

function checkCaptions(c: Checker, v: unknown, path: string): void {
  if (!c.object(v, path, ["style", "cues"])) return;
  const sp = join(path, "style");
  const s = v.style;
  if (c.object(s, sp, ["font", "size", "color", "highlight", "background", "outline", "shadow", "uppercase", "position", "margin", "maxWords"])) {
    const fp = join(sp, "font");
    if (c.object(s.font, fp, ["family", "weight", "style"])) {
      c.oneOf(s.font.family, join(fp, "family"), FONT_FAMILIES);
      if (c.integer(s.font.weight, join(fp, "weight"), 100, 900) && (s.font.weight as number) % 100 !== 0) c.fail(join(fp, "weight"), "must be a multiple of 100");
      c.oneOf(s.font.style, join(fp, "style"), ["normal", "italic"] as const);
    }
    c.number(s.size, join(sp, "size"), LIMITS.captionSizeMin, LIMITS.captionSizeMax);
    c.color(s.color, join(sp, "color"));
    c.nullable(s.highlight, join(sp, "highlight"), (h, p) => c.color(h, p));
    c.nullable(s.background, join(sp, "background"), (b, p) => c.color(b, p));
    c.nullable(s.outline, join(sp, "outline"), (o, p) => {
      if (!c.object(o, p, ["color", "width"])) return;
      c.color(o.color, join(p, "color"));
      c.number(o.width, join(p, "width"), 0, LIMITS.textOutlineMax);
    });
    c.boolean(s.shadow, join(sp, "shadow"));
    c.boolean(s.uppercase, join(sp, "uppercase"));
    c.oneOf(s.position, join(sp, "position"), ["top", "middle", "bottom"] as const);
    c.number(s.margin, join(sp, "margin"), 0, 0.4);
    c.integer(s.maxWords, join(sp, "maxWords"), LIMITS.captionMaxWordsMin, LIMITS.captionMaxWordsMax);
  }
  if (!c.array(v.cues, join(path, "cues"), 0, LIMITS.captionCuesMax)) return;
  const ids = new Set<string>();
  v.cues.forEach((cue, i) => {
    const cp = join(join(path, "cues"), i);
    const keys = typeof cue === "object" && cue !== null && Object.hasOwn(cue, "words") ? ["id", "startMs", "endMs", "text", "words"] : ["id", "startMs", "endMs", "text"];
    if (!c.object(cue, cp, keys)) return;
    if (c.id(cue.id, join(cp, "id"))) {
      if (ids.has(cue.id)) c.fail(join(cp, "id"), "duplicate caption id");
      ids.add(cue.id);
    }
    const timed = c.integer(cue.startMs, join(cp, "startMs"), 0, LIMITS.videoMsMax) && c.integer(cue.endMs, join(cp, "endMs"), 1, LIMITS.videoMsMax);
    if (timed && (cue.endMs as number) <= (cue.startMs as number)) c.fail(join(cp, "endMs"), "must be after startMs");
    c.string(cue.text, join(cp, "text"), 1, LIMITS.captionChars);
    if (keys.length === 5 && c.array(cue.words, join(cp, "words"), 1, LIMITS.captionWordsMax)) {
      cue.words.forEach((w, j) => {
        const wp = join(join(cp, "words"), j);
        if (!c.object(w, wp, ["text", "startMs", "endMs"])) return;
        c.string(w.text, join(wp, "text"), 1, LIMITS.captionChars);
        c.integer(w.startMs, join(wp, "startMs"), 0, LIMITS.videoMsMax);
        c.integer(w.endMs, join(wp, "endMs"), 0, LIMITS.videoMsMax);
      });
    }
  });
}

/** Structural rules: references resolve, every node is reachable exactly once, no cycles, types match. */
function checkStructure(c: Checker, doc: Doc): void {
  const parentOf = new Map<string, string>();
  const claim = (id: string, owner: string, path: string) => {
    if (!Object.hasOwn(doc.nodes, id)) {
      c.fail(path, `references missing node '${id}'`);
      return;
    }
    const existing = parentOf.get(id);
    if (existing !== undefined) {
      c.fail(path, `node '${id}' is already placed under '${existing}'`);
      return;
    }
    parentOf.set(id, owner);
  };

  doc.root.forEach((id, i) => claim(id, "root", `root.${i}`));
  // Scenes other than the one being edited own their layers; the edited one keeps them in `root`.
  doc.video?.scenes.forEach((scene, i) => {
    const current = i === doc.video!.current;
    if (current && scene.root.length > 0) c.fail(`video.scenes.${i}.root`, "must be empty for the scene being edited (its layers are in root)");
    if (current !== (scene.background === null)) c.fail(`video.scenes.${i}.background`, current ? "must be null for the scene being edited" : "is required");
    if (!current) scene.root.forEach((id, j) => claim(id, "root", `video.scenes.${i}.root.${j}`));
  });
  for (const node of Object.values(doc.nodes)) {
    if (node.type === "group") {
      node.children.forEach((id, i) => {
        if (id === node.id) c.fail(`nodes.${node.id}.children.${i}`, "group cannot contain itself");
        else claim(id, node.id, `nodes.${node.id}.children.${i}`);
      });
    }
  }
  for (const id of Object.keys(doc.nodes)) {
    if (!parentOf.has(id)) c.fail(`nodes.${id}`, "is not reachable from root");
  }

  // Cycle check: walking up from any node must reach root.
  for (const id of Object.keys(doc.nodes)) {
    const seen = new Set<string>();
    let cursor: string | undefined = id;
    while (cursor !== undefined && cursor !== "root") {
      if (seen.has(cursor)) {
        c.fail(`nodes.${id}`, "is part of a group cycle");
        break;
      }
      seen.add(cursor);
      cursor = parentOf.get(cursor);
    }
  }

  const assetKind = (assetId: string, expected: readonly string[], path: string) => {
    const asset = Object.hasOwn(doc.assets, assetId) ? doc.assets[assetId] : undefined;
    if (!asset) c.fail(path, `references missing asset '${assetId}'`);
    else if (!expected.includes(asset.kind)) c.fail(path, `asset '${assetId}' must be a ${expected.join(" or ")}`);
  };
  // Clips play in frames only in video designs.
  const frameKinds = doc.video ? ["photo", "video"] : ["photo"];
  for (const node of Object.values(doc.nodes)) {
    if (node.type === "frame" && node.content) assetKind(node.content.assetId, frameKinds, `nodes.${node.id}.content.assetId`);
    if (node.type === "sticker") assetKind(node.assetId, ["sticker"], `nodes.${node.id}.assetId`);
  }
  doc.video?.audio?.forEach((track, i) => assetKind(track.assetId, ["audio"], `video.audio.${i}.assetId`));
  for (const node of Object.values(doc.nodes)) {
    if (node.type === "text" && node.font.assetId) assetKind(node.font.assetId, ["font"], `nodes.${node.id}.font.assetId`);
  }
  if (doc.video?.fx) {
    const sceneIds = new Set(doc.video.scenes.map((s) => s.id));
    for (const id of Object.keys(doc.video.fx)) {
      if (!Object.hasOwn(doc.nodes, id) && !sceneIds.has(id)) {
        c.fail(`video.fx.${id}`, `references missing node or scene '${id}'`);
      }
    }
  }
  const background = doc.artboard.background;
  if (background.type === "image") assetKind(background.assetId, ["photo"], "artboard.background.assetId");
}

export interface ValidateOptions {
  /** Reject documents whose kind differs. */
  kind?: Doc["kind"];
}

export function validateDoc(input: unknown, options: ValidateOptions = {}): ValidationResult {
  const c = new Checker();

  let bytes: number;
  try {
    bytes = new TextEncoder().encode(JSON.stringify(input)).length;
  } catch {
    return { ok: false, issues: [{ path: "", message: "document is not serializable" }] };
  }
  if (bytes > LIMITS.docBytes) {
    return { ok: false, issues: [{ path: "", message: `document exceeds ${LIMITS.docBytes} bytes` }] };
  }

  const topKeys = ["schemaVersion", "id", "kind", "meta", "artboard", "root", "nodes", "assets", "video"] as const;
  if (!c.object(input, "", topKeys)) return { ok: false, issues: c.issues };

  if (input.schemaVersion !== CURRENT_SCHEMA_VERSION) {
    c.fail("schemaVersion", `must be ${CURRENT_SCHEMA_VERSION} (run migrateDoc first)`);
  }
  c.id(input.id, "id");
  if (c.oneOf(input.kind, "kind", ["design", "template"] as const) && options.kind && input.kind !== options.kind) {
    c.fail("kind", `must be '${options.kind}'`);
  }

  if (c.object(input.meta, "meta", ["title", "category", "tags", "format"])) {
    const meta = input.meta;
    c.string(meta.title, "meta.title", 1, LIMITS.titleChars);
    c.nullable(meta.category, "meta.category", (v, p) => c.oneOf(v, p, CATEGORIES));
    if (c.array(meta.tags, "meta.tags", 0, LIMITS.tags)) {
      meta.tags.forEach((tag, i) => c.string(tag, `meta.tags.${i}`, 1, LIMITS.tagChars));
    }
    c.oneOf(meta.format, "meta.format", FORMAT_KEYS);
  }

  if (c.object(input.artboard, "artboard", ["width", "height", "background"], ["layoutGrid"])) {
    c.integer(input.artboard.width, "artboard.width", LIMITS.artboardMin, LIMITS.artboardMax);
    c.integer(input.artboard.height, "artboard.height", LIMITS.artboardMin, LIMITS.artboardMax);
    checkFill(c, input.artboard.background, "artboard.background", true);
    if (input.artboard.layoutGrid !== undefined) checkLayoutGrid(c, input.artboard.layoutGrid, "artboard.layoutGrid");
  }

  const maxNodes = input.kind === "template" ? LIMITS.templateNodes : LIMITS.designNodes;
  if (c.array(input.root, "root", 0, maxNodes)) {
    input.root.forEach((id, i) => c.id(id, `root.${i}`));
  }

  if (c.object(input.nodes, "nodes", Object.keys(input.nodes ?? {}))) {
    const entries = Object.entries(input.nodes);
    if (entries.length > maxNodes) c.fail("nodes", `must have at most ${maxNodes} nodes`);
    for (const [key, node] of entries) {
      if (c.id(key, `nodes.${key}`)) checkNode(c, key, node, `nodes.${key}`);
    }
  }

  if (c.object(input.assets, "assets", Object.keys(input.assets ?? {}))) {
    const entries = Object.entries(input.assets);
    if (entries.length > LIMITS.assets) c.fail("assets", `must have at most ${LIMITS.assets} assets`);
    for (const [key, asset] of entries) {
      if (c.id(key, `assets.${key}`)) checkAsset(c, key, asset, `assets.${key}`);
    }
  }

  if (input.video !== null) checkVideo(c, input.video, maxNodes);

  if (c.issues.length > 0) return { ok: false, issues: c.issues };

  const doc = input as unknown as Doc;
  checkStructure(c, doc);
  return c.issues.length > 0 ? { ok: false, issues: c.issues } : { ok: true, doc };
}
