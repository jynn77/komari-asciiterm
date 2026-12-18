/**
 * Character-cell globe.
 *
 * The map is an orthographic projection rasterised straight onto the character
 * grid, so the planet is made of glyphs and shares the page's palette.
 * Continents are filled from a pre-baked 1° land/sea bitmap, the sphere is
 * shaded with a limb-to-face halftone ramp, and each region marker gets a halo
 * plus a dashed leader out to a two-letter code in the gutter.
 */
import { COUNTRY_COORDS } from "@/vendor/globe/country-coords"
import { WORLD_OUTLINES, type LonLat } from "@/vendor/globe/world-outlines"

const DEG = Math.PI / 180

/** Depth bands for the halftone body: 0 = limb (faint), 8 = face (strong). */
export const SHADE_STEPS = 9

/** The globe has a single reading: the filled character dot matrix. */
export type GlobeStyle = "dots"

/**
 * Paint order. Stamping only ever raises a cell's layer, so precedence lives
 * in the numbers: nodes > limb > land > leaders > halo > graticule.
 *
 * slot            dots
 * 1 GRID          graticule / ocean
 * 2 HALO          node halo
 * 3 PRIMARY       land fill
 * 4 LEADER        label leader
 * 5 RIM           limb
 * 6 NODE_OFF      idle marker
 * 7 NODE_ON       live marker
 */
export const LAYER_NONE = 0
export const LAYER_GRID = 1
export const LAYER_HALO = 2
export const LAYER_PRIMARY = 3
export const LAYER_LEADER = 4
export const LAYER_RIM = 5
export const LAYER_NODE_OFF = 6
export const LAYER_NODE_ON = 7

export interface GlobeGlyphs {
  /** One glyph per layer; index 0 is the untouched water cell. */
  chars: string[]
  /** Ink per layer. */
  colors: string[]
  /**
   * Point size per layer. A coastline drawn from 1px dots dissolves at arm's
   * length, while the same dot at 6px beads into a rope — the coast therefore
   * gets one step up from the graticule, and nothing else does.
   */
  fonts?: number[]
  /**
   * Depth ramp for the sphere's body (layers 1/3/5), keyed by layer. Each
   * array is indexed by the halftone band from limb (0) to face
   * (SHADE_STEPS-1). When a layer has a ramp the renderer picks glyph, size
   * and ink by band — a lit-sphere falloff — while nodes and leaders stay
   * on their fixed glyphs. Rebuilt by setGlobeTheme for the active sheet.
   */
  body?: Partial<Record<number, { chars: string[]; fonts: number[]; colors: string[] }>>
}

/**
 * Square-dot matrix for the sphere body, as in the globe-study demo: land is a
 * solid square, ocean a small dot. Kept uniform across depth on purpose —
 * stepped glyph/size ramps drew visible concentric rings and gathered into a
 * solid disc at the centre. Roundness comes from the gentle ink ramp alone.
 */
// Square land / dot ocean, matching the globe-study demo (land = solid square,
// ocean = small square). Uniform across depth: stepped glyph/size ramps traced
// visible concentric rings and a solid disc at the centre. The sphere's
// roundness comes from the gentle ink ramp; squares still read as continents.
const DOTS_LAND_CHARS = ["\u25a0", "\u25a0", "\u25a0", "\u25a0", "\u25a0", "\u25a0", "\u25a0", "\u25a0", "\u25a0"]
const DOTS_SEA_CHARS = ["\u2219", "\u2219", "\u2219", "\u2219", "\u2219", "\u2219", "\u2219", "\u2219", "\u2219"]
// Uniform point size across the whole sphere. A stepped size ramp traced a
// hard concentric circle at the band where 3px jumped to 4px (z≈0.75, r≈0.66R)
// — visible on both ocean and land, and starkest over the even ocean bed.
// Roundness must come from the ink ladder alone, never from a size boundary.
const RAMP_FONT_SMALL = [3, 3, 3, 3, 3, 3, 3, 3, 3]
const RAMP_FONT_LAND = [3, 3, 3, 3, 3, 3, 3, 3, 3]

