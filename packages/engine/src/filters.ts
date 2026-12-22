import { defaultFilters, SELECTIVE_RANGES, type Filters } from "@vash/schema";

/** The numeric adjustments. Optional structured/toggle fields are left out. */
export type FilterValues = Omit<
  Filters,
  | "preset"
  | "duotone"
  | "pixelate"
  | "selective"
  | "chromaKey"
  | "splitTone"
  | "chromatic"
  | "posterize"
  | "threshold"
  | "invert"
  | "sepia"
  | "levels"
  | "tiltShift"
  | "halftone"
  | "glitch"
  | "hueRotate"
  | "edgeFade"
  | "vignetteColor"
  | "matteLift"
  | "vibrance"
  | "tintWash"
  | "radialFocus"
>;
export const FILTER_KEYS = ["brightness", "contrast", "saturation", "warmth", "tint", "highlights", "shadows", "vignette", "grain", "blur", "sharpen"] as const;

/** Presets are parameter sets; picking one replaces every value. Keys match the schema's preset pattern. */
export const FILTER_PRESETS: readonly { key: string; label: string; values: Partial<Filters> }[] = [
  { key: "warm", label: "Warm", values: { warmth: 0.35, saturation: 0.1, contrast: 0.05 } },
  { key: "cool", label: "Cool", values: { warmth: -0.35, tint: -0.05, contrast: 0.05 } },
  { key: "vivid", label: "Vivid", values: { saturation: 0.45, contrast: 0.2, highlights: -0.1 } },
  { key: "fade", label: "Fade", values: { contrast: -0.3, shadows: 0.35, saturation: -0.15 } },
  { key: "mono", label: "Mono", values: { saturation: -1, contrast: 0.15 } },
  { key: "noir", label: "Noir", values: { saturation: -1, contrast: 0.45, shadows: -0.2, vignette: 0.45 } },
  { key: "film", label: "Film", values: { warmth: 0.12, contrast: -0.12, shadows: 0.2, grain: 0.35, vignette: 0.2 } },
  { key: "golden", label: "Golden", values: { warmth: 0.3, highlights: 0.15, saturation: 0.2 } },
  { key: "dusk", label: "Dusk", values: { warmth: -0.15, tint: 0.15, shadows: 0.2, vignette: 0.3 } },
  { key: "crisp", label: "Crisp", values: { sharpen: 0.5, contrast: 0.15, saturation: 0.05 } },
  { key: "soft", label: "Soft", values: { blur: 0.25, brightness: 0.1, highlights: 0.1, contrast: -0.1 } },
  { key: "pastel", label: "Pastel", values: { saturation: -0.35, brightness: 0.15, highlights: 0.2, contrast: -0.15 } },
  { key: "retro", label: "Retro", values: { warmth: 0.2, tint: 0.1, saturation: -0.2, grain: 0.2, vignette: 0.3 } },
  { key: "portra", label: "Portra 400", values: { warmth: 0.16, vibrance: 0.22, highlights: -0.12, matteLift: 0.08, grain: 0.18 } },
  { key: "velvia", label: "Velvia", values: { saturation: 0.35, vibrance: 0.4, contrast: 0.18, shadows: -0.15 } },
  { key: "cinestill", label: "CineStill", values: { warmth: -0.15, tint: 0.12, contrast: 0.22, vignette: 0.35, splitTone: { highlights: "#F59E0B", shadows: "#0F766E", balance: -0.1 } } },
  { key: "trix", label: "Tri-X 400", values: { saturation: -1, contrast: 0.38, grain: 0.45, matteLift: 0.05 } },
  { key: "polaroid", label: "Instant", values: { warmth: 0.18, matteLift: 0.22, saturation: -0.12, tintWash: "#FDE68A", vignette: 0.28 } },
  { key: "silver", label: "Silver Gel", values: { saturation: -1, highlights: 0.18, shadows: -0.22, contrast: 0.25 } },
  { key: "infrared", label: "IR Glow", values: { saturation: -0.75, hueRotate: 150, contrast: 0.45, radialFocus: 0.35 } },
];

