/**
 * Character-cell globe.
 *
 * The blueprint theme draws its map as an SVG wireframe and ships two readings
 * of the same sphere: a dot-matrix planet with the continents filled, and a
 * line drawing with a graticule, a coastline and callout labels joined by
 * dashed leader lines. Both are reproduced here in the pond's own vocabulary —
 * an orthographic projection rasterised straight onto the character grid, so
 * the map is made of glyphs and shares the page's palette.
 *
 * `dots` (the default) fills the continents from a pre-baked 1° land/sea
 * bitmap and lights a halo around each marker. An outline of ~1.5k vertices
 * collapses into scattered specks on a grid this coarse; a filled dot matrix
 * reads as a continent, and at this size the filled version is the one that
 * still looks like a planet.
 *
 * `lines` is drawn the way a draughtsman would: a 30° graticule and a
 * coastline stippled from `·`. Only the coastline is rasterised forward from
 * the polygon data — at 4px cells a hairline has to become a dotted line, and
 * dots placed along the projected curve hold a 1-cell weight far better than
 * an inverse lookup ever could.
 *
 * Either style can carry callout labels: a marker per region with a dashed
 * leader running out to a two-letter code in the gutter.
 */
import { COUNTRY_COORDS } from "@/vendor/globe/country-coords"
import { WORLD_OUTLINES, type LonLat } from "@/vendor/globe/world-outlines"

const DEG = Math.PI / 180

export type GlobeStyle = "lines" | "dots"

/**
 * Paint order, shared by both styles. Stamping only ever raises a cell's
 * layer, so precedence lives in the numbers: nodes > limb > coast > leaders
 * > halo > graticule.
 *
 * slot            lines            dots
 * 1 GRID          graticule        graticule
 * 2 HALO          —                node halo
 * 3 PRIMARY       coastline        land fill
 * 4 LEADER        label leader     label leader
 * 5 RIM           limb             limb
 * 6 NODE_OFF      idle marker      idle marker
 * 7 NODE_ON       live marker      live marker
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
}

export const GLOBE_GLYPHS: Record<GlobeStyle, GlobeGlyphs> = {
  // Ink-green tiers: the graticule sits near the noise floor, the coast is the
  // brightest line on the sphere, leaders link labels without competing, and
  // nodes are the only saturated marks.
  lines: {
    chars: ["", "\u00b7", "\u00b7", "\u00b7", "\u00b7", "\u00b7", "\u25cb", "\u25cf"],
    colors: [
      "transparent",
      "rgba(56,110,88,0.62)",
      "rgba(120,196,162,0.72)",
      "rgba(174,236,202,1)",
      "rgba(120,196,162,0.72)",
      "rgba(120,178,150,0.85)",
      "rgba(128,146,138,0.8)",
      "#43f08a",
    ],
    fonts: [0, 5, 5, 7, 5, 5, 9, 9],
  },
  // A filled land mass needs a bullet at 6px: the dot's 1px stem disappears on
  // a 1x display, while the bullet still holds shape. The leader is a step
  // dimmer than the land so it reads as annotation rather than as a coastline
  // running off the continent.
  dots: {
    chars: ["", ".", "\u00b7", "\u2022", "\u00b7", "\u00b7", "\u25cb", "\u25cf"],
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
  lines: string[]
  dots: string[]
  ink: typeof GLOBE_INK
}> = {
  dark: {
    lines: [
      "transparent",
      "rgba(56,110,88,0.62)",
      "rgba(120,196,162,0.72)",
      "rgba(174,236,202,1)",
      "rgba(120,196,162,0.72)",
      "rgba(120,178,150,0.85)",
      "rgba(128,146,138,0.8)",
      "#43f08a",
    ],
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
    lines: [
      "transparent",
      "rgba(156,139,176,0.42)",
      "rgba(140,120,162,0.62)",
      "#6f4f8e",
      "rgba(140,120,162,0.62)",
      "rgba(111,79,142,0.72)",
      "rgba(120,105,140,0.8)",
      "#6f4f8e",
    ],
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
    lines: [
      "transparent",
      "rgba(74,116,120,0.42)",
      "rgba(74,116,120,0.66)",
      "#0f766e",
      "rgba(74,116,120,0.66)",
      "rgba(15,118,110,0.72)",
      "rgba(90,99,104,0.8)",
      "#0f766e",
    ],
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

/** Repaint the sphere's ink in place; the renderer reads these arrays per frame. */
export function setGlobeTheme(mode: GlobeMode): void {
  const p = GLOBE_PALETTES[mode]
  GLOBE_GLYPHS.lines.colors.splice(0, 8, ...p.lines)
  GLOBE_GLYPHS.dots.colors.splice(0, 8, ...p.dots)
  Object.assign(GLOBE_INK, p.ink)
}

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

