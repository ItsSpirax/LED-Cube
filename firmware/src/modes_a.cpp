// DNA helix, voxel swap, fireworks, snake, pipes, wave, folding panels
#include "modes.h"


// ---------------- DNA ----------------
// Two strands half a turn apart, 45 degrees per layer, with dim rungs. A soft light runs up the strands.
void modeDna(uint32_t t, bool) {
  clearAll();
  uint16_t turn0 = t * 16;                                   // 4.1 s per turn
  uint8_t k = 128 - cos8((uint16_t)(t * 3) >> 8);            // colours sway: blue and pink, green and violet
  Rgb ca = mix({0, 130, 255}, {0, 255, 90}, k), cb = mix({255, 0, 90}, {190, 0, 255}, k);
  for (uint8_t z = 0; z < N; z++) {
    uint16_t a = turn0 + z * 8192U;
    int16_t c = cos16(a), s = sin16(a), h = z << 8;
    if (!(z & 1)) {
      splat(512 + c, 512 + s, h, ca, 90);
      splat(512 - c, 512 - s, h, cb, 90);
      splat(512, 512, h, {255, 150, 0}, 120);
    }
    uint8_t v = 215 + (sin8((uint8_t)((uint16_t)(t * 36) >> 8) - z * 40) * 5 >> 4);
    dot(512 + c * 2, 512 + s * 2, h, dim(ca, v), 26);
    dot(512 - c * 2, 512 - s * 2, h, dim(cb, v), 26);
  }
}

// ---------------- voxel swap ----------------
// A face of 25 lights comes apart, they fly one by one through the cube and build another face.
static const uint8_t SWAP_ORDER[4] PROGMEM = {1, 6, 7, 1};    // step through the 25 lights: rows, diagonals, scattered
#define SWAP_GAP 6                                            // frames between two departures
#define SWAP_FLY 44
#define SWAP_HOLD 24
struct SwapS { Rgb a, b; uint8_t ink, from, to, step, frame; };
// face: bits 0-1 axis, bit 2 far side, bits 3-5 how the 25 lights lie on it
static P3 swapPlace(uint8_t face, uint8_t i, uint8_t j) {
  if (face & 8) i = 4 - i;
  if (face & 16) j = 4 - j;
  if (face & 32) { uint8_t k = i; i = j; j = k; }
  int16_t a = i << 8, b = j << 8, w = face & 4 ? 1024 : 0;
  uint8_t ax = face & 3;
  if (ax == 0) return {w, a, b};
  if (ax == 1) return {a, w, b};
  return {a, b, w};
}
static void swapNext(SwapS &s) {
  s.from = s.to; s.a = s.b; s.b = fresh(s.ink);
  do s.to = rnd8() & 63; while ((s.to & 3) == 3 || (s.to & 7) == (s.from & 7));
  s.step = pgm_read_byte(&SWAP_ORDER[rnd(4)]); s.frame = 0;
}
void modeSwap(uint32_t, bool first) {
  SwapS &s = state<SwapS>();
  if (first) { s.to = 1; s.b = fresh(s.ink); swapNext(s); s.step = 1; }
  fadeAll(190);
  uint8_t o = 0;
  for (uint8_t i = 0; i < N; i++)
    for (uint8_t j = 0; j < N; j++) {
      int16_t f = (int16_t)s.frame - SWAP_HOLD - o * SWAP_GAP;
      o += s.step; if (o >= 25) o -= 25;
      if (f <= 0) { P3 p = swapPlace(s.from, i, j); maxV(p.x >> 8, p.y >> 8, p.z >> 8, s.a); continue; }
      if (f >= SWAP_FLY) { P3 p = swapPlace(s.to, i, j); maxV(p.x >> 8, p.y >> 8, p.z >> 8, s.b); continue; }
      uint8_t u = (uint16_t)f * 255 / SWAP_FLY, e = ease8(u);
      P3 p = swapPlace(s.from, i, j), q = swapPlace(s.to, i, j);
      dot(p.x + mul8(q.x - p.x, e), p.y + mul8(q.y - p.y, e), p.z + mul8(q.z - p.z, e), mix(s.a, s.b, clamp8(e * 4 - 384)), 28);
    }
  if (++s.frame >= SWAP_HOLD + 24 * SWAP_GAP + SWAP_FLY) swapNext(s);
}