export function presetFilters(key: string | null): Filters {
  const preset = FILTER_PRESETS.find((p) => p.key === key);
  return preset ? { ...defaultFilters(), ...preset.values, preset: preset.key } : defaultFilters();
}

/** True when the selective colour map has no non-zero adjustments. */
function selectiveNeutral(sel: Filters["selective"]): boolean {
  if (!sel) return true;
  return SELECTIVE_RANGES.every((r) => {
    const v = sel[r];
    return !v || (v.hue === 0 && v.saturation === 0 && v.lightness === 0);
  });
}

/** True when the filters leave the photo untouched, so rendering can skip them. */
export const isNeutral = (f: Filters): boolean =>
  FILTER_KEYS.every((k) => f[k] === 0) &&
  !f.duotone &&
  (f.pixelate ?? 0) === 0 &&
  selectiveNeutral(f.selective) &&
  !f.chromaKey &&
  !f.splitTone &&
  (f.chromatic ?? 0) === 0 &&
  !(f.posterize && f.posterize >= 2) &&
  f.threshold == null &&
  !f.invert &&
  (f.sepia ?? 0) === 0 &&
  !f.levels &&
  !f.tiltShift &&
  (f.halftone ?? 0) === 0 &&
  (f.glitch ?? 0) === 0 &&
  (f.hueRotate ?? 0) === 0 &&
  (f.edgeFade ?? 0) === 0 &&
  (f.matteLift ?? 0) === 0 &&
  (f.vibrance ?? 0) === 0 &&
  !f.tintWash &&
  (f.radialFocus ?? 0) === 0;

const filterHash = (f: Filters) =>
  [
    ...FILTER_KEYS.map((k) => f[k].toFixed(3)),
    (f.pixelate ?? 0).toFixed(3),
    (f.chromatic ?? 0).toFixed(3),
    String(f.posterize ?? 0),
    f.threshold != null ? f.threshold.toFixed(3) : "-",
    f.invert ? "1" : "0",
    (f.sepia ?? 0).toFixed(3),
    f.levels ? `${f.levels.black.toFixed(2)}/${f.levels.gamma.toFixed(2)}/${f.levels.white.toFixed(2)}` : "-",
    f.tiltShift ? `${f.tiltShift.y.toFixed(2)}/${f.tiltShift.band.toFixed(2)}/${f.tiltShift.blur.toFixed(2)}` : "-",
    (f.halftone ?? 0).toFixed(1),
    (f.glitch ?? 0).toFixed(3),
    (f.hueRotate ?? 0).toFixed(1),
    (f.edgeFade ?? 0).toFixed(3),
    f.vignetteColor ?? "-",
    (f.matteLift ?? 0).toFixed(3),
    (f.vibrance ?? 0).toFixed(3),
    f.tintWash ?? "-",
    (f.radialFocus ?? 0).toFixed(3),
    f.duotone ? `${f.duotone.light}/${f.duotone.dark}` : "-",
    f.splitTone ? `${f.splitTone.shadows}/${f.splitTone.highlights}/${f.splitTone.balance.toFixed(2)}` : "-",
    f.selective
      ? SELECTIVE_RANGES.map((r) => {
          const v = f.selective?.[r];
          return v ? `${v.hue.toFixed(2)}/${v.saturation.toFixed(2)}/${v.lightness.toFixed(2)}` : "0";
        }).join(";")
      : "-",
    f.chromaKey ? `${f.chromaKey.color}/${f.chromaKey.tolerance.toFixed(2)}/${f.chromaKey.softness.toFixed(2)}` : "-",
  ].join(",");

/** Block size in px for the pixelate slider: 0 is off, 100 makes blocks a twentieth of the shorter side. */
export function pixelateBlock(pixelate: number, width: number, height: number): number {
  return pixelate > 0 ? (pixelate / 100) * (Math.min(width, height) / 20) : 0;
}

/** `#RRGGBB` or `#RRGGBBAA` as 0 to 1 channels for a shader uniform. The alpha byte is ignored. */
export function hexToRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1, 7), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

/** The part of the photo a frame shows, as [left, top, right, bottom] fractions of the photo. */
export type VisibleBox = readonly [number, number, number, number];