export const GLOBE_GLYPHS: Record<GlobeStyle, GlobeGlyphs> = {
  // A filled land mass needs a bullet at 6px: the dot's 1px stem disappears on
  // a 1x display, while the bullet still holds shape. The leader is a step
  // dimmer than the land so it reads as annotation rather than as a coastline
  // running off the continent.
  dots: {
    chars: ["", ".", "\u00b7", "\u2022", "\u2500", "\u00b7", "\u25cb", "\u25cf"],
    colors: [
      "transparent",
      "rgba(56,110,88,0.75)",
      "rgba(67,240,138,0.22)",
      "rgba(108,186,150,0.95)",
      "rgba(146,204,176,0.52)",
      "rgba(168,214,190,1)",
      "rgba(128,146,138,0.85)",
      "#43f08a",
    ],
    fonts: [0, 5, 5, 6, 5, 5, 9, 9],
  },
}

/* The globe is canvas, so it cannot inherit CSS custom properties. It gets the
   same three sheets as the pond: ink-green on the night water, violet on the
   lavender sheet, ink-teal on the warm sheet. Layers keep their meaning — the
   coast stays the brightest line, the nodes the only saturated marks. */
export type GlobeMode = "dark" | "lavender" | "paper"

/** Live ink for the parts drawn outside the glyph layers: callouts, caption. */
export const GLOBE_INK = {
  labelOn: "rgba(214,238,226,0.94)",
  labelOff: "rgba(128,146,138,0.78)",
  status: "rgba(122,140,132,0.8)",
}

const GLOBE_PALETTES: Record<GlobeMode, {
  dots: string[]
  ink: typeof GLOBE_INK
  /** 9-step limb→face ink ladder, from the demo's THEMES[].ink. */
  body: string[]
}> = {
  dark: {
    // terminal: deep green limb → pale mint face. Brightness comes from the
    // ladder's own hue/lightness, never a wash toward white — that wash was
    // what read as "lighting" and blew the strands out on pale sheets.
    body: ["#123426", "#174a35", "#1d6045", "#287a56", "#349a6c", "#43c086", "#5ce0a4", "#8ff5cf", "#c9fff0"],
    dots: [
      "transparent",
      "rgba(56,110,88,0.75)",
      "rgba(67,240,138,0.22)",
      "rgba(108,186,150,0.95)",
      "rgba(146,204,176,0.52)",
      "rgba(168,214,190,1)",
      "rgba(128,146,138,0.85)",
      "#43f08a",
    ],
    ink: {
      labelOn: "rgba(214,238,226,0.94)",
      labelOff: "rgba(128,146,138,0.78)",
      status: "rgba(122,140,132,0.8)",
    },
  },
  lavender: {
    // lavender: pale lilac limb → deep violet face (pale sheet, so darker =
    // nearer, matching the demo's lavender ink ladder).
    body: ["#dcd2e5", "#cbbdd8", "#b7a4cb", "#a188bc", "#896eaa", "#715694", "#5b4180", "#4a3269", "#3b2656"],
    dots: [
      "transparent",
      "rgba(156,139,176,0.5)",
      "rgba(111,79,142,0.2)",
      "rgba(111,79,142,0.82)",
      "rgba(140,120,162,0.48)",
      "rgba(111,79,142,0.92)",
      "rgba(120,105,140,0.85)",
      "#6f4f8e",
    ],
    ink: {
      labelOn: "rgba(44,37,54,0.94)",
      labelOff: "rgba(96,86,108,0.8)",
      status: "rgba(96,86,108,0.8)",
    },
  },
  paper: {
    // paper: pale teal limb → deep ink-teal face (pale sheet).
    body: ["#dfe9e6", "#cdded9", "#b6d0ca", "#99beb6", "#79aaa0", "#5a958a", "#3e7e74", "#28645c", "#0f4f49"],
    dots: [
      "transparent",
      "rgba(74,116,120,0.5)",
      "rgba(15,118,110,0.2)",
      "rgba(15,118,110,0.82)",
      "rgba(74,116,120,0.48)",
      "rgba(15,118,110,0.92)",
      "rgba(90,99,104,0.85)",
      "#0f766e",
    ],
    ink: {
      labelOn: "rgba(42,46,49,0.94)",
      labelOff: "rgba(90,99,104,0.8)",
      status: "rgba(90,99,104,0.8)",
    },
  },
}