// ---------------- fireworks ----------------
static const int8_t FW_DIR[14][3] PROGMEM = {{64, 0, 0}, {-64, 0, 0}, {0, 64, 0}, {0, -64, 0}, {0, 0, 64}, {0, 0, -64},
  {37, 37, 37}, {37, 37, -37}, {37, -37, 37}, {37, -37, -37}, {-37, 37, 37}, {-37, 37, -37}, {-37, -37, 37}, {-37, -37, -37}};
enum { FW_PLAIN, FW_TWO, FW_WILLOW, FW_RING, FW_CRACKLE };
#define FW_CLIMB 32
struct Shell { P3 c; Rot rot; Rgb c1, c2; uint16_t speed, spread, drop, fall; uint8_t age, kind; };   // age 0 = free
struct FwS { Shell s[3]; uint8_t ink, wait, salvo, kind; };
static void fwLaunch(FwS &f, Shell &s) {
  s.c = {(int16_t)(256 + (rnd(3) << 8)), (int16_t)(256 + (rnd(3) << 8)), (int16_t)(620 + rnd8())};
  s.kind = f.kind = (f.kind + 1 + rnd(4)) % 5; s.age = 1;     // never the same colour or kind twice in a row
  s.c1 = s.c2 = fresh(f.ink);
  if (s.kind == FW_TWO) s.c2 = fresh(f.ink);
  if (s.kind == FW_WILLOW) s.c1 = s.c2 = {255, 120, 0};
}
static void fwDraw(Shell &s) {
  if (s.age <= FW_CLIMB) {                                   // climbing, slower towards the top
    uint8_t r = FW_CLIMB - s.age;
    int16_t z = s.c.z - mul8(s.c.z, r * r / 4);
    splat(s.c.x, s.c.y, z, {255, 130, 0}, 230);
    s.age++;
    return;
  }
  uint8_t life = s.age - FW_CLIMB - 1, end = s.kind == FW_WILLOW ? 84 : 62;
  if (!life) { s.rot = rotation(rnd16(), rnd16(), rnd16()); s.spread = s.drop = s.fall = 0; s.speed = s.kind == FW_WILLOW ? 250 : 300; }
  s.spread += s.speed; s.speed -= s.speed >> 4;
  s.fall += s.kind == FW_WILLOW ? 5 : 4; s.drop += s.fall;
  uint8_t v = life < 20 ? 255 : 255 - (uint16_t)(life - 20) * 230 / (end - 20);
  if (life < 2) ball(s.c, 340, s.c1);
  uint16_t sp = s.spread >> 4;                               // 256 = 2 cells
  for (uint8_t i = 0; i < 14; i++) {
    int8_t dx, dy, dz;
    if (s.kind == FW_RING) { uint8_t a = i * 18; dx = cos8(a) >> 1; dy = sin8(a) >> 1; dz = 0; }
    else { dx = pgm_read_byte(&FW_DIR[i][0]); dy = pgm_read_byte(&FW_DIR[i][1]); dz = pgm_read_byte(&FW_DIR[i][2]); }
    P3 p = turn(s.rot, dx, dy, dz);
    uint16_t k = (sp >> 1) * (uint8_t)(200 + (i * 37 & 55)) >> 7;
    if (s.kind == FW_RING) k = sp;
    uint8_t u = v;
    if (s.kind == FW_CRACKLE && life > 22) u = rnd8() < 70 ? 255 : v >> 1;
    dot(s.c.x + mul8(p.x - 512, k), s.c.y + mul8(p.y - 512, k),
          s.c.z + mul8(p.z - 512, k) - (int16_t)(s.drop >> 4), dim(i & 1 ? s.c2 : s.c1, u), 20);
  }
  if (life >= end) s.age = 0; else s.age++;
}
void modeFireworks(uint32_t, bool) {
  FwS &f = state<FwS>();
  fadeAll(224);
  if (f.wait) f.wait--;
  else for (Shell &s : f.s) if (!s.age) {
    fwLaunch(f, s);
    // mostly one at a time, the next one starts while the last one fades or a moment later; now and then three in a row and a longer pause
    if (f.salvo) f.wait = --f.salvo ? 16 : 120;
    else if (rnd8() < 40) { f.salvo = 2; f.wait = 50; }
    else f.wait = 70 + rnd(75);
    break;
  }
  for (Shell &s : f.s) if (s.age) fwDraw(s);
}

