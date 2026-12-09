import { FRAGMENT, VERTEX } from "./shader";

export type GlassVariant = "primary" | "secondary" | "danger";

export interface GlassFrame {
  /** Button size in CSS pixels; the target canvas is this plus `pad` on every side, times `dpr`. */
  width: number;
  height: number;
  pad: number;
  dpr: number;
  radius: number;
  dark: boolean;
  variant: GlassVariant;
  pointer: { x: number; y: number };
  hover: number;
  press: number;
  /** Where a press landed and how long ago, in seconds; null when nothing is rippling. */
  ripple: { x: number; y: number; age: number } | null;
}

const VARIANT = { primary: 0, secondary: 1, danger: 2 } as const;
const UNIFORMS = ["uRes", "uDpr", "uPad", "uSize", "uRadius", "uDark", "uVariant", "uPointer", "uHover", "uPress", "uRipple"] as const;

type Gl = WebGLRenderingContext | WebGL2RenderingContext;

interface Renderer {
  canvas: HTMLCanvasElement;
  gl: Gl;
  at: Record<(typeof UNIFORMS)[number], WebGLUniformLocation | null>;
}

/** undefined: not tried yet. null: this browser can't (no WebGL, a failed compile, or the context was lost). */
let renderer: Renderer | null | undefined;
const lost = new Set<() => void>();

function compile(gl: Gl, type: number, source: string): WebGLShader | null {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  return gl.getShaderParameter(shader, gl.COMPILE_STATUS) ? shader : null;
}

function create(): Renderer | null {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  const options = { alpha: true, premultipliedAlpha: true, antialias: false, preserveDrawingBuffer: true };
  const gl = (canvas.getContext("webgl2", options) ?? canvas.getContext("webgl", options)) as Gl | null;
  if (!gl) return null;
  const vs = compile(gl, gl.VERTEX_SHADER, VERTEX);
  const fs = compile(gl, gl.FRAGMENT_SHADER, FRAGMENT);
  const program = gl.createProgram();
  if (!vs || !fs || !program) return null;
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  gl.useProgram(program);

  // One triangle that covers the viewport.
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const a = gl.getAttribLocation(program, "a");
  gl.enableVertexAttribArray(a);
  gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);

  canvas.addEventListener("webglcontextlost", (e) => {
    e.preventDefault();
    renderer = null;
    for (const fn of lost) fn();
  });
  const at = Object.fromEntries(UNIFORMS.map((u) => [u, gl.getUniformLocation(program, u)])) as Renderer["at"];
  return { canvas, gl, at };
}

/** True when buttons can be drawn with WebGL in this browser. Sets the renderer up on first call. */
export function glassAvailable(): boolean {
  if (renderer === undefined) renderer = create();
  return renderer !== null;
}

/** Called once if the WebGL context is lost, so buttons can fall back to their CSS glass. */
export function onGlassLost(fn: () => void): () => void {
  lost.add(fn);
  return () => lost.delete(fn);
}

/** Draws one frame of a button's glass into its own 2D canvas. False if WebGL isn't available. */
export function drawGlass(target: CanvasRenderingContext2D, f: GlassFrame): boolean {
  if (!glassAvailable() || !renderer) return false;
  const { canvas, gl, at } = renderer;
  const w = target.canvas.width;
  const h = target.canvas.height;
  if (w === 0 || h === 0) return true;
  // The shared canvas only grows, so drawing buttons of different sizes doesn't reallocate it each time.
  if (canvas.width < w) canvas.width = w;
  if (canvas.height < h) canvas.height = h;
  gl.viewport(0, 0, w, h);
  gl.clearColor(0, 0, 0, 0);
  gl.clear(gl.COLOR_BUFFER_BIT);
  gl.uniform2f(at.uRes, w, h);
  gl.uniform1f(at.uDpr, f.dpr);
  gl.uniform1f(at.uPad, f.pad);
  gl.uniform2f(at.uSize, f.width, f.height);
  gl.uniform1f(at.uRadius, f.radius);
  gl.uniform1f(at.uDark, f.dark ? 1 : 0);
  gl.uniform1f(at.uVariant, VARIANT[f.variant]);
  gl.uniform2f(at.uPointer, f.pointer.x, f.pointer.y);
  gl.uniform1f(at.uHover, f.hover);
  gl.uniform1f(at.uPress, f.press);
  gl.uniform3f(at.uRipple, f.ripple?.x ?? 0, f.ripple?.y ?? 0, f.ripple ? f.ripple.age : -1);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  target.clearRect(0, 0, w, h);
  // The viewport is the shared canvas's bottom-left corner; drawImage counts from the top.
  target.drawImage(canvas, 0, canvas.height - h, w, h, 0, 0, w, h);
  return true;
}
