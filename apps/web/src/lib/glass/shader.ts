/**
 * The glass, drawn per pixel. GLSL ES 1.00, so it runs on WebGL 1 and 2.
 *
 * The button is a rounded rectangle of clear glass with a convex bevel. Each pixel gets a surface normal from
 * the bevel's slope (flat in the middle, tilting outward toward the edge), and the light is worked out from
 * that. The body has almost no colour of its own: the page shows through it. What makes it glass is the edge:
 * it turns reflective as it tilts away (Fresnel), catches the key light at the top left and the light that
 * passed through at the bottom right, and darkens a little in between where the glass is thickest. A soft
 * shadow sits under it. The pointer adds a light while hovering, and a press sends a ripple through the
 * surface by bending the normals. Bending the page behind the button is refraction.ts's job.
 */
export const VERTEX = `
attribute vec2 a;
void main() {
  gl_Position = vec4(a, 0.0, 1.0);
}
`;

export const FRAGMENT = `
precision highp float;

uniform vec2 uRes;      // target size, device pixels
uniform float uDpr;
uniform float uPad;     // room around the button for the shadow, CSS pixels
uniform vec2 uSize;     // button size, CSS pixels
uniform float uRadius;
uniform float uDark;    // 1 in dark mode
uniform float uVariant; // 0 primary, 1 secondary, 2 danger
uniform vec2 uPointer;  // button coordinates, CSS pixels
uniform float uHover;   // 0..1
uniform float uPress;   // 0..1
uniform vec3 uRipple;   // x, y, age in seconds; age < 0 means none

float box(vec2 q, vec2 b, float r) {
  vec2 d = abs(q) - b + r;
  return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0) - r;
}

vec4 over(vec4 dst, vec4 src) {
  return src + dst * (1.0 - src.a);
}

void main() {
  // Button coordinates: origin at its top-left corner, y down, CSS pixels.
  vec2 p = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y) / uDpr - uPad;
  vec2 hs = uSize * 0.5;
  vec2 q = p - hs;
  float r = min(uRadius, min(hs.x, hs.y));
  float d = box(q, hs, r);
  float cover = clamp(0.5 - d * uDpr, 0.0, 1.0);

  // Shadow: closer and tighter while pressed.
  float lift = 1.0 - uPress;
  float sd = box(q - vec2(0.0, 1.0 + 2.0 * lift), hs, r);
  float blur = 5.0 + 9.0 * lift;
  float shadowA = (1.0 - smoothstep(-blur * 0.4, blur, sd)) * mix(0.085, 0.45, uDark) * (0.6 + 0.4 * lift);

  // The bevel: height 1 - (1 - t)^3 across its width, so the slope is steepest at the edge.
  float depth = -d;
  float bw = max(r * 0.9, 4.0);
  float t = clamp(depth / bw, 0.0, 1.0);
  float slope = 3.0 * (1.0 - t) * (1.0 - t);
  float e = 0.5;
  vec2 g = vec2(box(q + vec2(e, 0.0), hs, r) - box(q - vec2(e, 0.0), hs, r), box(q + vec2(0.0, e), hs, r) - box(q - vec2(0.0, e), hs, r));
  vec2 outward = length(g) > 0.0001 ? normalize(g) : vec2(0.0);
  vec2 tilt = outward * slope * 0.55;

  // A press ripples out from where it landed.
  float glint = 0.0;
  if (uRipple.z >= 0.0) {
    vec2 rv = p - uRipple.xy;
    float rl = length(rv);
    float x = rl - uRipple.z * 240.0;
    float wave = exp(-x * x / 140.0) * exp(-uRipple.z * 4.5);
    tilt += (rl > 0.001 ? rv / rl : vec2(0.0)) * sin(x * 0.32) * wave * 0.6;
    glint = wave * 0.22;
  }
  vec3 n = normalize(vec3(tilt, 1.0));

  vec2 keyDir = normalize(vec2(-0.45, -0.8));
  vec3 L = normalize(vec3(keyDir, 0.7));
  vec3 H = normalize(L + vec3(0.0, 0.0, 1.0));
  float spec = pow(max(dot(n, H), 0.0), 80.0);
  float fres = pow(1.0 - n.z, 1.3);
  float facing = dot(n.xy, keyDir) / max(length(n.xy), 0.0001);
  // Clear glass lights both ends of the key light's path: where it enters (top left) and where it leaves.
  float enter = max(facing, 0.0);
  float leave = max(-facing, 0.0);

  // Light entering the top gathers along the bottom inner edge.
  float caustic = (1.0 - smoothstep(0.0, bw * 1.4, depth)) * smoothstep(-hs.y * 0.2, hs.y, q.y);
  // A faint sheen over the top half, as a curved surface reflects the sky.
  float sheen = (1.0 - smoothstep(0.0, uSize.y * 0.62, p.y)) * smoothstep(0.0, bw * 0.6, depth);

  float pointer = 0.0;
  if (uHover > 0.0) {
    vec2 pv = uPointer - p;
    float pd = length(pv);
    float face = pd > 0.001 ? max(dot(n.xy, pv / pd), 0.0) / max(length(n.xy), 0.0001) * fres : 0.0;
    pointer = (exp(-pd * pd / 5000.0) * 0.06 + face * exp(-pd / 90.0) * 0.6) * uHover;
  }

  // The outermost pixel, and a hairline just inside it that catches the light.
  float line = 1.0 - smoothstep(0.0, 1.1, depth);
  float inner = smoothstep(0.4, 1.2, depth) * (1.0 - smoothstep(1.2, 2.4, depth));

  // Primary is the same glass, a little thicker: a stronger edge says it's the main action.
  float k = uVariant < 0.5 ? 1.3 : 1.0;

  // Body: barely there. A breath of white so the glass reads as a surface; danger carries a faint red.
  vec3 body = uVariant > 1.5 ? vec3(0.9, 0.22, 0.24) : vec3(1.0);
  float bodyA = uVariant > 1.5 ? mix(0.13, 0.2, uDark) : mix(0.1, 0.035, uDark) * k;
  bodyA += 0.05 * uHover + 0.04 * uPress;

  // Shade: thickness and the far side of the bevel. Shows on a light page, where white light can't.
  float shade = fres * (0.07 + 0.16 * leave) * mix(1.0, 0.45, uDark) * k + line * mix(0.16, 0.0, uDark) * k;
  shade *= 1.0 - 0.3 * uPress;

  // Light: the rim at both ends, the specular, the caustic, the sheen. Shows on a dark page and over photos.
  float hi = fres * (enter * 0.75 + leave * 0.35) * k + spec * 0.9 + caustic * 0.22 * k + sheen * mix(0.1, 0.07, uDark) + inner * enter * 0.8 + pointer + glint;
  hi += line * mix(0.0, 0.32, uDark) * k;
  hi *= 1.0 - 0.3 * uPress;

  vec4 glass = vec4(body * bodyA, bodyA);
  glass = over(glass, vec4(0.0, 0.0, 0.0, clamp(shade, 0.0, 1.0)));
  float lit = clamp(hi, 0.0, 1.0);
  glass = over(glass, vec4(vec3(lit), lit));
  glass *= cover;

  vec4 shadow = vec4(0.0, 0.0, 0.0, shadowA * (1.0 - cover));
  gl_FragColor = over(shadow, glass);
}
`;