// ---------------- snake ----------------
#define SNAKE_MAX 30                                          // here it has won
#define SNAKE_MIN 4
struct SnakeS { uint8_t c[SNAKE_MAX + 2], len, food, foodAge, k, end, dir, goal; bool hit; };   // c[0] = where the head goes, cells = x*25+y*5+z
static P3 cell(uint8_t c) { return {(int16_t)(c / 25 << 8), (int16_t)(c / 5 % 5 << 8), (int16_t)(c % 5 << 8)}; }
static uint8_t step6(uint8_t c, uint8_t d) {                 // neighbour in direction 0..5, 255 = wall
  uint8_t w = d < 2 ? 25 : d < 4 ? 5 : 1, q = c / w % 5;
  return d & 1 ? (q ? c - w : 255) : (q < 4 ? c + w : 255);
}
static bool snakeOn(const SnakeS &s, uint8_t c) { for (uint8_t i = 0; i + 1 < s.len; i++) if (s.c[i] == c) return true; return false; }
static uint8_t cellGap(uint8_t a, uint8_t b) {
  uint8_t n = 0;
  for (uint8_t i = 0; i < 3; i++, a /= 5, b /= 5) n += abs((int8_t)(a % 5 - b % 5));
  return n;
}
static void snakeFood(SnakeS &s) {
  // Later in the game some part of the body lies on the way there and will still be there when the head arrives
  uint8_t tries = 0, n = 0, on[8], away[8], gap; bool good;
  if (s.len >= s.goal) for (uint8_t i = 3; i < s.len && n < 8; i++) { gap = cellGap(s.c[0], s.c[i]); if (i + gap < s.len) { on[n] = s.c[i]; away[n++] = gap; } }
  do {
    s.food = rnd(125);
    if (snakeOn(s, s.food)) { good = false; continue; }
    gap = cellGap(s.food, s.c[0]); good = s.len < s.goal;
    for (uint8_t i = 0; i < n; i++) if (away[i] + cellGap(on[i], s.food) == gap) good = true;
    if (gap < 3) good = false;
    if (!good && ++tries >= 40) good = true;
  } while (!good);
  s.foodAge = 0;
}
// The length up to which it is careful. The games shall look different: short, middle or long, and very rarely it wins
static uint8_t snakeGoal() {
  uint8_t r = rnd(100);
  return r < 3 ? 255 : r < 56 ? 4 + rnd(2) : r < 78 ? 10 + rnd(4) : 18 + rnd(8);
}
static bool snakeStep(SnakeS &s) {                           // false = stuck
  // From a certain length on it only has eyes for the food: its own body on the way there is overlooked
  uint8_t best = 255, bestScore = 255, bestDir = 0, far = cellGap(s.c[0], s.food); bool careless = s.len >= s.goal, crash = false;
  for (uint8_t d = 0; d < 6; d++) {
    uint8_t n = step6(s.c[0], d);
    if (n == 255 || n == s.c[1]) continue;
    uint8_t gap = cellGap(n, s.food); bool on = snakeOn(s, n);
    if (on && !(careless && gap < far)) continue;
    uint8_t exits = 0;
    for (uint8_t e = 0; e < 6; e++) { uint8_t m = step6(n, e); if (m != 255 && m != s.c[0] && !snakeOn(s, m)) exits++; }
    // straight on as long as that leads to the food
    uint8_t score = on ? gap * 8 - 1 : gap * 8 + rnd(4) + (d == s.dir ? 0 : 4) + (exits || careless ? 0 : 120);
    if (score < bestScore) { bestScore = score; best = n; bestDir = d; crash = on; }
  }
  if (best == 255) return false;
  memmove(s.c + 1, s.c, SNAKE_MAX + 1); s.c[0] = best; s.dir = bestDir; s.hit = crash;
  return true;
}
static int16_t between(int16_t a, int16_t b, uint8_t f) { return a + ((b - a) / 4 * f >> 6); }
void modeSnake(uint32_t t, bool first) {
  SnakeS &s = state<SnakeS>();
  if (first || s.end > 130) { memset(s.c, 62, sizeof s.c); s.len = SNAKE_MIN; s.end = s.k = s.hit = 0; s.dir = 0; s.goal = snakeGoal(); snakeFood(s); snakeStep(s); }
  bool won = s.goal == 255 && s.len == SNAKE_MAX;
  uint8_t frames = s.len < 28 ? 15 - s.len / 4 : 8;                           // faster as it grows
  if (!s.end) {
    if (++s.k >= frames) {
      s.k = 0;
      if (s.c[0] == s.food) {
        if (s.len < SNAKE_MAX) s.len++;
        won = s.goal == 255 && s.len == SNAKE_MAX;
        if (!won) snakeFood(s);
      }
      if (won || s.hit || !snakeStep(s)) s.end = 1;
      if (s.end) s.k = frames;
    }
  } else {
    // ran into itself or stuck: blinks twice, then a fireball runs from the head through the cube.
    // Won: a rainbow runs down the body (4 times slower), then fills the cube and stays 2 s
    if (!won || !((uint8_t)t & (s.end < 48 ? 48 : s.end > 70 && s.end < 100 ? 48 : 0))) s.end++;
    if (s.end > 48) {
      bool full = won && s.end < 100;
      if (!full) fadeAll(225);
      int16_t r = (s.end - 48) * (won ? 12 : 6);
      P3 h = cell(s.c[0]);
      if (full || (!won && r < 270)) for (uint8_t x = 0; x < N; x++) for (uint8_t y = 0; y < N; y++) for (uint8_t z = 0; z < N; z++) {
        int8_t dx = x - (h.x >> 8), dy = y - (h.y >> 8), dz = z - (h.z >> 8);
        uint8_t d = dist(dx * dx + dy * dy + dz * dz);
        if (full) put(x, y, z, hue(d * 240U - (uint16_t)t * 40U, clamp8((r - d) * 8)));
        else maxV(x, y, z, mix({255, 150, 0}, {255, 0, 0}, r > 255 ? 255 : r), glow(d - r, GLOW(44)));
      }
      return;
    }
  }
  clearAll();
  if (s.end && !won && !((s.end - 1) / 12 & 1)) return;
  uint8_t f = s.end ? 255 : (uint16_t)s.k * 255 / frames;    // the last step is done; frames has changed with len
  for (uint8_t i = s.len; i < 255; i--) {
    uint16_t d = i ? (i - 1) * 256 + f : 0;                  // distance behind the head, 256 = one cell
    Rgb c = mix({0, 255, 0}, {0, 115, 5}, d < 255 ? d : 255);
    if (won) { if (i < s.end) c = hue(i * 4000U - (uint16_t)t * 40U); }
    else if (s.end && !i) c = {255, 70, 0};
    P3 p = cell(s.c[i]);
    if (i == 0 || i == s.len) {
      P3 a = cell(s.c[i ? i : 1]), b = cell(s.c[i ? i - 1 : 0]);
      p = {between(a.x, b.x, f), between(a.y, b.y, f), between(a.z, b.z, f)};
    }
    splat(p.x, p.y, p.z, c);
  }
  if (!s.end) {
    if (s.foodAge < 250) s.foodAge += 10;
    uint8_t v = 190 + (sin8((uint16_t)(t * 98) >> 8) >> 1);
    P3 p = cell(s.food);
    splat(p.x, p.y, p.z, {255, 0, 0}, scale8(v, s.foodAge));
  }
}