/* ------------------------------------------------------------------- raster */

/** A grid being painted, plus the cell size the stamps are measured in. */
interface Raster {
  layers: Uint8Array
  cols: number
  /** Rows available for the sphere; the status line is excluded. */
  rows: number
  cw: number
  lh: number
}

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

function stamp(r: Raster, x: number, y: number, layer: number) {
  const col = Math.floor(x / r.cw)
  const row = Math.floor(y / r.lh)
  if (col < 0 || col >= r.cols || row < 0 || row >= r.rows) return
  const i = row * r.cols + col
  if (r.layers[i] < layer) r.layers[i] = layer
}

/**
 * Walk a screen-space segment cell by cell (Bresenham). Sampling the segment
 * at a fraction of a cell instead would double-stamp the cells either side of
 * a diagonal and turn a hairline into a two-cell smear.
 */
function stampSeg(r: Raster, x0: number, y0: number, x1: number, y1: number, layer: number) {
  let col = Math.floor(x0 / r.cw)
  let row = Math.floor(y0 / r.lh)
  const endCol = Math.floor(x1 / r.cw)
  const endRow = Math.floor(y1 / r.lh)
  const dc = Math.abs(endCol - col)
  const dr = Math.abs(endRow - row)
  // A date-line hop can project to half a canvas; cap the walk so a bad polygon
  // cannot stall the frame.
  if (dc + dr > 4000) return
  const sc = col < endCol ? 1 : -1
  const sr = row < endRow ? 1 : -1
  let err = dc - dr
  for (;;) {
    if (col >= 0 && col < r.cols && row >= 0 && row < r.rows) {
      const i = row * r.cols + col
      if (r.layers[i] < layer) r.layers[i] = layer
    }
    if (col === endCol && row === endRow) return
    const e2 = err * 2
    if (e2 > -dr) {
      err -= dr
      col += sc
    }
    if (e2 < dc) {
      err += dc
      row += sr
    }
  }
}

/** Dash lengths in cells: a blueprint leader is a stipple, not a hairline. */
const DASH_ON = 1.1
const DASH_OFF = 1.3
const DASH_PERIOD = DASH_ON + DASH_OFF

/** Stamped along a polyline segment, carrying the dash phase in and out. */
function stampDash(
  r: Raster,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  layer: number,
  phase: number,
): number {
  const cell = Math.min(r.cw, r.lh)
  const dx = x1 - x0
  const dy = y1 - y0
  const dist = Math.hypot(dx, dy)
  const steps = Math.max(1, Math.ceil(dist / (cell * 0.4)))
  for (let s = 0; s <= steps; s += 1) {
    const t = s / steps
    if ((phase + (dist * t) / cell) % DASH_PERIOD < DASH_ON) {
      stamp(r, x0 + dx * t, y0 + dy * t, layer)
    }
  }
  return (phase + dist / cell) % DASH_PERIOD
}

/* -------------------------------------------------------------- line style */

/** Sample spacing along a meridian / parallel, in degrees. */
const ARC_STEP = 4
/** A limb this thin is past the horizon; cut the arc rather than fold it. */
const HORIZON = 0.015

function paintGraticule(r: Raster, v: View) {
  const p = scratch

  // Meridians every 30°, drawn only on the near side.
  for (let lon = -180; lon < 180; lon += 30) {
    let pen = false
    let px = 0
    let py = 0
    for (let lat = -88; lat <= 88; lat += ARC_STEP) {
      project(p, lon, lat, v)
      if (p.z <= HORIZON) {
        pen = false
        continue
      }
      if (pen) stampSeg(r, px, py, p.x, p.y, LAYER_GRID)
      else stamp(r, p.x, p.y, LAYER_GRID)
      px = p.x
      py = p.y
      pen = true
    }
  }

  // Parallels every 30°, skipping the poles where they collapse to a point.
  for (let lat = -60; lat <= 60; lat += 30) {
    let pen = false
    let px = 0
    let py = 0
    for (let lon = -180; lon <= 180; lon += ARC_STEP) {
      project(p, lon, lat, v)
      if (p.z <= HORIZON) {
        pen = false
        continue
      }
      if (pen) stampSeg(r, px, py, p.x, p.y, LAYER_GRID)
      else stamp(r, p.x, p.y, LAYER_GRID)
      px = p.x
      py = p.y
      pen = true
    }
  }
}

/**
 * Coastline, projected forward vertex by vertex. A ring that dips behind the
 * limb breaks the pen instead of drawing a chord across the visible face.
 */
