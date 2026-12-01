// Grainy gradient background, ported from noiseandgradient.com's shader (classic mode).
// Colors are shuffled into vertical stripes in a tiny texture; the shader samples that
// texture on a rotated, warped grid, blends the samples smoothly, offsets the sample
// points by "chaos", and adds per-pixel grain. Seeded so every visit looks the same.

export const EDGE = "#0f2a1b"; // must match html background in style.css
export const PALETTE = ["#1ed760", "#1db954", "#0d5c2b", "#121212", "#2a2a2a"]; // Spotify greens, black, charcoal

const FRAG = `
precision highp float;
#define PI 3.14159265359
uniform sampler2D tex0;
uniform vec2 u_resolution;
uniform float randomIndex;
uniform float sensibleSquares;
uniform float grainIndex;
uniform float chaosFactor;
uniform vec3 edgeColor;
uniform float edgePx;
highp float rand(vec2 co) {
  highp float dt = dot(co.xy, vec2(12.9898, 78.183));
  return fract(sin(mod(dt, 3.14)) * 43758.5453);
}
highp vec2 random2Alt(vec2 p) { return vec2(rand(p + vec2(1. + floor(randomIndex * 30.), 1.)), rand(p)); }
vec4 randomColor(vec2 st_i) { return texture2D(tex0, random2Alt(st_i)); }
mat2 rotate2d(float a) { return mat2(cos(a), -sin(a), sin(a), cos(a)); }
vec4 whatColor(vec2 st) {
  st *= sensibleSquares;
  st *= rotate2d(randomIndex * 15. * PI);
  vec2 c = floor(st);
  vec4 c1 = randomColor(c), c2 = randomColor(c + vec2(1., 0.)), c3 = randomColor(c + vec2(0., 1.)), c4 = randomColor(c + vec2(1., 1.));
  vec2 u = smoothstep(0., 1., fract(st));
  return mix(mix(c1, c2, u.x), mix(c3, c4, u.x), u.y);
}
vec2 warp(vec2 st) {
  vec2 a = st + vec2(randomIndex, 1.);
  a.x += a.x * sin(a.x + PI / 2.);
  a.y += a.y * sin(a.y);
  return a;
}
void main() {
  vec2 st = gl_FragCoord.xy / u_resolution.xy;
  // grain per device pixel (not per fraction of the canvas), so it survives tall canvases
  float grain = (rand(gl_FragCoord.xy * rotate2d(randomIndex * 5. * PI) * 0.731) - 0.5) * grainIndex;
  vec2 w = warp(st);
  vec2 offset = random2Alt(w) - 0.5;
  vec4 col = whatColor(w + offset * chaosFactor);
  // Fade to one flat color at the top and bottom edges. iPhone Safari paints its status bar and the
  // strip under its toolbar in the page's CSS background color (the same color), so there's no seam.
  // The grain fades out too: Safari's bars are flat, so a grainy edge would still show a seam.
  // Near the edge the colors are also softened (blended toward a blurred, low-detail sample) before
  // reaching the flat color, so there's no visible band.
  float edge = min(gl_FragCoord.y, u_resolution.y - gl_FragCoord.y);
  float k = edge / edgePx;
  float t = clamp(k, 0., 1.);
  t = t * t * t * (t * (t * 6. - 15.) + 10.); // smootherstep: no visible start or end of the fade
  vec2 px = 40. / u_resolution.xy;
  vec3 soft = (whatColor(warp(st + vec2(px.x, 0.))).rgb + whatColor(warp(st - vec2(px.x, 0.))).rgb
             + whatColor(warp(st + vec2(0., px.y))).rgb + whatColor(warp(st - vec2(0., px.y))).rgb) * .25;
  vec3 base = mix(soft, col.rgb, smoothstep(0., 1.6, k)); // sharp detail returns only well inside the page
  vec3 rgb = mix(edgeColor, base, t);
  gl_FragColor = vec4(rgb + grain * t, 1.0);
}`;
const VERT = `attribute vec2 p; void main() { gl_Position = vec4(p, 0., 1.); }`;

function mulberry32(a) {
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));

export function paintGradient(canvas, { colors = PALETTE, chaos = 0.4, grain = 0.35, seed = 7 } = {}) {
  const gl = canvas.getContext("webgl", { preserveDrawingBuffer: true, antialias: false });
  if (!gl) return false;
  const rnd = mulberry32(seed);
  const order = colors.map((c) => [rnd(), c]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
  const randomIndex = -0.1 + rnd() * 0.2;

  const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
  const prog = gl.createProgram();
  gl.attachShader(prog, sh(gl.VERTEX_SHADER, VERT));
  gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FRAG));
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return false;
  gl.useProgram(prog);

  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(prog, "p");
  gl.enableVertexAttribArray(loc);
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

  // stripes texture: one pixel per color, nearest filtering = hard stripes like the original
  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, order.length, 1, 0, gl.RGB, gl.UNSIGNED_BYTE, new Uint8Array(order.flatMap(hex)));
  for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);

  const u = (n) => gl.getUniformLocation(prog, n);
  gl.uniform1i(u("tex0"), 0);
  gl.uniform1f(u("randomIndex"), randomIndex);
  gl.uniform1f(u("sensibleSquares"), (Math.sqrt(colors.length) / 3.5) * (1 + Math.abs(randomIndex)));
  gl.uniform1f(u("grainIndex"), grain / 2.5);
  gl.uniform1f(u("chaosFactor"), chaos / 2);
  gl.uniform3f(u("edgeColor"), ...hex(EDGE).map((v) => v / 255));

  const draw = () => {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.round(canvas.clientWidth * dpr), h = Math.round(canvas.clientHeight * dpr);
    if (!w || !h) return;
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    gl.viewport(0, 0, w, h);
    gl.uniform2f(u("u_resolution"), w, h);
    gl.uniform1f(u("edgePx"), 230 * dpr);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };

  draw();
  requestAnimationFrame(() => canvas.classList.add("on")); // fade in after the first frame is drawn
  let t, lastH = document.body.scrollHeight; // the first paint already used this height; only redraw on real changes
  const later = () => { clearTimeout(t); t = setTimeout(draw, 150); };
  window.addEventListener("resize", later);
  // page height changes when sections open or the state changes
  new ResizeObserver(() => { const h = document.body.scrollHeight; if (Math.abs(h - lastH) > 40) { lastH = h; later(); } }).observe(document.body);
  return true;
}