// ---------------- pipes ----------------
// The old screensaver: 3 pipes, rarely 4, grow through the cube, one after the other, mostly straight on and to where there is room. The tip
// is bright. When all are there, a light runs through each of them from its start and takes it away. The whole way of a pipe is found before it
// starts, so none gets stuck. px itself remembers what is taken: a cell still to come holds 1, far too little to see.
#define PIPE_CELLS 84
struct PipeS { uint16_t hue; uint8_t path[PIPE_CELLS], from[5], n, all, k, pace, len, at, out, i, dir; };   // pipe i is path[from[i]] up to path[from[i + 1]]
static uint8_t *lamp(uint8_t c) { return &px[0][0][0][0] + c * 3; }
static bool taken(uint8_t c) { uint8_t *p = lamp(c); return c == 255 || p[0] | p[1] | p[2]; }
static uint8_t room(uint8_t c) { uint8_t n = 0; for (uint8_t d = 0; d < 6; d++) if (!taken(step6(c, d))) n++; return n; }
static void pipeLight(PipeS &s, uint8_t pipe, uint8_t i, uint8_t v) {
  *(Rgb *)lamp(s.path[i]) = deep(s.hue, pipe, v);
}
// Some cells of the way per frame, the whole way at once would make a picture late. true = found
static bool findWay(PipeS &s) {
  uint8_t a = s.from[s.n];
  if (s.i == a) {
    uint8_t c, tries = 30; s.dir = rnd(6);
    do c = rnd(125); while (taken(c) || (room(c) < 4 && --tries));
    s.path[s.i++] = c; lamp(c)[0] = 1;
    return false;
  }
  for (uint8_t cells = 10; cells--;) {
    if (s.i - a == s.len) { s.from[++s.n] = s.i; return true; }
    uint8_t c = s.path[s.i - 1], best = 0, go = 0, to = 0;
    for (uint8_t d = 0; d < 6; d++) {
      uint8_t q = step6(c, d);
      if (taken(q)) continue;
      uint8_t v = 1 + room(q) * 2 + (d == s.dir ? 3 : 0) + rnd(4);
      if (v > best) { best = v; go = d; to = q; }
    }
    if (!best) {                                             // stuck: another way, a little shorter now and then
      while (s.i > a) lamp(s.path[--s.i])[0] = 0;
      if (!(++s.k & 7)) s.len--;
      return false;
    }
    s.dir = go; s.path[s.i++] = to; lamp(to)[0] = 1;
  }
  return false;
}
void modePipes(uint32_t, bool) {
  PipeS &s = state<PipeS>();
  if (!s.all) {
    clearAll(); s.hue = rnd16(); s.n = s.at = s.out = s.k = s.i = 0;
    s.all = rnd(12) ? 3 : 4;
  }
  if (s.out) {
    if (++s.k < (s.out == 1 ? 70 : 4)) return;               // all there: 1.2 s, then 4 frames per cell
    s.k = 0; bool any = false;
    for (uint8_t i = 0; i < s.n; i++) {
      uint8_t a = s.from[i] + s.out - 1, end = s.from[i + 1];
      if (a < end) pipeLight(s, i, a, 255);
      if (a <= end) { if (s.out > 1) pipeLight(s, i, a - 1, 0); any = true; }
    }
    s.out++; if (!any) s.all = 0;
    return;
  }
  if (s.at == s.from[s.n]) {
    if (s.n == s.all) { s.out = 1; return; }
    if (!s.len) s.len = PIPE_CELLS / s.all - rnd(4);
    if (!findWay(s)) return;
    s.len = s.k = 0; s.pace = 6 + rnd(4);
  }
  uint8_t a = s.from[s.n - 1], i = s.at, *p = s.path + i;
  s.k++;
  pipeLight(s, s.n - 1, i, (uint16_t)s.k * 255 / s.pace);
  if (i) pipeLight(s, s.n - 1 - (i == a), i - 1, 255 - (uint16_t)s.k * (i <= a + 1 || p[0] - p[-1] != p[-1] - p[-2] ? 85 : 135) / s.pace);   // corners and ends stay brighter
  if (s.k == s.pace) { s.k = 0; s.at++; }
}

