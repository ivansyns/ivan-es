/* statue-sand.js — the marble bust as fine sand, with the Aromazla mark left in it.
 *
 * Sand stands only where light falls; shadow is simply its absence. Over the shapes of the mark it stands thinner,
 * so the mark is IN the marble and never laid on it. Chosen by Ivan on 2026-12-25 (_qa/two-layers.html, logo behind,
 * at its faintest). The light is worked out beforehand in assets/statue-light.webp (_qa/make-statue-light.mjs):
 * 0 is outside the bust, 30 its deepest shadow, 255 full light.
 *
 * Its place, its slide and its fade are the photograph's own (#heroStatue). Without WebGL2, or if the browser loses
 * its graphics, the photograph is shown. Movement after Canvas UI's Particle Object (MIT). */
let tries = 0;
const again = () => { if (tries++ < 3) setTimeout(() => statue().catch(again), 900); };
async function statue() {
  const bust = document.getElementById('heroStatue'), lightImage = document.getElementById('heroLight');
  if (!bust || !lightImage) return;
  const quiet = matchMedia('(prefers-reduced-motion: reduce)').matches, small = innerWidth < 1024;
  const cv = document.createElement('canvas'), gl = cv.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false });
  if (!gl || gl.isContextLost()) throw new Error('no graphics');
  await lightImage.decode();

  // ── where the grains stand ──
  const h = 1300, w = 1011, n = w * h, PAD = 0.07;
  const c = Object.assign(document.createElement('canvas'), { width: w, height: h }).getContext('2d', { willReadFrequently: true });
  c.drawImage(lightImage, 0, 0, w, h);
  const { data } = c.getImageData(0, 0, w, h);
  let area = 0; for (let i = 0; i < n; i++) if (data[i * 4] > 14) area++;
  const cell = Math.sqrt(area / (small ? 170000 : 400000)), grains = [];                    // at most one grain in each small cell, anywhere in it: even, without rows
  for (let y = 0; y < h; y += cell) for (let x = 0; x < w; x += cell) {
    const X = x + (0.1 + Math.random() * 0.8) * cell, Y = y + (0.1 + Math.random() * 0.8) * cell, v = data[(Math.min(h - 1, Y | 0) * w + Math.min(w - 1, X | 0)) * 4];
    if (v <= 14) continue;
    const L = Math.max(0, (v - 30) / 225), turn = (Math.round(x / cell) * 0.754877666 + Math.round(y / cell) * 0.569840291 + Math.random() * 0.12) % 1;      // spread evenly, so the sand has no clumps
    if (turn < Math.max(0.05, L ** 1.25 * 1.04)) grains.push((w / 2 - X) / h, (h / 2 - Y) / h, Math.random(), L);                                            // mirrored, like the photograph
  }
  const home = new Float32Array(grains), count = home.length / 4, start = new Float32Array(count * 4);
  for (let k = 0; k < count; k++) { const a = Math.random() * 6.283, r = Math.random() * 0.07; start[k * 4] = home[k * 4] + Math.cos(a) * r; start[k * 4 + 1] = home[k * 4 + 1] + Math.sin(a) * r; }

  // ── the graphics card moves and draws them ──
  const VERT = `#version 300 es
  precision highp float;
  in vec2 aPos; in vec2 aVel; in vec4 aHome;               // home: x, y, chance, light
  uniform float uTime, uStill, uPull, uDt, uPx, uReach; uniform vec2 uScale, uLean; uniform vec3 uHand;
  out vec2 vPos; out vec2 vVel; out vec3 vColor;
  void main() {
    float s = aHome.z, t = uTime + s * 40.0;
    vec2 home = aHome.xy + (0.0006 * vec2(sin(t * 1.1), cos(t * 0.9 + s * 23.0)) - 0.00105 * vec2(sin(uTime * 0.43), cos(uTime * 0.34))) * (1.0 - uStill) - uLean;
    vec2 v = aVel, p = aPos, away = p - uHand.xy; float d = length(away);
    if (d < uReach) { float f = 1.0 - d / uReach; vec2 k = away / max(d, 1e-4); v += (k + vec2(-k.y, k.x) * 0.7) * f * f * uDt * uHand.z; }
    v = (v + (home - p) * 26.0 * uPull * (0.75 + 0.5 * fract(s * 7.13)) * uDt) * exp(-6.4 * uDt);
    p = uStill > 0.5 ? home : p + v * uDt;
    vPos = p; vVel = v; vColor = vec3(0.86, 0.80, 0.72) * (0.4 + 0.66 * aHome.w);
    gl_Position = vec4(p * uScale, 0.0, 1.0);
    gl_PointSize = max(1.7, uPx * (0.8 + 0.45 * fract(s * 13.7)));
  }`;
  const FRAG = `#version 300 es
  precision mediump float; in vec3 vColor; out vec4 o;
  void main() { vec2 c = gl_PointCoord - 0.5; float a = 1.0 - smoothstep(0.1, 0.25, dot(c, c)); if (a < 0.02) discard; o = vec4(vColor * a, a); }`;
  const program = gl.createProgram();
  for (const [kind, text] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]]) { const s = gl.createShader(kind); gl.shaderSource(s, text); gl.compileShader(s); gl.attachShader(program, s); }
  gl.transformFeedbackVaryings(program, ['vPos', 'vVel'], gl.INTERLEAVED_ATTRIBS);
  ['aPos', 'aVel', 'aHome'].forEach((name, i) => gl.bindAttribLocation(program, i, name));
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error('no program');
  const u = Object.fromEntries(['uTime', 'uStill', 'uPull', 'uDt', 'uPx', 'uReach', 'uScale', 'uLean', 'uHand'].map((name) => [name, gl.getUniformLocation(program, name)]));
  const feedback = gl.createTransformFeedback();
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.useProgram(program);
  const fill = (list, use) => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, list, use); return b; };
  const homes = fill(home, gl.STATIC_DRAW), state = [0, 1].map(() => fill(start, gl.DYNAMIC_COPY));
  const read = (b, i, size, stride, from) => { gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, size, gl.FLOAT, false, stride, from); };
  const vaos = state.map((b) => { const a = gl.createVertexArray(); gl.bindVertexArray(a); read(b, 0, 2, 16, 0); read(b, 1, 2, 16, 8); read(homes, 2, 4, 0, 0); return a; });
  gl.bindVertexArray(null); gl.bindBuffer(gl.ARRAY_BUFFER, null);

  // ── on the page ──
  let lost = false, box = null, last = 0, time = 40, near = -1e9, moved = -1e9, seen = true, running = false, first = performance.now(), shown = 0, turn = 0, lean = [0, 0];
  cv.className = 'statue-sand'; cv.setAttribute('aria-hidden', 'true'); bust.after(cv); bust.style.visibility = 'hidden';
  cv.addEventListener('webglcontextlost', () => { if (lost) return; lost = true; cv.remove(); bust.style.visibility = ''; again(); });
  const hand = { x: 9, y: 9, speed: 0, at: 0, burst: 0, finger: false, until: 0 }, clamp = (a, v, b) => Math.max(a, Math.min(b, v));
  function lay() {
    const r = bust.getBoundingClientRect(); if (!r.width) return false;
    const host = (cv.offsetParent || bust.parentNode).getBoundingClientRect(), pad = Math.round(r.height * PAD), dpr = devicePixelRatio || 1, fine = Math.max(dpr, Math.min(dpr * 1.5, 2.25));      // finer than the screen: no grain shows steps
    const W = Math.round(r.width) + pad * 2, H = Math.round(r.height) + pad * 2, was = box;
    box = { x: r.left + r.width / 2, y: r.top + r.height / 2, h: r.height, W, H, fine, left: r.left - pad - host.left, top: r.top - pad - host.top };
    if (was?.W !== W || was?.H !== H || was?.fine !== fine) { cv.width = Math.round(W * fine); cv.height = Math.round(H * fine); cv.style.width = W + 'px'; cv.style.height = H + 'px'; }
    if (was?.left !== box.left) cv.style.left = box.left + 'px';
    if (was?.top !== box.top) cv.style.top = box.top + 'px';
    const o = getComputedStyle(bust).opacity; if (cv.style.opacity !== o) cv.style.opacity = o;
    if (!shown && o > 0.03) shown = performance.now();
    return true;
  }
  function frame(now) {
    if (lost) return;
    if (!seen || document.hidden) { running = false; last = 0; return; }
    const wait = now - near < 2500 || now - first < 6500 ? 0 : now - moved < 1500 ? 30 : 48;      // full speed only while it gathers or is touched; twenty times a second at rest
    if (now - last < wait) { requestAnimationFrame(frame); return; }
    const dt = last ? Math.min((now - last) / 1000, 1 / 20) : 1 / 60;
    last = now; if (!quiet) time += dt; hand.speed *= Math.exp(-3 * dt); hand.burst *= Math.exp(-7 * dt);
    if (hand.finger && !hand.down && now > hand.until) { hand.x = hand.y = 9; hand.finger = false; }
    if (lay()) {
      const to = hand.x < 5 ? [clamp(-1, hand.x, 1.6) * 0.0036, clamp(-0.6, hand.y, 0.6) * 0.0042] : [0, 0]; lean = lean.map((v, i) => v + (to[i] - v) * Math.min(1, dt * 2.4));
      gl.viewport(0, 0, cv.width, cv.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniform1f(u.uTime, time); gl.uniform1f(u.uStill, quiet ? 1 : 0); gl.uniform2f(u.uScale, 2 * box.h / box.W, 2 * box.h / box.H); gl.uniform2f(u.uLean, ...lean);
      gl.uniform1f(u.uPull, Math.min(1, 0.004 + ((shown ? now - shown : 0) / 3200) ** 2)); gl.uniform1f(u.uDt, shown ? dt : 0);
      gl.uniform1f(u.uPx, 1.95 * box.h / h * box.fine * (small ? 1.25 : 1)); gl.uniform1f(u.uReach, hand.finger ? 0.15 : 0.12); gl.uniform3f(u.uHand, hand.x, hand.y, 2.2 + 7 * Math.min(1, hand.speed) + 8 * hand.burst);
      gl.bindVertexArray(vaos[turn]); gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, feedback); gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, 0, state[1 - turn]);
      gl.beginTransformFeedback(gl.POINTS); gl.drawArrays(gl.POINTS, 0, count); gl.endTransformFeedback();
      gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, 0, null); gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, null); gl.bindVertexArray(null);
      turn = 1 - turn;
    }
    if (quiet && now - first > 6000) { running = false; return; }                            // less motion asked for: drawn once, then still
    requestAnimationFrame(frame);
  }
  const go = () => { if (!running && !lost && seen && !document.hidden) { running = true; last = 0; if (quiet) first = performance.now(); requestAnimationFrame(frame); } };
  new IntersectionObserver(([e]) => { seen = e.isIntersecting; go(); }).observe(cv);
  document.addEventListener('visibilitychange', go); addEventListener('resize', go);
  if (!quiet) {
    const follow = (cx, cy, at) => {
      const x = (cx - box.x) / box.h, y = -(cy - box.y) / box.h, dt = Math.max(8, at - hand.at);
      hand.speed = Math.min(1, hand.speed + Math.hypot(x - hand.x, y - hand.y) / dt * 90); hand.x = x; hand.y = y; hand.at = at; moved = performance.now();
      if (Math.abs(x) < 0.5 && Math.abs(y) < 0.62) near = moved;
    };
    addEventListener('pointermove', (e) => { if (box && e.pointerType !== 'touch') follow(e.clientX, e.clientY, e.timeStamp); }, { passive: true });
    document.documentElement.addEventListener('pointerleave', () => { if (!hand.finger) hand.x = hand.y = 9; });
    // A finger: the same round opening as the mouse. It opens where the finger lands, follows it while it stays and closes after it.
    // Touch events, not pointer events: the browser stops sending those the moment the page begins to scroll. Scrolling is never held back;
    // a sideways drag belongs to the sand (touch-action: pan-y on the hero, in index.html).
    addEventListener('touchstart', (e) => {
      if (!box || e.touches.length > 1) return;
      lay(); const t = e.touches[0], x = (t.clientX - box.x) / box.h, y = -(t.clientY - box.y) / box.h; if (Math.abs(x) > 0.5 || Math.abs(y) > 0.6) return;
      Object.assign(hand, { x, y, at: e.timeStamp, burst: 1, speed: 0, finger: true, down: true }); near = moved = performance.now(); go();
    }, { passive: true });
    addEventListener('touchmove', (e) => { if (hand.down) { lay(); follow(e.touches[0].clientX, e.touches[0].clientY, e.timeStamp); near = moved; } }, { passive: true });
    for (const over of ['touchend', 'touchcancel']) addEventListener(over, () => { if (hand.down) { hand.down = false; hand.until = performance.now() + 220; near = performance.now(); } }, { passive: true });
  }
  go();
}
statue().catch(again);