/** Parse `rgb(r,g,b)` / `rgba(r,g,b,a)` / `#rrggbb` into numeric channels. */
function parseInk(css: string): [number, number, number, number] {
  if (css[0] === "#" && css.length === 7) {
    return [
      parseInt(css.slice(1, 3), 16),
      parseInt(css.slice(3, 5), 16),
      parseInt(css.slice(5, 7), 16),
      1,
    ]
  }
  const m = css.match(/[\d.]+/g)
  if (!m || m.length < 3) return [120, 180, 150, 1]
  return [+m[0], +m[1], +m[2], m.length > 3 ? +m[3] : 1]
}

/**
 * Sample the limb→face ink ladder into SHADE_STEPS bands. `bias` shifts the
 * sample toward the dim end: the demo paints ocean at z*0.55 and the graticule
 * at z*0.75 so both sit behind the coastline in the depth ordering. Alpha is
 * applied uniformly; brightness itself comes from the ladder, not from white.
 */
function buildRamp(ink: string[], alpha: number, bias = 1): string[] {
  const last = ink.length - 1
  const out: string[] = []
  for (let s = 0; s < SHADE_STEPS; s += 1) {
    const t = (s / (SHADE_STEPS - 1)) * bias
    const idx = Math.max(0, Math.min(last, Math.round(t * last)))
    const [r, g, b] = parseInk(ink[idx])
    out.push(`rgba(${r},${g},${b},${alpha.toFixed(2)})`)
  }
  // Merge the innermost shade into its neighbour. Only z≈1 reaches the last
  // band, so leaving it as the single brightest notch paints a lone hot dot at
  // the exact centre. Folding it into the previous band hands the face over to
  // that step, which covers a wider disc — no centre bullseye.
  out[SHADE_STEPS - 1] = out[SHADE_STEPS - 2]
  return out
}

/** Repaint the sphere's ink in place; the renderer reads these arrays per frame. */
export function setGlobeTheme(mode: GlobeMode): void {
  const p = GLOBE_PALETTES[mode]
  GLOBE_GLYPHS.dots.colors.splice(0, 8, ...p.dots)
  Object.assign(GLOBE_INK, p.ink)

  const dark = mode === "dark"
  const ladder = p.body
  // Match the globe-study demo occlusion: ocean samples the dim half of the
  // ladder (inkAt(z*0.55)), land rides the full ladder to the bright face. This
  // is what puts the bright disc at roughly half the sphere's radius — the
  // flattening experiments shrank it to a quarter and read as a tiny centre.
  GLOBE_GLYPHS.dots.body = {
    [LAYER_GRID]: {
      chars: DOTS_SEA_CHARS, fonts: RAMP_FONT_SMALL,
      colors: buildRamp(ladder, dark ? 0.95 : 0.95, 0.75),
    },
    [LAYER_PRIMARY]: {
      chars: DOTS_LAND_CHARS, fonts: RAMP_FONT_LAND,
      colors: buildRamp(ladder, 1, 1),
    },
    [LAYER_RIM]: {
      chars: DOTS_SEA_CHARS, fonts: RAMP_FONT_SMALL,
      colors: buildRamp(ladder, dark ? 0.42 : 0.6, 0.4),
    },
  }
}

// Seed the dark sheet so the very first frame has a body ramp even before the
// host's theme effect runs.
setGlobeTheme("dark")

/** One callout label; the painter decides where it belongs, the host draws it. */
export interface GlobeLabel {
  text: string
  x: number
  y: number
  anchor: "start" | "end"
  online: boolean
}

export interface GlobeCluster {
  code: string
  online: number
  total: number
}

export interface GlobeGrid {
  cols: number
  rows: number
  /** Layer per cell, row-major. */
  layers: Uint8Array
  /** Halftone depth band per cell (0 = limb .. SHADE_STEPS-1 = face). */
  shades: Uint8Array
  /** Reused label pool; only the first `labelCount` entries are live. */
  labels: GlobeLabel[]
  labelCount: number
  /** Sphere centre + radius in CSS px. */
  cx: number
  cy: number
  r: number
}

/* --------------------------------------------------------------- land bitmap */