// ---------------- wave ----------------
// The surface of the sea, one lit point per column. Waves with sharp crests and flat troughs roll in from the left or the right, which is
// drawn at the start, no two of the same height. Deep blue below, blue to turquoise above, patches of pale foam on the crests.
struct WaveS { int16_t to[2], mid[2], at[2]; uint8_t side; };   // height, 1/4096 cell; how much green is in the crests
void modeWave(uint32_t t, bool first) {
  WaveS &s = state<WaveS>();
  uint16_t w = (uint16_t)t * 25U;
  if (first) s.side = rnd(2);
  if (first) for (uint8_t i = 0; i < 2; i++) s.to[i] = s.mid[i] = s.at[i] = 9500;
  if (w < 400) { s.to[0] = 8500 + rnd8() * 11; s.to[1] = 5000 + rnd8() * 32; }       // once per wave
  for (uint8_t i = 0; i < 2; i++) { glide(s.mid[i], s.to[i], 48); glide(s.at[i], s.mid[i], 48); }
  clearAll();
  for (uint8_t i = 0; i < N; i++)                            // i = with the wave, j = along the crest, which is a little round
    for (uint8_t j = 0; j < N; j++) {
      int8_t k = j - 2;
      uint8_t u = (sin16(i * 12000U + k * k * 900U - w) + 256) >> 1;
      uint16_t e = 40 + (((uint16_t)u * u >> 8) * (uint8_t)(s.at[0] >> 6) >> 6);
      uint8_t z = e >> 8, f = e, x = s.side ? i : 4 - i;
      Rgb c = {0, (uint8_t)(8 + ((uint16_t)(uint8_t)(e >> 2) * (uint8_t)(s.at[1] >> 6) >> 8)), (uint8_t)(110 + e / 8)};
      if (u > 170) c = mix(c, {140, 210, 240}, clamp8((u - 170) * noise(j * 230, x * 230, t / 4) >> 6));
      maxV(x, j, z, c, qs(~f)); maxV(x, j, z + 1, c, qs(f));
    }
}

