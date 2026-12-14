// Water surface simulation: a damped wave height-field on a character grid. Pure math and
// typed arrays, no DOM, so it runs in a browser, a terminal renderer or a test.

// water surface: amplitude bucket -> glyph codepoint; color by intensity AND sign
// (crest = bright cyan, trough = deep blue) for clear wave color contrast.
export const WATER_CP = [0x20, 0xb7 /*·*/, 0x2d9 /*˙*/, 0x7e /*~*/, 0x2248 /*≈*/];
// [patch] Three palettes so the scene follows the host theme. The two paper
// sheets keep the *night* water hue rather than inventing a violet one: the
// ripple the pointer draws is the same blue in both themes, only the ramp
// direction flips. On ink a crest is the bright thing and a trough is dark;
// on paper a crest has to be the ink and the trough the wash, otherwise the
// peak of the splash is the one part that disappears into the sheet. Hue is
// held, lightness is mirrored. Same rule as komari-btop.
export type WaterMode = "dark" | "lavender" | "paper";
const CREST_DARK = ["#0e2329", "#2f6b7a", "#52a0b6", "#86d6ec", "#cdf2ff"];
const TROUGH_DARK = ["#0e2329", "#1d3c55", "#274f72", "#2c5f8c", "#356fa6"];
const BG_DARK = "#030c0d";
const CREST_LAVENDER = ["#c2d6e0", "#6fb2c9", "#3d92b2", "#1f7396", "#12587a"];
const TROUGH_LAVENDER = ["#c2d6e0", "#93b8c9", "#6d99b0", "#4e7d96", "#35637e"];
const BG_LAVENDER = "#ebe7ee";
const CREST_PAPER = ["#cdd9df", "#77b5c9", "#4593ae", "#23748f", "#145a76"];
const TROUGH_PAPER = ["#cdd9df", "#9abcca", "#74a0b2", "#55809a", "#3b6681"];
const BG_PAPER = "#f7f5f1";
// Two ambient glyph sets, both four tone bands (0 = strongest). `classic` is
// xiao.sh's older `x + ; :` field — what this theme has shipped since v1.6.3.
// `braille` is the newer site's `⠿ ⠶ ⠒ ⠂` dot field (app.js: Li). A live binding
// so a settings change can swap the field without reloading the page; the
// renderer rebuilds its glyph table through setWaterGlyphs().
export type AmbientGlyphs = "classic" | "braille";
const AMBIENT_CP_CLASSIC = [0x78 /* x */, 0x2b /* + */, 0x3b /* ; */, 0x3a /* : */];
const AMBIENT_CP_BRAILLE = [0x283f /* ⠿ */, 0x2836 /* ⠶ */, 0x2812 /* ⠒ */, 0x2802 /* ⠂ */];
export let AMBIENT_CP = AMBIENT_CP_CLASSIC;
export function setAmbientGlyphs(kind: AmbientGlyphs): void {
  AMBIENT_CP = kind === "braille" ? AMBIENT_CP_BRAILLE : AMBIENT_CP_CLASSIC;
}
const AMBIENT_DARK = ["#4c4c4c", "#343434", "#242424", "#181818"];
// On a light sheet the calm field is barely a texture: a dense field of
// visible `x` out-shouts the metrics, so these sit only a step or two off the
// paper. It carries the water's tint — a grey ramp on a blue pond reads as dust.
// The faintest band (`:`) is fully transparent: the glyph writes no pixel at
// all, so it melts into the veiled sheet exactly. Matching a computed hex to
// the browser's alpha compositing is off by 1/255 on some sheets; transparency
// cannot drift when the paper or veil alpha changes.
// Both paper sheets use a dark-to-near-floor ramp measured against the sheet
// *after* the veil (lavender #b9c9d5, paper #c4d4d9). Paper used to sit above
// its floor, which turned the calm field into a sheet of white specks once `:`
// disappeared; every band is now at or below the floor, so the water reads as
// clear ink rather than froth.
const AMBIENT_LAVENDER = ["#a6c0ce", "#b6cad5", "#c5d5dd", "transparent"];
const AMBIENT_PAPER = ["#b1cbd2", "#bccdd3", "#c1d2d7", "transparent"];
// ESM live bindings: importers read the current palette on each frame.
export let WATER_CREST_HEX = CREST_DARK;
export let WATER_TROUGH_HEX = TROUGH_DARK;
export let POND_BG_HEX = BG_DARK;
export let AMBIENT_HEX = AMBIENT_DARK;
// [patch] How solid the koi are drawn. On ink they are the only bright thing on
// the plane, so they stay at 1; on paper a full-strength body is a slab lying
// across the metrics, so they read through the water instead.
export let SCENE_ALPHA = 1;
// [patch] The body of the water. On ink the floor *is* the water, so there is
// nothing to paint; on paper the sheet is the paper, which left a white koi
// with nothing to sit on. A translucent wash gives the pond its own colour.
export let WATER_VEIL: string | null = null;
const VEIL_LAVENDER = "rgba(58, 124, 150, 0.28)";
const VEIL_PAPER = "rgba(58, 124, 150, 0.27)";
// [patch] White koi on a pale sheet need an edge the sheet cannot give them: a
// soft dark shadow under the glyph turns `#` into a fish instead of a hole.
export let SCENE_SHADOW: string | null = null;