const LAND_COLS = 360 // 1° bins of longitude
const LAND_ROWS = 180 // 1° bins of latitude
const LAND = new Uint8Array(LAND_COLS * LAND_ROWS)
let landReady = false

/**
 * Scanline-fill every coastline polygon into the latitude/longitude bitmap.
 *
 * Polygons that straddle the date line are unwrapped first (each successive
 * vertex is shifted by ±360° so the ring stays continuous), then binned back
 * with a modulo — otherwise a single Bering-Strait edge paints a band across
 * the entire planet.
 */
function buildLand() {
  for (const raw of WORLD_OUTLINES as LonLat[][]) {
    if (raw.length < 3) continue

    // Unwrap longitudes.
    const lon: number[] = [raw[0][0]]
    const lat: number[] = [raw[0][1]]
    for (let i = 1; i < raw.length; i += 1) {
      let next = raw[i][0]
      const prev = lon[i - 1]
      while (next - prev > 180) next -= 360
      while (prev - next > 180) next += 360
      lon.push(next)
      lat.push(raw[i][1])
    }

    let minLat = 90
    let maxLat = -90
    for (const v of lat) {
      if (v < minLat) minLat = v
      if (v > maxLat) maxLat = v
    }
    const y0 = Math.max(0, Math.floor((90 - maxLat) / 1))
    const y1 = Math.min(LAND_ROWS - 1, Math.ceil((90 - minLat) / 1))

    const xs: number[] = []
    for (let iy = y0; iy <= y1; iy += 1) {
      const bandLat = 90 - (iy + 0.5)
      xs.length = 0
      for (let i = 0; i < lon.length; i += 1) {
        const ax = lon[i]
        const ay = lat[i]
        const j = (i + 1) % lon.length
        const bx = lon[j]
        const by = lat[j]
        if (ay > bandLat === by > bandLat) continue
        xs.push(ax + ((bandLat - ay) / (by - ay)) * (bx - ax))
      }
      if (xs.length < 2) continue
      xs.sort((a, b) => a - b)
      for (let k = 0; k + 1 < xs.length; k += 2) {
        const from = xs[k]
        const to = xs[k + 1]
        if (to - from < 0.01) continue
        let ixStart = Math.floor(((from + 180) % 360 + 360) % 360)
        const steps = Math.ceil(to - from)
        for (let s = 0; s <= steps; s += 1) {
          const ix = (ixStart + s) % LAND_COLS
          LAND[iy * LAND_COLS + ix] = 1
        }
      }
    }
  }
  landReady = true
}

function isLand(lon: number, lat: number): boolean {
  let ix = Math.floor(lon + 180) % LAND_COLS
  if (ix < 0) ix += LAND_COLS
  const iy = Math.floor(90 - lat)
  if (iy < 0 || iy >= LAND_ROWS) return false
  return LAND[iy * LAND_COLS + ix] === 1
}

/* --------------------------------------------------------- sphere samples */

/**
 * Forward-mapped sample lattice, matching the globe-study demo: the sphere is
 * sampled on a fixed lat/lon grid and each sample is projected to the screen.
 * Dots are therefore pinned to the earth and travel with it as it spins.
 *
 * The previous inverse rasteriser pinned dots to screen cells and re-queried
 * land/sea at each cell every frame. Because the sampling grid was fixed to
 * the screen while the coast slid across it, individual cells flipped between
 * land and ocean as the continent passed — a shimmering "trail" of new dots
 * appearing at the rim. Forward mapping removes that: a land dot keeps its
 * identity and moves as one with its continent.
 *
 * Per-sample trig is baked once; the longitude phase is applied with the
 * angle-addition formula each frame, so the hot loop is multiply-only.
 */
interface SphereSamples {
  latN: number
  lonN: number
  sinPhi: Float32Array
  cosPhi: Float32Array
  sinLon: Float32Array
  cosLon: Float32Array
  land: Uint8Array
}
let sphereSamples: SphereSamples | null = null

const lonOf = (io: number, lonN: number) => -180 + (io + 0.5) * 360 / lonN