// ---------------- folding panels ----------------
// A 5x5 wall falls round one of its edges onto the next side of the cube, faster and faster. When it hits, a new colour flows
// across it from the edge that hit. No two falls and rests take the same time.
struct FoldS { uint16_t was, hue, t; uint8_t axis[3], flip[3], pace, rest, stay; };   // for a, b, c: cube axis and direction. The wall lies on b = 0, hinge at a = 0
void modeFold(uint32_t, bool first) {
  FoldS &s = state<FoldS>();
  if (first) { s.axis[1] = 1; s.axis[2] = 2; s.pace = 118; s.stay = 42; s.was = rnd16(); s.hue = s.was + 16384; }
  uint8_t t = s.t >> 4;
  uint16_t turn = s.rest ? 16384 : (uint16_t)t * (uint8_t)((t + 255) >> 1) >> 2;      // lands 3 times as fast as it starts
  int16_t cs = cos16(turn), sn = sin16(turn);
  const uint8_t step[3] = {75, 15, 3};
  for (uint8_t b = 0; b < N; b++) {
    // 0.4 s, two rows wide, round the colour wheel: a plain mix would be grey half-way
    Rgb c = hue(s.was + mul8(s.hue - s.was, clamp8((s.rest * 64 - (4 - b) * 256) / 2)));
    for (uint8_t a = 0; a < N; a++) {
      Rgb q = dim(c, a * cs + b * sn > 1150 ? 0 : glow(b * cs - a * sn, GLOW(255)));
      uint8_t *p = &px[0][0][0][0] + (s.flip[0] ? 4 - a : a) * step[s.axis[0]] + (s.flip[1] ? 4 - b : b) * step[s.axis[1]];
      for (uint8_t i = 0; i < N; i++, p += step[s.axis[2]]) { p[0] = q.r; p[1] = q.g; p[2] = q.b; }
    }
  }
  if (!s.rest && (s.t += s.pace) < 4096) return;
  if (++s.rest < s.stay) return;
  s.t = s.rest = 0; s.was = s.hue;
  uint16_t d = 11000 + rnd16() % 13000; s.hue += rnd8() & 1 ? d : -d;   // 60 to 130 degrees either way: clearly another colour, and good ones between
  s.pace = 108 + rnd(20); s.stay = 36 + rnd(13);             // 0.55 to 0.65 s, 0.6 to 0.8 s
  uint8_t x = s.axis[0], y = s.flip[0], way = rnd(3);        // landed on a = 0: new b = a, new a = 4 - b
  s.axis[0] = s.axis[1]; s.flip[0] = !s.flip[1]; s.axis[1] = x; s.flip[1] = y;
  if (way) { x = s.axis[0]; s.axis[0] = s.axis[2]; s.axis[2] = x; s.flip[0] = way - 1; }   // or round one of the two edges beside it
}