/**
 * Returns the photo with `filters` applied at `width`×`height` px, or null when filtering isn't possible
 * (no WebGL2, or the context is lost) and the caller should draw the photo unfiltered. The vignette is
 * centred on `visible`, the part of the photo its frame shows (default: the whole photo).
 */
export type FilterFn = (source: CanvasImageSource, width: number, height: number, filters: Filters, visible?: VisibleBox) => CanvasImageSource | null;

const VERTEX = `#version 300 es
out vec2 v_uv;
void main() {
  // One triangle that covers the viewport.
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  v_uv = p;
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

/** Separable Gaussian: run once horizontally, once vertically. */
const BLUR = `#version 300 es
precision highp float;
uniform sampler2D u_tex;
uniform vec2 u_step;   // one texel along the blur direction
uniform float u_sigma; // in texels
in vec2 v_uv;
out vec4 o;
void main() {
  // 25 taps spread to cover ±3 sigma.
  float spacing = max(1.0, 3.0 * u_sigma / 12.0);
  vec4 sum = vec4(0.0);
  float total = 0.0;
  for (int i = -12; i <= 12; i++) {
    float x = float(i) * spacing;
    float w = exp(-(x * x) / (2.0 * u_sigma * u_sigma));
    sum += texture(u_tex, v_uv + u_step * x) * w;
    total += w;
  }
  o = sum / total;
}`;

/** Colour adjustments, unsharp mask, vignette and grain in one pass. */
const UBER = `#version 300 es
precision highp float;
uniform sampler2D u_tex;
uniform sampler2D u_soft;
uniform float u_sharpen, u_brightness, u_contrast, u_saturation, u_warmth, u_tint, u_highlights, u_shadows, u_vignette, u_grain;
uniform float u_pixel;   // block size in px; 0 = off
uniform float u_duotone; // 1 = on, 0 = off
uniform vec3 u_light, u_dark;
uniform vec3 u_sel[6];   // selective hue/sat/light for reds..magentas
uniform float u_hasSel;
uniform float u_chroma;
uniform vec3 u_chromaColor;
uniform float u_chromaTol, u_chromaSoft;
uniform float u_chromatic, u_posterize, u_threshold, u_invert, u_sepia;
uniform float u_splitTone, u_splitBalance;
uniform vec3 u_splitLight, u_splitShadow;
uniform float u_hueRotate, u_glitch, u_halftone, u_edgeFade;
uniform vec3 u_levels; // x=black, y=gamma, z=white
uniform float u_hasLevels;
uniform vec3 u_tiltShift; // x=y, y=band, z=blur
uniform vec3 u_vignetteColor;
uniform float u_matteLift, u_vibrance, u_radialFocus, u_hasTintWash;
uniform vec3 u_tintWash;
uniform vec2 u_aspect;
uniform vec2 u_size;
uniform vec4 u_box;
uniform bool u_flip;
in vec2 v_uv;
out vec4 o;

float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }

vec3 rgb2hsl(vec3 c) {
  float hi = max(c.r, max(c.g, c.b));
  float lo = min(c.r, min(c.g, c.b));
  float l = (hi + lo) * 0.5;
  float d = hi - lo;
  if (d < 1e-5) return vec3(0.0, 0.0, l);
  float s = l > 0.5 ? d / (2.0 - hi - lo) : d / (hi + lo);
  float h = hi == c.r ? (c.g - c.b) / d + (c.g < c.b ? 6.0 : 0.0)
          : hi == c.g ? (c.b - c.r) / d + 2.0
                      : (c.r - c.g) / d + 4.0;
  return vec3(h / 6.0, s, l);
}

float hue2rgb(float p, float q, float t) {
  float x = fract(t);
  if (x < 1.0 / 6.0) return p + (q - p) * 6.0 * x;
  if (x < 0.5) return q;
  if (x < 2.0 / 3.0) return p + (q - p) * (2.0 / 3.0 - x) * 6.0;
  return p;
}