function buildSphereSamples(latN: number, lonN: number): SphereSamples {
  const count = latN * lonN
  const s: SphereSamples = {
    latN, lonN,
    sinPhi: new Float32Array(count),
    cosPhi: new Float32Array(count),
    sinLon: new Float32Array(lonN),
    cosLon: new Float32Array(lonN),
    land: new Uint8Array(count),
  }
  for (let io = 0; io < lonN; io += 1) {
    const lon = lonOf(io, lonN) * DEG
    s.sinLon[io] = Math.sin(lon)
    s.cosLon[io] = Math.cos(lon)
  }
  let k = 0
  for (let il = 0; il < latN; il += 1) {
    const lat = 90 - (il + 0.5) * 180 / latN
    const phi = lat * DEG
    const sp = Math.sin(phi)
    const cp = Math.cos(phi)
    for (let io = 0; io < lonN; io += 1) {
      s.sinPhi[k] = sp
      s.cosPhi[k] = cp
      s.land[k] = isLand(lonOf(io, lonN), lat) ? 1 : 0
      k += 1
    }
  }
  return s
}

/* ------------------------------------------------------------------- raster */

/** A grid being painted, plus the cell size the stamps are measured in. */
interface Raster {
  layers: Uint8Array
  /** Halftone depth band, parallel to layers. */
  shades: Uint8Array
  cols: number
  /** Rows available for the sphere; the status line is excluded. */
  rows: number
  cw: number
  lh: number
}

/** Map a view-facing z (0 at the limb, 1 at the centre) onto a halftone band. */
const shadeOf = (z: number) =>
  Math.max(0, Math.min(SHADE_STEPS - 1, Math.round(z * (SHADE_STEPS - 1))))

/** Orthographic view: centre in px, radius in px, camera latitude in radians. */
interface View {
  lon0: number
  sinP: number
  cosP: number
  cx: number
  cy: number
  r: number
}

interface Projected {
  x: number
  y: number
  z: number
}

const scratch: Projected = { x: 0, y: 0, z: 0 }

function project(out: Projected, lon: number, lat: number, v: View) {
  const lambda = (lon - v.lon0) * DEG
  const phi = lat * DEG
  const sinPhi = Math.sin(phi)
  const cosPhi = Math.cos(phi)
  const cosLambda = Math.cos(lambda)
  out.x = v.cx + v.r * cosPhi * Math.sin(lambda)
  out.y = v.cy - v.r * (v.cosP * sinPhi - v.sinP * cosPhi * cosLambda)
  out.z = v.sinP * sinPhi + v.cosP * cosPhi * cosLambda
}

function stamp(r: Raster, x: number, y: number, layer: number, shade = 0) {
  const col = Math.floor(x / r.cw)
  const row = Math.floor(y / r.lh)
  if (col < 0 || col >= r.cols || row < 0 || row >= r.rows) return
  const i = row * r.cols + col
  if (r.layers[i] < layer) {
    r.layers[i] = layer
    r.shades[i] = shade
  } else if (
    r.layers[i] === layer &&
    (layer === LAYER_GRID || layer === LAYER_PRIMARY || layer === LAYER_RIM) &&
    shade > r.shades[i]
  ) {
    // Body layers receive many forward-mapped samples per cell (dense near the
    // limb). Keep the front-most — largest z — shade rather than whichever
    // sample happened to arrive first, which changes frame to frame and makes
    // the coastline flicker as the sphere spins.
    r.shades[i] = shade
  }
}

/** A leader is a continuous hairline: stamp every cell along the segment. */
function stampLine(
  r: Raster,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  layer: number,
): void {
  const cell = Math.min(r.cw, r.lh)
  const dx = x1 - x0
  const dy = y1 - y0
  const dist = Math.hypot(dx, dy)
  const steps = Math.max(1, Math.ceil(dist / (cell * 0.4)))
  for (let s = 0; s <= steps; s += 1) {
    const t = s / steps
    stamp(r, x0 + dx * t, y0 + dy * t, layer)
  }
}

/* -------------------------------------------------------------- dot style */