export function setWaterTheme(mode: WaterMode): void {
  const dark = mode === "dark";
  WATER_CREST_HEX = dark ? CREST_DARK : mode === "paper" ? CREST_PAPER : CREST_LAVENDER;
  WATER_TROUGH_HEX = dark ? TROUGH_DARK : mode === "paper" ? TROUGH_PAPER : TROUGH_LAVENDER;
  POND_BG_HEX = dark ? BG_DARK : mode === "paper" ? BG_PAPER : BG_LAVENDER;
  AMBIENT_HEX = dark ? AMBIENT_DARK : mode === "paper" ? AMBIENT_PAPER : AMBIENT_LAVENDER;
  WATER_VEIL = dark ? null : mode === "paper" ? VEIL_PAPER : VEIL_LAVENDER;
  SCENE_SHADOW = dark ? null : "rgba(26, 52, 68, 0.42)";
  SCENE_ALPHA = dark ? 1 : 0.92;
}

// cursor splash tuning: a pointer move and a pointer press
export const MOVE_AMP = 2.2;
export const DOWN_AMP = 6;
export const SPLASH_CAP = 64;

// wave amplitude -> glyph bucket (0 = calm/space)
export function waterBucket(a: number): number {
  return a < 0.07 ? 0 : a > 0.6 ? 4 : a > 0.32 ? 3 : a > 0.16 ? 2 : 1;
}

// Wave-propagation hot loop. Plain JS: the JIT vectorises this tight typed-array loop.
// Writes the next field into `prev` from `cur`'s neighbours; caller swaps.
// Anisotropic: horizontal coupling 4x vertical (character cells are ~2:1 tall) so a
// ripple renders as a circle on screen instead of a vertical ellipse.
function waveStep(cur: Float32Array, prev: Float32Array, w: number, h: number, damp: number): void {
  for (let y = 1; y < h - 1; y += 1) {
    const row = y * w;
    for (let x = 1; x < w - 1; x += 1) {
      const i = row + x;
      prev[i] = (0.75 * cur[i] - prev[i] + 0.5 * (cur[i - 1] + cur[i + 1]) + 0.125 * (cur[i - w] + cur[i + w])) * damp;
    }
  }
}

// The water: `cols` x `rows` cells of wave height. Splashes queue and land on the next
// wave step; `disturb` lands at once (for callers that run inside a step).
export class Pond {
  readonly W: number;
  readonly H: number;
  // pointer cell: ripples come from the renderer; `steer` turns swimmers away from it
  mouse: { x: number; y: number } | null = null;
  private splashes: { x: number; y: number; amp: number }[] = [];
  private hCur: Float32Array;
  private hPrev: Float32Array;
  private waveAcc = 0;

  constructor(cols: number, rows: number) {
    this.W = Math.max(10, cols);
    this.H = Math.max(6, rows);
    this.hCur = new Float32Array(this.W * this.H);
    this.hPrev = new Float32Array(this.W * this.H);
  }

  // wave heights, W×H cell space (post-swap current buffer)
  get field(): Float32Array {
    return this.hCur;
  }

  // queue a splash at cell coords; capped so a fast cursor can't stockpile energy
  splash(x: number, y: number, amp: number): void {
    if (this.splashes.length < SPLASH_CAP) this.splashes.push({ x, y, amp });
  }

  // push the surface down at a cell right now; edge cells are fixed
  disturb(x: number, y: number, amp: number): void {
    const xi = Math.round(x);
    const yi = Math.round(y);
    if (xi < 1 || yi < 1 || xi >= this.W - 1 || yi >= this.H - 1) return;
    this.hCur[yi * this.W + xi] -= amp;
  }

  // Steer a swimmer away from the pointer: push `target` (where it heads next) out from a
  // pointer within reach. Positions are in cells across and half-cells down (2 per row,
  // as on a half-block raster). Returns true when the pointer startled the swimmer.
  steer(target: { x: number; y: number }, x: number, y: number): boolean {
    const m = this.mouse;
    if (!m) return false;
    const dx = x - m.x;
    const dy = y - m.y * 2;
    const d = Math.hypot(dx, dy);
    if (d >= 24 || d <= 0.001) return false;
    const f = (24 - d) * 0.5;
    target.x += (dx / d) * f;
    target.y += (dy / d) * f;
    return true;
  }

  // Advance the water on a fixed 30Hz clock: the stencil's wave speed and damping are
  // per-step, so stepping per frame would tie ripple physics to fps. `onTick` runs after
  // each wave step (queued splashes already landed), for wakes that follow the step clock.
  // deltaMs is clamped at 100ms so a resumed background tab does not explode the waves.
  step(deltaMs: number, onTick?: () => void): void {
    this.waveAcc += Math.min(deltaMs, 100);
    let steps = 0;
    while (this.waveAcc >= 33 && steps < 4) {
      this.waveAcc -= 33;
      steps += 1;
      const cur = this.hCur;
      const prev = this.hPrev;
      waveStep(cur, prev, this.W, this.H, 0.93);
      this.hCur = prev;
      this.hPrev = cur;
      const q = this.splashes;
      for (let i = 0; i < q.length; i += 1) this.disturb(q[i].x, q[i].y, q[i].amp);
      q.length = 0;
      onTick?.();
    }
    if (this.waveAcc >= 33) this.waveAcc = 0; // stalled — drop the backlog
  }
}