function paintCoast(r: Raster, v: View) {
  const p = scratch
  for (const poly of WORLD_OUTLINES as LonLat[][]) {
    let pen = false
    let px = 0
    let py = 0
    for (let i = 0; i < poly.length; i += 1) {
      const pt = poly[i]
      project(p, pt[0], pt[1], v)
      if (p.z <= 0.02) {
        pen = false
        continue
      }
      if (pen) stampSeg(r, px, py, p.x, p.y, LAYER_PRIMARY)
      else stamp(r, p.x, p.y, LAYER_PRIMARY)
      px = p.x
      py = p.y
      pen = true
    }
  }
}

/* -------------------------------------------------------------- dot style */

/** Screen-space tolerance for a graticule line, in CSS px. */
const GRID_TOL_X = 1.9
const GRID_TOL_Y = 2.4

function paintFill(r: Raster, v: View, centerLon: number, centerLat: number) {
  const maxRow = r.rows
  for (let row = 0; row < maxRow; row += 1) {
    const yNorm = (v.cy - (row + 0.5) * r.lh) / v.r
    if (yNorm > 1 || yNorm < -1) continue
    const rowOff = row * r.cols
    for (let col = 0; col < r.cols; col += 1) {
      const xNorm = ((col + 0.5) * r.cw - v.cx) / v.r
      const d2 = xNorm * xNorm + yNorm * yNorm
      if (d2 > 1) continue

      let latDeg: number
      let lonDeg: number
      if (d2 < 1e-9) {
        latDeg = centerLat
        lonDeg = centerLon
      } else {
        const rho = Math.sqrt(d2)
        const c = Math.asin(rho > 1 ? 1 : rho)
        const sinC = Math.sin(c)
        const cosC = Math.cos(c)
        const sinLat = cosC * v.sinP + (yNorm * sinC * v.cosP) / rho
        latDeg = Math.asin(sinLat > 1 ? 1 : sinLat < -1 ? -1 : sinLat) / DEG
        lonDeg =
          centerLon +
          Math.atan2(xNorm * sinC, rho * cosC * v.cosP - yNorm * sinC * v.sinP) / DEG
      }

      if (isLand(lonDeg, latDeg)) {
        r.layers[rowOff + col] = LAYER_PRIMARY
        continue
      }

      // Graticule: compare the angular offset against its on-screen length, so
      // meridians do not crowd together near the poles.
      const nearLon = Math.round(lonDeg / 30) * 30
      const meridians = v.r * Math.cos(latDeg * DEG) * Math.abs(lonDeg - nearLon) * DEG
      const nearLat = Math.round(latDeg / 30) * 30
      const parallels = v.r * Math.abs(latDeg - nearLat) * DEG
      if (meridians < GRID_TOL_X || parallels < GRID_TOL_Y) {
        r.layers[rowOff + col] = LAYER_GRID
      }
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

function paintNodes(r: Raster, v: View, clusters: GlobeCluster[], style: GlobeStyle) {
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

    if (style === "dots") {
      // Halo so a lone marker still reads against the dot matrix. Only the
      // open water and the graticule give way — the halo must not punch holes
      // in a continent.
      for (const [ox, oy] of HALO_CELLS) {
        const hx = col + ox
        const hy = row + oy
        if (hx < 0 || hx >= r.cols || hy < 0 || hy >= r.rows) continue
        const i = hy * r.cols + hx
        if (r.layers[i] < LAYER_PRIMARY) r.layers[i] = LAYER_HALO
      }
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
    const phase = stampDash(r, item.x, item.y, bendX, item.y, LAYER_LEADER, 0)
    stampDash(r, bendX, item.y, tipX, y, LAYER_LEADER, phase)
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
  const style = opts.style ?? "dots"
  const leaders = opts.leaders !== false
  const statusRows = opts.statusRows ?? 0
  const maxRow = rows - statusRows
  if (!landReady) buildLand()

  out.cols = cols
  out.rows = rows
  out.labelCount = 0
  if (out.layers.length !== cols * rows) out.layers = new Uint8Array(cols * rows)
  else out.layers.fill(LAYER_NONE)

  const widthPx = cols * cw
  const heightPx = maxRow * lh
  // Callouts live in a gutter outside the limb, in either style: the sphere
  // gives up that width rather than having leaders run over the continents.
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
  const raster: Raster = { layers: out.layers, cols, rows: maxRow, cw, lh }

  if (style === "lines") {
    paintGraticule(raster, view)
    paintCoast(raster, view)
  } else {
    paintFill(raster, view, centerLon, centerLat)
  }
  paintRim(raster, view)
  paintNodes(raster, view, opts.clusters, style)
  if (leaders) paintLabels(out, raster, view, opts)

  return out
}

/** Fresh grid buffer; reuse it across frames to keep the loop allocation-free. */
export function createGlobeGrid(): GlobeGrid {
  return { cols: 0, rows: 0, layers: new Uint8Array(0), labels: [], labelCount: 0, cx: 0, cy: 0, r: 0 }
}