/**
 * Halftone fill, forward-mapped exactly like the globe-study demo.
 *
 * The sphere is sampled on a fixed lat/lon lattice; each sample is projected
 * to the screen and stamped into whichever cell it lands on. Points therefore
 * belong to the earth and travel with it as it spins — a continent slides as
 * one coherent piece instead of cells flickering land/sea under a stationary
 * screen grid. That flicker was the "trail" the inverse mapping produced.
 *
 * Ocean is still painted by walking screen cells (geometry only, no lookup):
 * every cell inside the limb gets a dim dot whose band depends solely on its
 * orthographic z, so the water is stable and gap-free. Land samples then stamp
 * on top at a higher layer. Sampling density tracks the cell size so roughly
 * one land sample targets one cell, matching the demo's `density` control.
 */
function paintFill(r: Raster, v: View, centerLon: number) {
  const maxRow = r.rows

  // 1. Ocean bed: screen-space, stable across frames.
  for (let row = 0; row < maxRow; row += 1) {
    const yNorm = (v.cy - (row + 0.5) * r.lh) / v.r
    if (yNorm > 1 || yNorm < -1) continue
    const rowOff = row * r.cols
    for (let col = 0; col < r.cols; col += 1) {
      const xNorm = ((col + 0.5) * r.cw - v.cx) / v.r
      const d2 = xNorm * xNorm + yNorm * yNorm
      if (d2 > 1) continue
      const i = rowOff + col
      r.layers[i] = LAYER_GRID
      r.shades[i] = shadeOf(Math.sqrt(Math.max(0, 1 - d2)))
    }
  }

  // 2. Land: forward-mapped. Sphere lattice matches the globe-study demo's
  //    density=100 (latN=density, lonN=density*2). Dots are pinned to the globe
  //    and travel with it. Screen cell density is set independently in
  //    CharGlobe.tsx (SUBDIV_X/Y).
  const latN = 100
  const lonN = 200
  if (!sphereSamples || sphereSamples.latN !== latN || sphereSamples.lonN !== lonN) {
    sphereSamples = buildSphereSamples(latN, lonN)
  }
  const s = sphereSamples
  const sinL0 = Math.sin(centerLon * DEG)
  const cosL0 = Math.cos(centerLon * DEG)
  const p = scratch
  for (let il = 0; il < latN; il += 1) {
    const rowBase = il * lonN
    for (let io = 0; io < lonN; io += 1) {
      const k = rowBase + io
      if (!s.land[k]) continue
      // lambda = lon - centerLon; sin/cos via angle subtraction using the
      // precomputed per-sample sin/cos of lon and the per-frame sin/cos of L0.
      const sinLam = s.sinLon[io] * cosL0 - s.cosLon[io] * sinL0
      const cosLam = s.cosLon[io] * cosL0 + s.sinLon[io] * sinL0
      const sp = s.sinPhi[k]
      const cp = s.cosPhi[k]
      p.z = v.sinP * sp + v.cosP * cp * cosLam
      if (p.z <= 0) continue
      p.x = v.cx + v.r * cp * sinLam
      p.y = v.cy - v.r * (v.cosP * sp - v.sinP * cp * cosLam)
      stamp(r, p.x, p.y, LAYER_PRIMARY, shadeOf(p.z))
    }
  }
}

/* ------------------------------------------------------------ shared marks */

/** Limb: a ring of glyphs, so the sphere reads as a body even over open ocean. */
function paintRim(r: Raster, v: View) {
  const steps = Math.max(96, Math.round((2 * Math.PI * v.r) / (Math.min(r.cw, r.lh) * 0.7)))
  for (let k = 0; k < steps; k += 1) {
    const a = (k / steps) * Math.PI * 2
    stamp(r, v.cx + v.r * Math.cos(a), v.cy + v.r * Math.sin(a), LAYER_RIM)
  }
}

/** Four orthogonal neighbours, used to glow a node's surrounding cells. */
const HALO_CELLS: ReadonlyArray<readonly [number, number]> = [[-1, 0], [1, 0], [0, -1], [0, 1]]