vec3 hsl2rgb(vec3 hsl) {
  if (hsl.y < 1e-5) return vec3(hsl.z);
  float q = hsl.z < 0.5 ? hsl.z * (1.0 + hsl.y) : hsl.z + hsl.y - hsl.z * hsl.y;
  float p = 2.0 * hsl.z - q;
  return vec3(hue2rgb(p, q, hsl.x + 1.0 / 3.0), hue2rgb(p, q, hsl.x), hue2rgb(p, q, hsl.x - 1.0 / 3.0));
}

void main() {
  vec2 uv = u_flip ? vec2(v_uv.x, 1.0 - v_uv.y) : v_uv;
  // Pixelate comes first: every sample reads the centre of its block.
  vec2 suv = uv;
  if (u_glitch > 0.0) {
    float band = floor(suv.y * 28.0);
    float off = (hash(vec2(band, 3.1)) - 0.5) * 0.06 * u_glitch * step(0.55, hash(vec2(band, 9.7)));
    suv.x = clamp(suv.x + off, 0.0, 1.0);
  }
  if (u_pixel > 0.0) suv = (floor(uv * u_size / u_pixel) + 0.5) * u_pixel / u_size;
  vec4 src = texture(u_tex, suv);
  vec3 c = src.rgb;
  if (u_tiltShift.z > 0.0) {
    float distBand = abs(suv.y - u_tiltShift.x);
    float mixBlur = smoothstep(u_tiltShift.y * 0.5, u_tiltShift.y * 0.5 + 0.25, distBand) * u_tiltShift.z;
    if (mixBlur > 0.01) c = mix(c, texture(u_soft, suv).rgb, clamp(mixBlur, 0.0, 1.0));
  }
  if (u_chromatic > 0.0 || u_glitch > 0.0) {
    vec2 shift = (suv - 0.5) * (u_chromatic * 0.03) + vec2(u_glitch * 0.018, 0.0);
    c.r = texture(u_tex, clamp(suv + shift, 0.0, 1.0)).r;
    c.b = texture(u_tex, clamp(suv - shift, 0.0, 1.0)).b;
  }
  if (u_sharpen > 0.0) c += (c - texture(u_soft, suv).rgb) * u_sharpen * 2.0;

  c += u_brightness * 0.25;
  c = (c - 0.5) * (1.0 + u_contrast) + 0.5;
  float luma = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c += u_highlights * 0.25 * smoothstep(0.5, 1.0, luma);
  c += u_shadows * 0.25 * (1.0 - smoothstep(0.0, 0.5, luma));
  luma = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c = mix(vec3(luma), c, 1.0 + u_saturation);
  if (abs(u_vibrance) > 0.005) {
    float mx = max(c.r, max(c.g, c.b));
    float mn = min(c.r, min(c.g, c.b));
    float sat = mx - mn;
    float skinProtect = 1.0 - smoothstep(0.15, 0.65, sat);
    c = mix(vec3(luma), c, 1.0 + u_vibrance * skinProtect);
  }
  c += vec3(u_warmth * 0.1 + u_tint * 0.05, -u_tint * 0.1, -u_warmth * 0.1 + u_tint * 0.05);

  if (u_hasSel > 0.5) {
    vec3 hsl = rgb2hsl(clamp(c, 0.0, 1.0));
    float satGate = smoothstep(0.05, 0.22, hsl.y);
    if (satGate > 0.0) {
      vec3 shift = vec3(0.0);
      for (int i = 0; i < 6; i++) {
        float center = float(i) / 6.0;
        float dist = abs(fract(hsl.x - center + 0.5) - 0.5) * 6.0;
        float w = max(0.0, 1.0 - dist);
        shift += u_sel[i] * w;
      }
      hsl.x = fract(hsl.x + shift.x * 0.1667 * satGate);
      hsl.y = clamp(hsl.y * (1.0 + shift.y * satGate), 0.0, 1.0);
      hsl.z = clamp(hsl.z + shift.z * 0.35 * satGate, 0.0, 1.0);
      c = hsl2rgb(hsl);
    }
  }

  // Duotone maps the adjusted luminance onto a dark-to-light ramp. Alpha is kept (src.a below).
  if (u_duotone > 0.0) c = mix(u_dark, u_light, clamp(dot(c, vec3(0.2126, 0.7152, 0.0722)), 0.0, 1.0));

  if (u_splitTone > 0.5) {
    float l = clamp(dot(c, vec3(0.2126, 0.7152, 0.0722)), 0.0, 1.0);
    float mid = clamp(0.5 - u_splitBalance * 0.35, 0.1, 0.9);
    vec3 tintSh = mix(c, c * u_splitShadow + u_splitShadow * 0.25, 0.45 * (1.0 - smoothstep(0.0, mid, l)));
    vec3 tintHi = mix(tintSh, mix(tintSh, u_splitLight, 0.35), smoothstep(mid, 1.0, l));
    c = tintHi;
  }
  if (u_sepia > 0.0) {
    vec3 sep = vec3(dot(c, vec3(0.393, 0.769, 0.189)), dot(c, vec3(0.349, 0.686, 0.168)), dot(c, vec3(0.272, 0.534, 0.131)));
    c = mix(c, clamp(sep, 0.0, 1.0), u_sepia);
  }
  if (u_posterize >= 2.0) c = floor(clamp(c, 0.0, 1.0) * (u_posterize - 1.0) + 0.5) / (u_posterize - 1.0);
  if (u_threshold >= 0.0) {
    float bw = step(u_threshold, dot(c, vec3(0.2126, 0.7152, 0.0722)));
    c = vec3(bw);
  }
  if (u_hasLevels > 0.5) {
    c = clamp((c - u_levels.x) / max(0.02, u_levels.z - u_levels.x), 0.0, 1.0);
    c = pow(c, vec3(1.0 / max(0.2, u_levels.y)));
  }
  if (abs(u_hueRotate) > 0.5) {
    vec3 h3 = rgb2hsl(clamp(c, 0.0, 1.0));
    h3.x = fract(h3.x + u_hueRotate / 360.0);
    c = hsl2rgb(h3);
  }
  if (u_invert > 0.5) c = 1.0 - clamp(c, 0.0, 1.0);
  if (u_halftone >= 4.0) {
    vec2 cell = suv * u_size / u_halftone;
    vec2 fuv = fract(cell) - 0.5;
    float lum = dot(clamp(c, 0.0, 1.0), vec3(0.2126, 0.7152, 0.0722));
    float dotMask = smoothstep(0.62 * (1.0 - lum), 0.62 * (1.0 - lum) - 0.08, length(fuv));
    c = mix(c, vec3(1.0 - dotMask * 0.92), 0.85);
  }

  if (u_vignette > 0.0) {
    // Centred on the part of the photo the frame shows, and round in that box's proportions.
    vec2 box = (u_box.zw - u_box.xy) * u_size;
    vec2 p = (uv - u_box.xy) / (u_box.zw - u_box.xy);
    float d = length((p - 0.5) * box / max(box.x, box.y)) * 1.414;
    c = mix(c, u_vignetteColor, u_vignette * smoothstep(0.35, 1.0, d));
  }
  if (u_matteLift > 0.0) {
    c = max(c, vec3(u_matteLift * 0.18));
    c = mix(c, vec3(0.12) + c * 0.88, u_matteLift * 0.45);
  }
  if (u_hasTintWash > 0.5) {
    float lum = dot(clamp(c, 0.0, 1.0), vec3(0.2126, 0.7152, 0.0722));
    c = mix(c, mix(c * u_tintWash, u_tintWash * (0.25 + 0.75 * lum), 0.55), 0.45);
  }
  if (u_radialFocus > 0.0) {
    vec2 p = (uv - u_box.xy) / max(vec2(0.001), u_box.zw - u_box.xy);
    float d = length(p - 0.5) * 1.414;
    c = mix(c, c * 0.25, u_radialFocus * smoothstep(0.28, 0.95, d));
  }
  // Grain is tied to the photo, not to pixels, so the preview and a 3x export look alike.
  if (u_grain > 0.0) c += (hash(floor(uv * u_aspect * 700.0)) - 0.5) * u_grain * 0.2;

  float alpha = src.a;
  if (u_edgeFade > 0.0) {
    vec2 p = (uv - u_box.xy) / max(vec2(0.001), u_box.zw - u_box.xy);
    float edgeD = max(abs(p.x - 0.5), abs(p.y - 0.5)) * 2.0;
    alpha *= 1.0 - smoothstep(1.0 - u_edgeFade, 1.0, edgeD);
  }
  if (u_chroma > 0.5) {
    float keyDist = distance(clamp(c, 0.0, 1.0), u_chromaColor);
    alpha *= smoothstep(u_chromaTol, u_chromaTol + max(0.01, u_chromaSoft), keyDist);
  }

  o = vec4(clamp(c, 0.0, 1.0), alpha);
}`;

interface Target {
  tex: WebGLTexture;
  fbo: WebGLFramebuffer;
}

interface Gl {
  gl: WebGL2RenderingContext;
  blur: WebGLProgram;
  uber: WebGLProgram;
  source: WebGLTexture;
  targets: Target[];
  size: { width: number; height: number };
}

function compile(gl: WebGL2RenderingContext, fragment: string): WebGLProgram {
  const program = gl.createProgram()!;
  for (const [type, text] of [
    [gl.VERTEX_SHADER, VERTEX],
    [gl.FRAGMENT_SHADER, fragment],
  ] as const) {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, text);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(`filter shader: ${gl.getShaderInfoLog(shader)}`);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(`filter program: ${gl.getProgramInfoLog(program)}`);
  return program;
}

function texture(gl: WebGL2RenderingContext): WebGLTexture {
  const tex = gl.createTexture()!;
  gl.bindTexture(gl.TEXTURE_2D, tex);
  for (const [p, v] of [
    [gl.TEXTURE_MIN_FILTER, gl.LINEAR],
    [gl.TEXTURE_MAG_FILTER, gl.LINEAR],
    [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE],
    [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
  ] as const) {
    gl.texParameteri(gl.TEXTURE_2D, p, v);
  }
  return tex;
}

const WHOLE: VisibleBox = [0, 0, 1, 1];

/** Most filtered versions kept per photo: the current one and the one before it (e.g. during a slider drag). */
const PER_SOURCE = 2;

/**
 * WebGL2 filter pipeline on its own canvas. Results are copied into small 2D canvases cached per
 * (photo, filter values, size), so an unchanged photo is never filtered twice. Survives context loss:
 * cached results stay valid, and new work resumes when the browser restores the context.
 */
export function createFilterRenderer(o: { onRestored?: () => void } = {}): { apply: FilterFn; readonly available: boolean; destroy(): void } {
  const canvas: HTMLCanvasElement | OffscreenCanvas = typeof OffscreenCanvas !== "undefined" ? new OffscreenCanvas(1, 1) : document.createElement("canvas");
  const scratch: HTMLCanvasElement | OffscreenCanvas = typeof OffscreenCanvas !== "undefined" ? new OffscreenCanvas(1, 1) : document.createElement("canvas");
  let state: Gl | null = null;
  let lost = false;
  const cache = new WeakMap<object, { key: string; out: HTMLCanvasElement | OffscreenCanvas }[]>();

  const init = (): Gl | null => {
    const gl = canvas.getContext("webgl2", { premultipliedAlpha: false, preserveDrawingBuffer: true, antialias: false, depth: false }) as WebGL2RenderingContext | null;
    if (!gl) return null;
    try {
      return { gl, blur: compile(gl, BLUR), uber: compile(gl, UBER), source: texture(gl), targets: [], size: { width: 0, height: 0 } };
    } catch {
      return null;
    }
  };
  state = init();

  const onLost = (e: Event) => {
    e.preventDefault();
    lost = true;
    state = null;
  };
  const onRestored = () => {
    lost = false;
    state = init();
    o.onRestored?.();
  };
  canvas.addEventListener("webglcontextlost", onLost);
  canvas.addEventListener("webglcontextrestored", onRestored);

  const targets = (s: Gl, width: number, height: number): Target[] => {
    if (s.size.width === width && s.size.height === height && s.targets.length) return s.targets;
    const { gl } = s;
    for (const t of s.targets) {
      gl.deleteTexture(t.tex);
      gl.deleteFramebuffer(t.fbo);
    }
    s.targets = [0, 1, 2].map(() => {
      const tex = texture(gl);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      const fbo = gl.createFramebuffer()!;
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
      return { tex, fbo };
    });
    s.size = { width, height };
    return s.targets;
  };

  const blur = (s: Gl, from: WebGLTexture, via: Target, to: Target, sigma: number) => {
    const { gl } = s;
    gl.useProgram(s.blur);
    gl.uniform1f(gl.getUniformLocation(s.blur, "u_sigma"), sigma);
    const step = gl.getUniformLocation(s.blur, "u_step");
    for (const [input, output, dir] of [
      [from, via, [1 / s.size.width, 0]],
      [via.tex, to, [0, 1 / s.size.height]],
    ] as const) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, output.fbo);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, input);
      gl.uniform2f(step, dir[0], dir[1]);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
  };

  const run = (s: Gl, source: CanvasImageSource, width: number, height: number, f: Filters, visible: VisibleBox) => {
    const { gl } = s;
    canvas.width = width;
    canvas.height = height;
    gl.viewport(0, 0, width, height);
    const [a, b, c] = targets(s, width, height) as [Target, Target, Target];

    // Scale the photo to the target size with the browser's high-quality resampling first; GL's LINEAR
    // sampling alone would shimmer when shrinking a large photo.
    scratch.width = width;
    scratch.height = height;
    const sctx = scratch.getContext("2d") as CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
    sctx.imageSmoothingQuality = "high";
    sctx.drawImage(source, 0, 0, width, height);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, s.source);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, scratch as TexImageSource);

    // Blur and sharpen radii are relative to the photo, so previews and exports match.
    const side = Math.max(width, height);
    let base: WebGLTexture = s.source;
    if (f.blur > 0) {
      blur(s, base, a, b, Math.max(0.5, f.blur * 0.012 * side));
      base = b.tex;
    }
    let soft: WebGLTexture = base;
    if (f.sharpen > 0 || (f.tiltShift?.blur ?? 0) > 0) {
      const blurStrength = Math.max(f.sharpen > 0 ? 0.0015 : 0, (f.tiltShift?.blur ?? 0) * 0.014);
      blur(s, base, a, c, Math.max(1, blurStrength * side));
      soft = c.tex;
    }

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.useProgram(s.uber);
    const u = (name: string) => gl.getUniformLocation(s.uber, name);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, base);
    gl.uniform1i(u("u_tex"), 0);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, soft);
    gl.uniform1i(u("u_soft"), 1);
    for (const k of ["sharpen", "brightness", "contrast", "saturation", "warmth", "tint", "highlights", "shadows", "vignette", "grain"] as const) {
      gl.uniform1f(u(`u_${k}`), f[k]);
    }
    gl.uniform1f(u("u_pixel"), pixelateBlock(f.pixelate ?? 0, width, height));
    const black: [number, number, number] = [0, 0, 0];
    gl.uniform1f(u("u_duotone"), f.duotone ? 1 : 0);
    gl.uniform3f(u("u_light"), ...(f.duotone ? hexToRgb(f.duotone.light) : black));
    gl.uniform3f(u("u_dark"), ...(f.duotone ? hexToRgb(f.duotone.dark) : black));
    const hasSel = !selectiveNeutral(f.selective);
    gl.uniform1f(u("u_hasSel"), hasSel ? 1 : 0);
    const selData = new Float32Array(18);
    if (hasSel && f.selective) {
      SELECTIVE_RANGES.forEach((r, i) => {
        const adj = f.selective![r];
        if (!adj) return;
        selData[i * 3] = adj.hue;
        selData[i * 3 + 1] = adj.saturation;
        selData[i * 3 + 2] = adj.lightness;
      });
    }
    gl.uniform3fv(u("u_sel"), selData);
    gl.uniform1f(u("u_chroma"), f.chromaKey ? 1 : 0);
    gl.uniform3f(u("u_chromaColor"), ...(f.chromaKey ? hexToRgb(f.chromaKey.color) : black));
    gl.uniform1f(u("u_chromaTol"), f.chromaKey?.tolerance ?? 0);
    gl.uniform1f(u("u_chromaSoft"), f.chromaKey?.softness ?? 0);
    gl.uniform1f(u("u_chromatic"), f.chromatic ?? 0);
    gl.uniform1f(u("u_posterize"), f.posterize ?? 0);
    gl.uniform1f(u("u_threshold"), f.threshold ?? -1);
    gl.uniform1f(u("u_invert"), f.invert ? 1 : 0);
    gl.uniform1f(u("u_sepia"), f.sepia ?? 0);
    gl.uniform1f(u("u_splitTone"), f.splitTone ? 1 : 0);
    gl.uniform1f(u("u_splitBalance"), f.splitTone?.balance ?? 0);
    gl.uniform3f(u("u_splitLight"), ...(f.splitTone ? hexToRgb(f.splitTone.highlights) : black));
    gl.uniform3f(u("u_splitShadow"), ...(f.splitTone ? hexToRgb(f.splitTone.shadows) : black));
    gl.uniform1f(u("u_hueRotate"), f.hueRotate ?? 0);
    gl.uniform1f(u("u_glitch"), f.glitch ?? 0);
    gl.uniform1f(u("u_halftone"), f.halftone ?? 0);
    gl.uniform1f(u("u_edgeFade"), f.edgeFade ?? 0);
    gl.uniform1f(u("u_hasLevels"), f.levels ? 1 : 0);
    gl.uniform3f(u("u_levels"), f.levels?.black ?? 0, f.levels?.gamma ?? 1, f.levels?.white ?? 1);
    gl.uniform3f(u("u_tiltShift"), f.tiltShift?.y ?? 0.5, f.tiltShift?.band ?? 0.25, f.tiltShift?.blur ?? 0);
    gl.uniform3f(u("u_vignetteColor"), ...(f.vignetteColor ? hexToRgb(f.vignetteColor) : black));
    gl.uniform1f(u("u_matteLift"), f.matteLift ?? 0);
    gl.uniform1f(u("u_vibrance"), f.vibrance ?? 0);
    gl.uniform1f(u("u_radialFocus"), f.radialFocus ?? 0);
    gl.uniform1f(u("u_hasTintWash"), f.tintWash ? 1 : 0);
    gl.uniform3f(u("u_tintWash"), ...(f.tintWash ? hexToRgb(f.tintWash) : black));
    gl.uniform2f(u("u_aspect"), width / side, height / side);
    gl.uniform2f(u("u_size"), width, height);
    gl.uniform4f(u("u_box"), ...visible);
    // Textures hold the photo top row first; the canvas's first row is GL's last, so the final pass flips.
    gl.uniform1i(u("u_flip"), 1);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };

  const apply: FilterFn = (source, width, height, f, visible = WHOLE) => {
    if (lost || !state || width < 1 || height < 1) return null;
    // Where the frame sits only matters with a vignette; leaving it out otherwise keeps panning a photo cheap.
    const box = f.vignette > 0 ? `:${visible.map((v) => v.toFixed(3)).join(",")}` : "";
    // A playing clip is the same element with a new picture each frame: key on its playback time too.
    const frame = typeof HTMLVideoElement !== "undefined" && source instanceof HTMLVideoElement ? `@${source.currentTime}` : "";
    const key = `${width}x${height}:${filterHash(f)}${box}${frame}`;
    const entries = cache.get(source as object) ?? [];
    const hit = entries.find((e) => e.key === key);
    if (hit) return hit.out;

    run(state, source, width, height, f, visible);
    // Reuse the oldest result's canvas once the per-photo limit is reached.
    const reused = entries.length >= PER_SOURCE ? entries.shift()!.out : null;
    const out = reused ?? (typeof OffscreenCanvas !== "undefined" ? new OffscreenCanvas(width, height) : Object.assign(document.createElement("canvas"), { width, height }));
    out.width = width;
    out.height = height;
    const ctx = out.getContext("2d") as CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
    ctx.drawImage(canvas, 0, 0);
    entries.push({ key, out });
    cache.set(source as object, entries);
    return out;
  };

  return {
    apply,
    get available() {
      return state !== null && !lost;
    },
    destroy() {
      canvas.removeEventListener("webglcontextlost", onLost);
      canvas.removeEventListener("webglcontextrestored", onRestored);
      state?.gl.getExtension("WEBGL_lose_context")?.loseContext();
      state = null;
    },
  };
}
