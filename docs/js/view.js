// Draws the cube on a desk: 125 domed LEDs pointing to the front, their wires and the enclosure, both from the CAD model (model.js).
// Dark LEDs, wires, enclosure and desk pick up light from the LEDs near them, as in the real one; a weak lamp from the upper left does the rest. Plain WebGL; without it a flat front view is drawn instead.
// Also the small flat pictures of icons.
(function (C) {
  'use strict';
  const LEDS = 125, STAGE = [0.035, 0.038, 0.045];
  // Engine colours are balanced for the LEDs of the cube. On a screen green and blue need a little more, except in the white part.
  // A screen shows dim blue far darker than a blue LED looks, so it is lifted here; full blue stays as it is.
  const screen = (r, g, b) => { const k = b - Math.max(r, g); if (k > 0) { const up = (Math.sqrt(b / 255) * 255 - b) * k / b; r += up * .45; g += up * .3; b += up; } const w = Math.min(r, g, b); return [r / 255, Math.min(1, (w + (g - w) * 1.25) / 255), Math.min(1, (w + (b - w) * 1.15) / 255)]; };

  // An LED as in the real cube: a round dome in front, a straight body and a flat, slightly wider rim at the back, where the legs are.
  // tail = way from the middle of the dome to the back on the screen, face = how much the LED points at the viewer (below 0: away).
  const LED_VS = `attribute vec3 at; attribute vec2 corner; attribute vec3 col; attribute vec3 near;
    uniform mat4 mvp; uniform vec2 scale; uniform float reach; varying vec2 p; varying vec2 tail; varying float face; varying vec3 c; varying vec3 n;
    void main() { vec4 a = mvp * vec4(at, 1.), b = mvp * vec4(at + vec3(0., .3125, 0.), 1.);
      tail = (b.xy / b.w - a.xy / a.w) * a.w / scale; face = clamp((b.w - a.w) / .3125, -1., 1.); p = corner * reach; c = col; n = near;
      gl_Position = a + vec4(p * scale, 0., 0.);
      if (reach > .9 && max(c.r, max(c.g, c.b)) < .004) gl_Position = vec4(2., 2., 2., 1.); }`;      // a dark LED has no halo
  const BODY_FS = `precision mediump float; varying vec2 p; varying vec2 tail; varying float face; varying vec3 c; varying vec3 n; uniform float px;
    const float R = .1206, RIM = .1427;
    float inside(float d) { return 1. - smoothstep(-px, px, d); }
    void main() { float len = length(tail); vec2 dir = len > 1e-3 ? tail / len : vec2(0., 1.);
      float along = dot(p, dir), side = abs(dot(p, vec2(-dir.y, dir.x))), flat_ = max(abs(face), .12);
      float dome = inside(length(p) - R), body = inside(max(side - R, max(-along, along - len)));
      vec2 e = vec2((along - len) / flat_, side); float q = length(e), rim = inside((q - RIM) * mix(flat_, 1., side / max(q, 1e-3)));
      if (face > 0.) body = max(body, inside((q - R) * mix(flat_, 1., side / max(q, 1e-3))));
      float a = max(max(dome, body), rim); if (a <= 0.) discard;
      float front = max(dome, body), back = face < 0. ? rim : rim * (1. - front), h = clamp(along / max(len, .04), 0., 1.) * min(1., len / .08);
      float l = max(c.r, max(c.g, c.b)), t = length(p + dir * R * .45 * min(1., len / .3125)) / R, edge = mix(min(1., mix(length(p), side, body * h) / R), q / RIM, back);
      vec3 glass = vec3(.150, .150, .156) * (1.1 - .55 * edge * edge) + n * (.8 + .3 * edge) + vec3(.075) * smoothstep(1.1, .0, length(p - vec2(-.040, .050)) / R) * front * (1. - back) + vec3(.02) * back;      // milky white plastic
      vec3 lit = c * (1.05 - .25 * h) * (1. - .2 * edge * edge) + vec3(1.) * l * l * (.62 * exp(-t * t * .9) + .13);
      lit = mix(lit, c * (face < 0. ? .85 - .2 * edge : .62), back);
      gl_FragColor = vec4(glass * (1. - .9 * smoothstep(0., .5, l)) + lit, 1.) * a * mix(.93, 1., l); }`;
  const HALO_FS = `precision mediump float; varying vec2 p; varying vec3 c; varying vec2 tail; varying vec3 n; uniform highp float reach;
    void main() { float d = length(p - tail * .3) / reach; float f = max(0., 1. - d); float g = f * f * f; gl_FragColor = vec4(c * max(c.r, max(c.g, c.b)) * (g * .29 + g * g * f * .62), 1.); }`;
  const WIRE_VS = `attribute vec3 at; attribute vec3 col; uniform mat4 mvp; varying vec3 c; void main() { c = col; gl_Position = mvp * vec4(at, 1.); }`;
  const WIRE_FS = `precision mediump float; varying vec3 c; void main() { gl_FragColor = vec4(c, 1.); }`;
  // Enclosure and desk. low = light of the lowest LEDs, all = of whole columns. Materials: box, lid, glowing hexagons, button, steel, plastic, desk.
  const BASE_VS = `attribute vec3 at; attribute vec3 normal; attribute float kind; uniform mat4 mvp; uniform float down; varying vec3 w; varying vec3 n; varying float k;
    void main() { w = at; if (abs(kind - 3.) < .5) w.z -= down; n = normal; k = kind; gl_Position = mvp * vec4(w, 1.); }`;
  const BUTTON = [-3.438, -.536, -2.21], BUTTON_R = .352, TRAVEL = .065;      // middle of its top, radius, way down
  const SPREAD = 15;                         // the pictures of the desk reach from -15 to 15
  const COMMON = `precision highp float; uniform float dot_;
    const vec2 MID = vec2(-.8125, .8695), HALF = vec2(3.964, 3.334); const float TOP = -2.359, DESK = -4.913; const vec3 LAMP = vec3(-.46, -.42, .78);
    float box(vec2 p) { vec2 q = abs(p - MID) - HALF + .4; return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - .4; }
    float hash(vec2 p) { p = fract(p * vec2(.1031, .1130)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
    float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x), mix(hash(i + vec2(0., 1.)), hash(i + 1.), f.x), f.y); }
    // Textures. dot_ = size of a dot of the picture here; what is finer than that fades away instead of flickering.
    float seen(float size) { return smoothstep(.9, 2.4, size / dot_); }
    `;
  const FLAT_VS = `attribute vec2 at; varying vec2 w; void main() { w = at * 15.; gl_Position = vec4(at, 0., 1.); }`;
  // The wood, drawn once: root of the colour, and how much of the lamp's light gets there past the box
  const WOOD_FS = COMMON + `varying vec2 w;
    vec3 wood(vec2 p) { vec2 q = vec2(p.x * .075, p.y); float bend = noise(q * vec2(1., .30) + 7.) * 2.6 + noise(q * vec2(3., 1.1)) * .30, r = fract(p.y * .85 + bend * 1.6);
      float ring = smoothstep(0., .75, r) * smoothstep(1., .72, r) * (.55 + .45 * noise(vec2(p.x * .2, p.y * 1.7))), fibre = noise(vec2(p.x * 1.4, p.y * 30. + bend * 5.)), pore = noise(vec2(p.x * 2.6, p.y * 62.)), tone = noise(p * vec2(.13, .5) + 20.);
      return mix(vec3(.300, .185, .108), vec3(.118, .066, .038), ring * .62 + fibre * .30 + tone * .22) * (1. - .34 * smoothstep(.64, .86, pore) * seen(.016)); }
    void main() { float shade = 1.; for (int i = 1; i < 5; i++) { float h = float(i) * .6; shade = min(shade, smoothstep(-.35 - h * .1, .25 + h * .3, box(w + LAMP.xy / LAMP.z * h))); }
      float touch = 1. - .75 * exp(-max(box(w), 0.) * 3.2); gl_FragColor = vec4(sqrt(wood(w)), (shade * .85 + .15) * touch); }`;
  // The light of the LEDs on the desk, a small picture for every picture of the cube
  const LIGHT_FS = COMMON + `varying vec2 w; uniform vec3 all[25];
    void main() { vec3 s = vec3(0.); for (int i = 0; i < 25; i++) { vec3 l = vec3(floor(float(i) / 5. + .01) - 2., mod(float(i), 5.) - 2., .3), d = l - vec3(w, DESK); float q = dot(d, d);
      float open = smoothstep(-.25, .55, box(mix(w, l.xy, .49))); s += all[i] * open * d.z / (q * sqrt(q)) * 1.5; } gl_FragColor = vec4(sqrt(s / 4.), 1.); }`;
  const BASE_FS = COMMON + `varying vec3 w; varying vec3 n; varying float k; uniform vec3 low[25]; uniform vec3 stage; uniform vec3 eye; uniform sampler2D woodPic; uniform sampler2D lightPic;
    // Glow PLA in mm of the CAD model: distance to the edge of the nearest hexagon and of the button, both below 0 inside, and the share of glow
    vec3 inlay() { vec2 m = vec2(58.49 - w.x * 20.32, 60.71 - w.y * 20.32); float button = length(m - vec2(128.34, 71.59)) - 5.2;
      float c = clamp(floor((149.3 - m.x) / 6.6), 0., 7.), y = 95.38 + 3.81 * mod(c, 2.); y += floor((m.y - y) / 7.62 + .5) * 7.62;
      y = clamp(y, mod(c, 2.) < .5 ? -11.4 : -15.2, c < 1. ? 95.4 : mod(c, 2.) < .5 ? 103.1 : 99.3);
      return vec3(length(vec2(m.x - 146. + 6.6 * c, m.y - y)) - 3.2 + c * .36, button, (1. - c * .14) * smoothstep(4., 6., button)); }
    // printed walls: hardly visible lines, one layer a little different from the next
    float layers(float z) { return 1. + (noise(vec2(z * 32., 3.)) - .5) * .20 * seen(.031) + (noise(vec2(z * 9., 9.)) - .5) * .09; }
    // the face that lay on the textured plate: a fine even grain
    float grain(vec2 p) { return (noise(p * 62.) - .5) * seen(.016) + (noise(p * 31. + 40.) - .5) * .6 * seen(.032); }
    void main() { vec3 N = normalize(n), E = normalize(eye - w), R = reflect(-E, N); bool desk = abs(k - 6.) < .5; float lamp = max(0., dot(N, LAMP));
      vec3 s = vec3(0.), shine = vec3(0.);
      if (desk) {
        vec2 at = w.xy / 30. + .5; vec4 plank = texture2D(woodPic, at); s = texture2D(lightPic, at).rgb; s *= s * 4.;
        vec3 c = plank.rgb * plank.rgb * (vec3(.73, .67, .60) * plank.a + s * 1.5) + s * .015;
        float far = length((w.xy - vec2(-.6, 0.)) * vec2(.8, .72)); gl_FragColor = vec4(mix(stage, c, smoothstep(11.5, 3.5, far)), 1.); return; }
      float side = 1. - abs(N.z), deep = smoothstep(TOP - .16, TOP - .02, w.z), gloss = pow(max(0., dot(R, LAMP)), 18.);
      if (deep > 0. || (k > .5 && k < 4.5)) for (int i = 0; i < 25; i++) { vec3 l = vec3(floor(float(i) / 5. + .01) - 2., mod(float(i), 5.) - 2., -2.), d = l - w; float q = dot(d, d), f = max(0., dot(N, d) / sqrt(q));
        s += low[i] * f / (.35 + q * 1.6); shine += low[i] * pow(max(0., dot(R, d) / sqrt(q)), 40.) / (1. + q * .35); }
      if (k < .5 || k > 4.5) { s *= deep; shine *= deep; }      // the lid keeps the light out of the box
      vec3 tint = vec3(.058, .060, .064), glow = vec3(0.); float polish = .5;
      float inside = 1. - smoothstep(-.12, -.06, box(w.xy));
      if (k > 6.5) {                                               // behind the openings: nothing more than colours
        polish = .15;
        if (k < 7.5) tint = vec3(.30, .15, .06); else if (k < 8.5) tint = vec3(.03, .10, .26);
        else if (k < 9.5) { tint = vec3(.40, .40, .41); polish = 1.; vec2 a = (w.xz + vec2(2.6334, 4.4606)) * 20.32;
          if (N.y > .5 && abs(a.x) < 6.) { float d = length(vec2(max(abs(a.x) - 2.9, 0.), a.y)); tint *= smoothstep(1.7, 1.55, d) * smoothstep(1.2, 1.32, d) + .03 + .35 * step(abs(a.x), 3.) * step(abs(a.y), .35); } }      // the USB-C port
        else if (k < 10.5) { tint = w.y > 4.125 ? vec3(.075) : vec3(.24); }      // slide switch: knob and plate
        else if (k < 11.5) { tint = vec3(.085); polish = 1.; vec2 a = (w.xz + vec2(w.x > -1.255 ? .8912 : 1.6196, 4.2244)) * 20.32; a = abs(vec2(a.x * .92 + a.y * .39, a.y * .92 - a.x * .39));
          if (N.y > .6) tint *= 1. - .85 * (1. - smoothstep(.22, .34, min(a.x, a.y))) * (1. - smoothstep(1.15, 1.3, max(a.x, a.y))); }
        else if (k < 12.5) { tint = vec3(.05); inside = 0.; } else if (k < 13.5) { tint = vec3(.2, .02, .02); glow = vec3(1.4, .10, .06); }
        else tint = k < 14.5 ? vec3(.45, .26, .03) : k < 15.5 ? vec3(.05, .12, .40) : vec3(.06, .25, .08);
      }
      else if (k > 4.5) { tint = vec3(.03); }
      else if (k > 3.5) { tint = vec3(.34, .34, .35); polish = 1.6; vec2 q = w.xy - MID, at = (q - sign(q) * vec2(3.6811, 3.0512)) * 20.32; float turn = q.x * .31 + q.y * .47;      // a slot, turned another way on each
        float cross_ = (1. - smoothstep(.34, .46, abs(dot(at, vec2(sin(turn), cos(turn)))))) * smoothstep(-2.31, -2.298, w.z); tint *= 1. - .88 * cross_; polish *= 1. - cross_; }
      else if (k > 1.5) { vec3 g = inlay(); float core = k > 2.5 ? smoothstep(.5, -4., g.y) * step(.5, N.z) : smoothstep(.2, -2.4, g.x); tint = vec3(.44, .47, .41); glow = mix(vec3(.045, .30, .115), vec3(.24, .47, .29), core); }      // whitish, see-through, charged
      else if (k > .5) { if (w.z < TOP - .01 && side > .5) polish = .1; else if (N.z > .5) { vec3 g = inlay(); glow = vec3(.016, .085, .030) * (exp(-max(g.x, 0.) * 1.1) * max(g.z, 0.) + exp(-max(g.y - .8, 0.) * .6)); } }
      if (k < 3.5) {                                  // printed parts
        if (k > 2.5 && N.z > .5) tint *= 1. + .07 * sin((w.x + w.y) * 170.) * seen(.018), glow *= 1. + .055 * sin((w.x + w.y) * 170.) * seen(.018);      // top of the button: straight lines
        else if (side > .5) { float l = layers(w.z); tint *= l; glow *= mix(1., l, .5); polish *= .5; }
        else { float g = grain(w.xy); tint *= 1. + g * (k > 1.5 ? .07 : .50); glow *= 1. + g * .06; polish *= .45 * (1. + g * 1.6); } }
      float down = mix(.35, 1., smoothstep(DESK, TOP, w.z));
      if (k < .5 || k > 4.5) { vec3 d = w - vec3(-3.923, 2.309, -3.614); glow += vec3(.030, .0016, .0008) / (.05 + dot(d, d)) * inside; }      // the red LED of the Nano
      vec3 c = tint * (vec3(1., .93, .84) * (lamp * 1.05 + max(N.y, 0.) * .32 + .28 * down) + s * 3.6) + glow + shine * .22 * polish + vec3(1., .94, .86) * gloss * .05 * polish;
      if (k > 11.5 && k < 12.5) c = mix(stage, c, smoothstep(11.5, 3.5, length((w.xy - vec2(-.6, 0.)) * vec2(.8, .72))));      // the cable gets lost in the dark like the desk
      gl_FragColor = vec4(c, 1.); }`;
  // Solder: a small shiny ball where a leg meets a wire
  const JOINT_VS = `attribute vec3 at; attribute vec3 col; uniform mat4 mvp; uniform float size; varying vec3 c; void main() { gl_Position = mvp * vec4(at, 1.); gl_PointSize = max(1., size / gl_Position.w); c = col * min(1., size / gl_Position.w / 2.5); }`;
  const JOINT_FS = `precision mediump float; varying vec3 c; void main() { vec2 p = gl_PointCoord * 2. - 1.; float r = dot(p, p); if (r > 1.) discard; float shine = max(0., 1. - length(p - vec2(-.35, -.4)) * 1.5); gl_FragColor = vec4(c * (1.15 - .75 * r) + c * shine * 1.6, 1.); }`;

  // How much light an LED gets from another one, by distance. Domes send most of it forward.
  const NEAR = new Float32Array(LEDS * LEDS), POS = [];
  for (let i = 0; i < LEDS; i++) POS.push([Math.floor(i / 25) - 2, Math.floor(i / 5) % 5 - 2, i % 5 - 2]);
  for (let i = 0; i < LEDS; i++) for (let j = 0; j < LEDS; j++) if (i !== j) {
    const d = [0, 1, 2].map(k => POS[i][k] - POS[j][k]), q = d[0] * d[0] + d[1] * d[1] + d[2] * d[2];
    if (q <= 6) NEAR[i * LEDS + j] = (d[1] < 0 ? 0.063 : 0.041) / q;
  }

  const bytes = t => Uint8Array.from(atob(t), c => c.charCodeAt(0)).buffer;
  const units = t => Float32Array.from(new Int16Array(bytes(t)), v => v / 2048);

  function multiply(a, b) { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k]; return o; }

  class CubeView {
    constructor(canvas) {
      this.canvas = canvas; this.home = { yaw: 0.34, pitch: 0.3 }; this.yaw = this.home.yaw; this.pitch = this.home.pitch; this.light = 1; this.sharp = 1; this.pace = 16; this.wait = 4000; this.retry = 0; this.px = new Uint8Array(375); this.dirty = true;
      this.gl = canvas.getContext('webgl', { antialias: true, alpha: false });
      if (this.gl) {
        this.setup();
        canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); this.lostContext = true; });
        canvas.addEventListener('webglcontextrestored', () => { this.lostContext = false; this.setup(); this.dirty = true; });
      }
      this.input();
      if (typeof ResizeObserver !== 'undefined') new ResizeObserver(() => { this.dirty = true; }).observe(canvas);
    }

    input() {
      const c = this.canvas; let from = null;
      c.addEventListener('pointerdown', e => { if (e.button) return; if (this.onTheButton(e)) { c.setPointerCapture(e.pointerId); return this.press(true); } from = [e.clientX, e.clientY, this.yaw, this.pitch]; c.setPointerCapture(e.pointerId); });
      c.addEventListener('pointermove', e => { if (!from && e.pointerType === 'mouse') c.style.cursor = this.pushed || this.onTheButton(e) ? 'pointer' : ''; if (from) this.look(from[2] + (e.clientX - from[0]) * 0.008, from[3] + (e.clientY - from[1]) * 0.006); });
      for (const n of ['pointerup', 'pointercancel']) c.addEventListener(n, () => { from = null; this.press(false); });
      c.addEventListener('blur', () => this.press(false)); c.addEventListener('keyup', e => { if (e.key === 'Enter' || e.key === ' ') this.press(false); });
      c.addEventListener('dblclick', e => this.onTheButton(e) || this.look(this.home.yaw, this.home.pitch));
      c.addEventListener('keydown', e => {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (!e.repeat) this.press(true); return; }
        const d = { ArrowLeft: [0.12, 0], ArrowRight: [-0.12, 0], ArrowUp: [0, 0.08], ArrowDown: [0, -0.08] }[e.key];
        if (d) this.look(this.yaw + d[0], this.pitch + d[1]); else if (e.key === 'Home') this.look(this.home.yaw, this.home.pitch); else return;
        e.preventDefault();
      });
    }
    // The button on the lid can be pressed
    press(down) { if (!!this.pushed === down) return; this.pushed = down; this.mine = performance.now() + 600; if (this.onButton) this.onButton(down); }
    // The button of the real cube goes down and up here too. moves = C.Cube's count, odd = down; none = no cube. A press made here is not shown twice.
    follow(moves) {
      const now = performance.now(), own = this.pushed || now < this.mine, n = this.moves === undefined || moves === undefined || own ? 0 : moves - this.moves & 63;
      this.moves = moves; if (!n) { if (!(now < this.busy)) this.far = !own && !!(moves & 1); return; }
      let at = Math.max(now, this.busy || 0);
      for (let i = Math.min(n, 8) - 1; i >= 0; i--, at += 90) { const down = !!(moves - i & 1); setTimeout(() => { this.far = down; }, at - now); }      // slow enough to be seen
      this.busy = at;
    }
    onTheButton(e) {
      const c = this.canvas, r = c.getBoundingClientRect(), cam = this.camera(r.width / r.height), m = cam.mvp, near = e.pointerType === 'mouse' ? 3 : 9;
      const at = z => { const p = [BUTTON[0], BUTTON[1], z], q = k => m[k] * p[0] + m[4 + k] * p[1] + m[8 + k] * p[2] + m[12 + k]; return [r.left + (q(0) / q(3) + 1) / 2 * r.width, r.top + (1 - q(1) / q(3)) / 2 * r.height, BUTTON_R * cam.scale[1] / q(3) * r.height / 2]; };
      const top = at(BUTTON[2]), foot = at(BUTTON[2] - .15), y = Math.max(top[1], Math.min(foot[1], e.clientY)), flat = Math.max(.12, Math.abs(Math.sin(this.pitch)));      // a disc seen from the side, and its wall
      return this.pitch > -.03 && Math.hypot(Math.max(0, Math.abs(e.clientX - top[0]) - near), Math.max(0, Math.abs(e.clientY - y) - near) / flat) < top[2];
    }
    look(yaw, pitch) { this.yaw = yaw; this.pitch = Math.max(-0.05, Math.min(1.2, pitch)); this.dirty = true; }

    setup() {
      const gl = this.gl;
      const program = (vs, fs) => {
        const p = gl.createProgram();
        for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
          const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
          if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(s));
          gl.attachShader(p, s);
        }
        gl.linkProgram(p);
        if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(gl.getProgramInfoLog(p));
        const out = { p, a: {}, u: {} };
        for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_ATTRIBUTES); i++) { const n = gl.getActiveAttrib(p, i).name; out.a[n] = gl.getAttribLocation(p, n); }
        for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { const n = gl.getActiveUniform(p, i).name.replace('[0]', ''); out.u[n] = gl.getUniformLocation(p, n); }
        return out;
      };
      this.body = program(LED_VS, BODY_FS); this.halo = program(LED_VS, HALO_FS); this.wire = program(WIRE_VS, WIRE_FS); this.joint = program(JOINT_VS, JOINT_FS); this.base = program(BASE_VS, BASE_FS);
      const picture = (w, h, mip) => {
        const tex = gl.createTexture(), fb = gl.createFramebuffer(); gl.bindTexture(gl.TEXTURE_2D, tex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
        for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
        gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
        return { tex, fb, w, h };
      };
      this.flatBuf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, this.flatBuf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
      const fine = Math.min(4096, gl.getParameter(gl.MAX_TEXTURE_SIZE)), wood = program(FLAT_VS, WOOD_FS);
      this.woodPic = picture(1024, fine, true); gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); this.fill(wood, this.woodPic, () => gl.uniform1f(wood.u.dot_, 2 * SPREAD / fine)); gl.deleteProgram(wood.p); gl.deleteFramebuffer(this.woodPic.fb);
      gl.bindTexture(gl.TEXTURE_2D, this.woodPic.tex); gl.generateMipmap(gl.TEXTURE_2D);
      const sharp = gl.getExtension('EXT_texture_filter_anisotropic'); if (sharp) gl.texParameteri(gl.TEXTURE_2D, sharp.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, gl.getParameter(sharp.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
      this.lamp = program(FLAT_VS, LIGHT_FS); this.lightPic = picture(128, 128); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      this.ledData = new Float32Array(LEDS * 6 * 11); this.ledBuf = gl.createBuffer();
      const M = C.MODEL, ends = units(M.wires); this.wireLed = new Uint8Array(bytes(M.wireLed));
      this.wireData = new Float32Array(ends.length * 2); this.wireBuf = gl.createBuffer();
      for (let i = 0; i < this.wireLed.length; i++) this.wireData.set(ends.subarray(i * 3, i * 3 + 3), i * 6);
      const spots = units(M.joints); this.jointLed = new Uint8Array(bytes(M.jointLed)); this.jointData = new Float32Array(spots.length * 2); this.jointBuf = gl.createBuffer();
      for (let i = 0; i < this.jointLed.length; i++) this.jointData.set(spots.subarray(i * 3, i * 3 + 3), i * 6);
      const at = units(M.at), normal = new Int8Array(bytes(M.normal)), kind = new Uint8Array(bytes(M.kind)), n = kind.length, g = 16, d = -4.913;
      const base = new Float32Array((n + 4) * 7), tri = new Uint16Array(bytes(M.triangles)), index = new Uint16Array(tri.length + 6);
      for (let i = 0; i < n; i++) { base.set(at.subarray(i * 3, i * 3 + 3), i * 7); for (let k = 0; k < 3; k++) base[i * 7 + 3 + k] = normal[i * 3 + k] / 127; base[i * 7 + 6] = kind[i]; }
      [[-g, -g], [g, -g], [g, g], [-g, g]].forEach((p, i) => base.set([...p, d, 0, 0, 1, 6], (n + i) * 7));
      index.set(tri); index.set([n, n + 1, n + 2, n, n + 2, n + 3], tri.length);
      this.baseBuf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, this.baseBuf); gl.bufferData(gl.ARRAY_BUFFER, base, gl.STATIC_DRAW);
      this.indexBuf = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.indexBuf); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, index, gl.STATIC_DRAW); this.baseCount = index.length;
      this.colors = new Float32Array(LEDS * 3); this.near = new Float32Array(LEDS * 3);
    }

    // runs a shader over a whole picture
    fill(prog, pic, set) {
      const gl = this.gl; gl.bindFramebuffer(gl.FRAMEBUFFER, pic.fb); gl.viewport(0, 0, pic.w, pic.h); gl.useProgram(prog.p); set();
      gl.bindBuffer(gl.ARRAY_BUFFER, this.flatBuf); for (let i = 0; i < 4; i++) gl.disableVertexAttribArray(i);
      gl.enableVertexAttribArray(prog.a.at); gl.vertexAttribPointer(prog.a.at, 2, gl.FLOAT, false, 0, 0); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }
    camera(aspect) {
      const cy = Math.cos(this.yaw), sy = Math.sin(this.yaw), cp = Math.cos(this.pitch), sp = Math.sin(this.pitch), far = 25, at = [-0.75, 0.6, -1.75];
      // world (x right, y back, z up) -> eye (x right, y up, z towards the viewer), looking at the middle of cube and enclosure
      const X = [cy, -sy, 0], Y = [sp * sy, sp * cy, cp], Z = [-cp * sy, -cp * cy, sp], dot = a => a[0] * at[0] + a[1] * at[1] + a[2] * at[2];
      const view = new Float32Array([X[0], Y[0], Z[0], 0, X[1], Y[1], Z[1], 0, X[2], Y[2], Z[2], 0, -dot(X), -dot(Y), -dot(Z) - far, 1]);
      const f = Math.min(4.6, 4.3 * aspect), n = 8, z = 60;
      const proj = new Float32Array([f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (z + n) / (n - z), -1, 0, 0, 2 * z * n / (n - z), 0]);
      return { mvp: multiply(proj, view), scale: [f / aspect, f], eye: at.map((v, i) => v + Z[i] * far), depth: p => p[0] * Z[0] + p[1] * Z[1] + p[2] * Z[2] };
    }

    // px: 375 bytes [x][y][z][rgb], or nothing to draw the last picture again if the view has changed
    draw(px) {
      const goal = this.pushed || this.far ? TRAVEL : 0, way = goal - (this.sunk || 0); if (way) { this.sunk = Math.abs(way) < .004 ? goal : (this.sunk || 0) + way * .35; this.dirty = true; }
      // slow graphics get fewer dots instead of fewer pictures
      const now = performance.now(), gap = now - this.last; if (px) this.last = now;
      const before = this.sharp;
      if (px && gap < 250) { this.pace += (gap - this.pace) * 0.05; if (this.pace > 22 && this.sharp > 0.4) { this.sharp *= 0.75; this.pace = 16; this.wait = Math.min(120000, this.wait * 2); this.retry = now + this.wait; }
        else if (this.sharp < 1 && this.pace < 18.5 && now > this.retry) { this.sharp = Math.min(1, this.sharp / 0.75); this.retry = now + this.wait; } }
      if (this.sharp !== before && this.onSharp) this.onSharp(this.sharp);
      if (px && !this.dirty && this.px.every((v, i) => v === px[i])) return;
      if (px) this.px.set(px); else if (!this.dirty) return;
      this.dirty = false;
      const c = this.canvas, dpr = Math.min(2, window.devicePixelRatio || 1, Math.sqrt(1.8e6 / Math.max(1, c.clientWidth * c.clientHeight))) * this.sharp, w = Math.max(1, Math.round(c.clientWidth * dpr)), h = Math.max(1, Math.round(c.clientHeight * dpr));
      if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
      if (!this.gl) return this.drawFlat(w, h);
      if (this.lostContext) return;
      const gl = this.gl, col = this.colors, near = this.near;
      for (let i = 0; i < LEDS; i++) { const s = screen(this.px[i * 3], this.px[i * 3 + 1], this.px[i * 3 + 2]); for (let k = 0; k < 3; k++) col[i * 3 + k] = s[k] * this.light; }
      near.fill(0);
      for (let j = 0; j < LEDS; j++) {
        const r = col[j * 3] ** 2, g = col[j * 3 + 1] ** 2, b = col[j * 3 + 2] ** 2;
        if (r + g + b < 0.002) continue;
        for (let i = 0; i < LEDS; i++) { const f = NEAR[i * LEDS + j]; if (f) { near[i * 3] += r * f; near[i * 3 + 1] += g * f; near[i * 3 + 2] += b * f; } }
      }
      const cam = this.camera(w / h), order = POS.map((p, i) => [cam.depth(p), i]).sort((a, b) => a[0] - b[0]);
      const d = this.ledData, corners = [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]];
      let o = 0;
      for (const [, i] of order) for (const q of corners) {
        d[o++] = POS[i][0]; d[o++] = POS[i][1]; d[o++] = POS[i][2]; d[o++] = q[0]; d[o++] = q[1];
        for (let k = 0; k < 3; k++) d[o++] = col[i * 3 + k];
        for (let k = 0; k < 3; k++) d[o++] = near[i * 3 + k];
      }
      this.jointLed.forEach((i, n) => { for (let k = 0; k < 3; k++) this.jointData[n * 6 + 3 + k] = 0.10 + near[i * 3 + k] * 0.9 + col[i * 3 + k] ** 2 * 0.3; });
      this.wireLed.forEach((i, n) => { for (let k = 0; k < 3; k++) this.wireData[n * 6 + 3 + k] = 0.09 + near[i * 3 + k] * 0.8 + col[i * 3 + k] ** 2 * 0.2; });

      const low = new Float32Array(75), all = new Float32Array(75);
      gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); this.fill(this.lamp, this.lightPic, () => gl.uniform3fv(this.lamp.u.all, all));
      gl.viewport(0, 0, w, h); gl.clearColor(...STAGE, 1);
      const use = (p, buf, data, stride, parts) => {
        gl.useProgram(p.p); gl.bindBuffer(gl.ARRAY_BUFFER, buf); if (data) gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW);
        for (let i = 0; i < 4; i++) gl.disableVertexAttribArray(i);
        for (const [n, size, at] of parts) if (p.a[n] !== undefined) { gl.enableVertexAttribArray(p.a[n]); gl.vertexAttribPointer(p.a[n], size, gl.FLOAT, false, stride * 4, at * 4); }
        gl.uniformMatrix4fv(p.u.mvp, false, cam.mvp);
      };
      gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      use(this.base, this.baseBuf, null, 7, [['at', 3, 0], ['normal', 3, 3], ['kind', 1, 6]]);
      for (let x = 0; x < 5; x++) for (let y = 0; y < 5; y++) for (let k = 0; k < 3; k++) { const i = (x * 25 + y * 5) * 3 + k; low[(x * 5 + y) * 3 + k] = col[i] ** 2 + col[i + 3] ** 2 * 0.25; for (let z = 0; z < 5; z++) all[(x * 5 + y) * 3 + k] += col[i + z * 3] ** 2; }
      gl.uniform1f(this.base.u.down, this.sunk || 0); gl.uniform3fv(this.base.u.low, low); [this.woodPic, this.lightPic].forEach((p, i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, p.tex); }); gl.uniform1i(this.base.u.woodPic, 0); gl.uniform1i(this.base.u.lightPic, 1); gl.uniform3fv(this.base.u.eye, cam.eye); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.indexBuf); gl.uniform3fv(this.base.u.stage, STAGE); gl.uniform1f(this.base.u.dot_, 50 / (h * cam.scale[1])); gl.drawElements(gl.TRIANGLES, this.baseCount, gl.UNSIGNED_SHORT, 0);
      gl.enable(gl.BLEND); gl.depthMask(false); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_COLOR);
      use(this.wire, this.wireBuf, this.wireData, 6, [['at', 3, 0], ['col', 3, 3]]);
      gl.drawArrays(gl.LINES, 0, this.wireLed.length);
      use(this.joint, this.jointBuf, this.jointData, 6, [['at', 3, 0], ['col', 3, 3]]); gl.uniform1f(this.joint.u.size, 0.062 * h * cam.scale[1] / 2);
      gl.drawArrays(gl.POINTS, 0, this.jointLed.length);
      const parts = [['at', 3, 0], ['corner', 2, 3], ['col', 3, 5], ['near', 3, 8]];
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      use(this.body, this.ledBuf, d, 11, parts); gl.uniform2fv(this.body.u.scale, cam.scale); gl.uniform1f(this.body.u.reach, 0.46); gl.uniform1f(this.body.u.px, 26 / (h * cam.scale[1]));
      gl.drawArrays(gl.TRIANGLES, 0, LEDS * 6);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_COLOR);
      use(this.halo, this.ledBuf, null, 11, parts); gl.uniform2fv(this.halo.u.scale, cam.scale); gl.uniform1f(this.halo.u.reach, 1.05);
      gl.drawArrays(gl.TRIANGLES, 0, LEDS * 6);
    }
    drawFlat(w, h) {
      const g = this.canvas.getContext('2d'); if (!g) return;
      g.fillStyle = '#090a0b'; g.fillRect(0, 0, w, h);
      const s = Math.min(w, h) * 0.8; g.translate((w - s) / 2, (h - s) / 2); paint(g, s, this.px, true); g.setTransform(1, 0, 0, 1, 0, 0);
    }
  }

  // Front view of a picture as 5 x 5 dots: the first lit LED of every row counts.
  function front(px, x, z) {
    for (let y = 0; y < 5; y++) { const i = x * 75 + y * 15 + z * 3; if (px[i] + px[i + 1] + px[i + 2] > 90) return screen(px[i], px[i + 1], px[i + 2]); }
    return null;
  }
  function paint(g, size, px, dark) {
    const u = size / 5;
    for (let x = 0; x < 5; x++) for (let z = 0; z < 5; z++) {
      const c = front(px, x, z);
      if (!c && !dark) continue;
      g.fillStyle = c ? `rgb(${c.map(v => Math.round(v * 255)).join()})` : 'rgba(255,255,255,.09)';
      g.beginPath(); g.arc((x + 0.5) * u, (4.5 - z) * u, u * (c ? 0.44 : 0.2), 0, 7); g.fill();
    }
  }
  function iconPx(data) { const v = C.icons.unpack(data), px = new Uint8Array(375); v.forEach((c, i) => px.set(C.PALETTE[c].rgb, i * 3)); return px; }
  const pictures = new Map();
  // the same into a square canvas, on the dark ground it needs to be seen
  function paintInto(c, px) { const g = c.getContext('2d'), s = c.width, m = s / 10; g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#0d0e10'; g.fillRect(0, 0, s, s); g.translate(m, m); paint(g, s - 2 * m, px, false); }
  function thumb(px, key) {
    if (key && pictures.has(key)) return pictures.get(key);
    const c = document.createElement('canvas'); c.width = c.height = 80; paintInto(c, px);
    const url = c.toDataURL(); if (key) pictures.set(key, url);
    return url;
  }
  Object.assign(C, { CubeView, iconPx, thumb, paintInto, screen });
})(globalThis.LedCube = globalThis.LedCube || {});