function paintNodes(r: Raster, v: View, clusters: GlobeCluster[]) {
  const p = scratch
  for (const cluster of clusters) {
    const coord = COUNTRY_COORDS[cluster.code]
    if (!coord) continue
    // COUNTRY_COORDS is [lat, lon].
    project(p, coord[1], coord[0], v)
    // Markers past the limb would pile up on the edge; skip them.
    if (p.z <= 0.1) continue
    const col = Math.floor(p.x / r.cw)
    const row = Math.floor(p.y / r.lh)
    if (col < 0 || col >= r.cols || row < 0 || row >= r.rows) continue

    // Halo so a lone marker still reads against the dot matrix. Only the open
    // water and the graticule give way — the halo must not punch holes in a
    // continent.
    for (const [ox, oy] of HALO_CELLS) {
      const hx = col + ox
      const hy = row + oy
      if (hx < 0 || hx >= r.cols || hy < 0 || hy >= r.rows) continue
      const i = hy * r.cols + hx
      if (r.layers[i] < LAYER_PRIMARY) r.layers[i] = LAYER_HALO
    }
    r.layers[row * r.cols + col] = cluster.online > 0 ? LAYER_NODE_ON : LAYER_NODE_OFF
  }
}

/* ------------------------------------------------------------------ labels */

interface LabelNode {
  x: number
  y: number
  code: string
  online: boolean
}

/** Reused so a spinning globe labels without allocating. */
const labelNodes: LabelNode[] = []
const leftSide: number[] = []
const rightSide: number[] = []
const labelYs: number[] = []
/** Minimum vertical gap between two labels, CSS px. */
const LABEL_GAP = 13

/**
 * Callout labels, in the manner of a technical drawing: one per region, pulled
 * out to the gutter on the side its marker falls, aligned with the marker's own
 * latitude and joined to it by a dashed leader. Labels keep their row unless a
 * neighbour is too close, in which case the stack is nudged apart — that way a
 * leader stays a short horizontal run instead of a ladder across the sphere.
 */
function paintLabels(out: GlobeGrid, r: Raster, v: View, opts: PaintOptions) {
  const p = scratch
  let count = 0
  for (const cluster of opts.clusters) {
    const coord = COUNTRY_COORDS[cluster.code]
    if (!coord) continue
    project(p, coord[1], coord[0], v)
    if (p.z <= 0.05) continue
    const item = labelNodes[count] ?? (labelNodes[count] = { x: 0, y: 0, code: "", online: false })
    item.x = p.x
    item.y = p.y
    item.code = cluster.code
    item.online = cluster.online > 0
    count += 1
  }
  if (!count) return

  leftSide.length = 0
  rightSide.length = 0
  for (let i = 0; i < count; i += 1) {
    if (labelNodes[i].x < v.cx) leftSide.push(i)
    else rightSide.push(i)
  }
  leftSide.sort((a, b) => labelNodes[a].y - labelNodes[b].y)
  rightSide.sort((a, b) => labelNodes[a].y - labelNodes[b].y)

  const widthPx = r.cols * r.cw
  const labelW = opts.labelWidth ?? 12
  const gap = 18
  layoutSide(out, r, v, leftSide, -1, labelW, gap, widthPx)
  layoutSide(out, r, v, rightSide, 1, labelW, gap, widthPx)
}

function layoutSide(
  out: GlobeGrid,
  r: Raster,
  v: View,
  idx: number[],
  dir: -1 | 1,
  labelW: number,
  gap: number,
  widthPx: number,
) {
  const count = idx.length
  if (!count) return

  const top = 8
  const bottom = r.rows * r.lh - 8

  // Each label wants its marker's own row. Sorted by y, a second pass opens up
  // any pair that would collide, and a third keeps the stack off the edges.
  labelYs.length = count
  for (let k = 0; k < count; k += 1) {
    const y = labelNodes[idx[k]].y
    labelYs[k] = y < top ? top : y > bottom ? bottom : y
  }
  for (let k = 1; k < count; k += 1) {
    if (labelYs[k] < labelYs[k - 1] + LABEL_GAP) labelYs[k] = labelYs[k - 1] + LABEL_GAP
  }
  for (let k = count - 1; k >= 0; k -= 1) {
    const limit = k === count - 1 ? bottom : labelYs[k + 1] - LABEL_GAP
    if (labelYs[k] > limit) labelYs[k] = limit
  }

  const bendX = v.cx + dir * (v.r + 8)
  let anchorX = v.cx + dir * (v.r + gap)
  anchorX = dir > 0 ? Math.min(anchorX, widthPx - 3 - labelW) : Math.max(anchorX, 3 + labelW)
  const tipX = anchorX - dir * 4

  for (let k = 0; k < count; k += 1) {
    const item = labelNodes[idx[k]]
    const y = labelYs[k]

    const slot = out.labelCount
    out.labelCount += 1
    const label =
      out.labels[slot] ??
      (out.labels[slot] = { text: "", x: 0, y: 0, anchor: "start", online: false })
    label.text = item.code
    label.x = anchorX
    label.y = y
    label.anchor = dir > 0 ? "start" : "end"
    label.online = item.online

    // Elbow: horizontal out of the marker, then a short diagonal to the label.
    stampLine(r, item.x, item.y, bendX, item.y, LAYER_LEADER)
    stampLine(r, bendX, item.y, tipX, y, LAYER_LEADER)
  }
}

/* -------------------------------------------------------------------- paint */

export interface PaintOptions {
  cols: number
  rows: number
  /** Cell size in CSS px — must match the glyph grid the host draws on. */
  cw: number
  lh: number
  centerLon: number
  centerLat: number
  clusters: GlobeCluster[]
  style?: GlobeStyle
  /**
   * Callout labels joined to their markers by a dashed leader. On, the sphere
   * gives up a gutter on each side for them; off, it takes the full square.
   */
  leaders?: boolean
  /** Rows reserved at the bottom for the status line (default 0). */
  statusRows?: number
  /** Room reserved on each side for the callout labels, CSS px. */
  labelPad?: number
  /** Width of one label, CSS px — keeps an edge label inside the canvas. */
  labelWidth?: number
}

export function viewportStatus(lon: number, lat: number): string {
  const lonPart = `${Math.abs(Math.round(lon))}\u00b0${lon >= 0 ? "E" : "W"}`
  const latPart = `${Math.abs(Math.round(lat))}\u00b0${lat >= 0 ? "N" : "S"}`
  return `ORTHOGRAPHIC \u00b7 ${lonPart} ${latPart}`
}

/**
 * Rasterise the globe into a layer buffer. `out.layers` is reused between
 * frames, so a spinning globe produces no garbage at all.
 */
export function paintGlobe(out: GlobeGrid, opts: PaintOptions): GlobeGrid {
  const { cols, rows, cw, lh, centerLon, centerLat } = opts
  const leaders = opts.leaders !== false
  const statusRows = opts.statusRows ?? 0
  const maxRow = rows - statusRows
  if (!landReady) buildLand()

  out.cols = cols
  out.rows = rows
  out.labelCount = 0
  if (out.layers.length !== cols * rows) {
    out.layers = new Uint8Array(cols * rows)
    out.shades = new Uint8Array(cols * rows)
  } else {
    out.layers.fill(LAYER_NONE)
    out.shades.fill(0)
  }

  const widthPx = cols * cw
  const heightPx = maxRow * lh
  // Callouts live in a gutter outside the limb: the sphere gives up that width
  // rather than having leaders run over the continents.
  const pad = leaders ? Math.min(opts.labelPad ?? cw * 2.6, widthPx * 0.2) : 0
  const r = Math.max(
    0,
    Math.min(widthPx / 2 - pad, heightPx / 2) - Math.max(cw, lh) * 0.35,
  )
  const cx = widthPx / 2
  const cy = heightPx / 2
  out.cx = cx
  out.cy = cy
  out.r = r
  if (r < 8) return out

  const view: View = {
    lon0: centerLon,
    sinP: Math.sin(centerLat * DEG),
    cosP: Math.cos(centerLat * DEG),
    cx,
    cy,
    r,
  }
  const raster: Raster = { layers: out.layers, shades: out.shades, cols, rows: maxRow, cw, lh }

  paintFill(raster, view, centerLon)
  paintRim(raster, view)
  paintNodes(raster, view, opts.clusters)
  if (leaders) paintLabels(out, raster, view, opts)

  return out
}

/** Fresh grid buffer; reuse it across frames to keep the loop allocation-free. */
export function createGlobeGrid(): GlobeGrid {
  return {
    cols: 0, rows: 0,
    layers: new Uint8Array(0), shades: new Uint8Array(0),
    labels: [], labelCount: 0, cx: 0, cy: 0, r: 0,
  }
}
