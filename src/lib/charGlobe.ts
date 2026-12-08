/**
 * Character-cell globe.
 *
 * The blueprint theme draws its map as an SVG wireframe. Here the same idea is
 * expressed in the pond's own vocabulary: an orthographic projection is
 * rasterised straight onto a character grid, so the map is made of glyphs and
 * shares the page's palette.
 *
 * Two decisions make it readable at this resolution:
 *
 * 1. Land is *filled*, not outlined. An outline of ~1.5k vertices collapses
 *    into scattered specks on a grid this coarse; a filled dot matrix reads as
 *    a continent, which is what the reference theme actually looks like.
 * 2. The fill comes from a pre-baked 1° land/sea bitmap. Filling per-frame from
 *    the polygons would need point-in-polygon tests or fragile clipping across
 *    the date line; inverting the projection and looking up a bitmap is O(cells)
 *    and handles the seam for free.
 */
import { COUNTRY_COORDS } from "@/vendor/globe/country-coords"
import { WORLD_OUTLINES, type LonLat } from "@/vendor/globe/world-outlines"

const DEG = Math.PI / 180

/** Paint order. A higher layer overwrites a lower one; 0 is empty. */
export const GLYPH_NONE = 0
export const GLYPH_GRID = 1
export const GLYPH_LAND = 2
export const GLYPH_GLOW = 3
export const GLYPH_RIM = 4
export const GLYPH_NODE_OFF = 5
export const GLYPH_NODE_ON = 6

/**
 * One glyph per layer. Land uses a bullet rather than a middle dot: at 6px the
 * dot's 1px stem disappears on a 1x display, while the bullet still holds shape.
 */
export const GLYPH_CHARS = ["", ".", "\u2022", "\u00b7", "\u00b7", "\u25cb", "\u25cf"]

/**
 * Layer -> colour. Ink-green tiers: the graticule sits near the noise floor,
 * land reads as a mid-tone dot matrix, the rim catches light, and nodes are the
 * only saturated marks on the sphere.
 */
export const GLYPH_COLORS = [
  "transparent",
  "rgba(56,110,88,0.75)",
  "rgba(108,186,150,0.95)",
  "rgba(67,240,138,0.22)",
  "rgba(168,214,190,1)",
  "rgba(128,146,138,0.85)",
  "#43f08a",
]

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
  /** Rows reserved at the bottom for the status line (default 0). */
  statusRows?: number
}

/** Screen-space tolerance for a graticule line, in CSS px. */
const GRID_TOL_X = 1.9
const GRID_TOL_Y = 2.4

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
  const statusRows = opts.statusRows ?? 0
  if (!landReady) buildLand()

  out.cols = cols
  out.rows = rows
  if (out.layers.length !== cols * rows) out.layers = new Uint8Array(cols * rows)
  else out.layers.fill(GLYPH_NONE)

  const layers = out.layers
  const widthPx = cols * cw
  const heightPx = (rows - statusRows) * lh
  const r = Math.max(0, Math.min(widthPx, heightPx) / 2 - Math.max(cw, lh) * 0.4)
  const cx = widthPx / 2
  const cy = heightPx / 2
  out.cx = cx
  out.cy = cy
  out.r = r
  if (r < 8) return out

  const lat0 = centerLat * DEG
  const sinLat0 = Math.sin(lat0)
  const cosLat0 = Math.cos(lat0)
  const maxRow = rows - statusRows

  // 1. Invert the projection cell by cell: one lookup gives land, sea or a
  //    graticule line, and the depth falls out of the same radius.
  for (let row = 0; row < maxRow; row += 1) {
    const yNorm = (cy - (row + 0.5) * lh) / r
    if (yNorm > 1 || yNorm < -1) continue
    const rowOff = row * cols
    for (let col = 0; col < cols; col += 1) {
      const xNorm = ((col + 0.5) * cw - cx) / r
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
        const sinLat = cosC * sinLat0 + (yNorm * sinC * cosLat0) / rho
        latDeg = Math.asin(sinLat > 1 ? 1 : sinLat < -1 ? -1 : sinLat) / DEG
        lonDeg =
          centerLon +
          Math.atan2(xNorm * sinC, rho * cosC * cosLat0 - yNorm * sinC * sinLat0) / DEG
      }

      if (isLand(lonDeg, latDeg)) {
        layers[rowOff + col] = GLYPH_LAND
        continue
      }

      // Graticule: compare the angular offset against its on-screen length, so
      // meridians do not crowd together near the poles.
      const nearLon = Math.round(lonDeg / 30) * 30
      const meridians = r * Math.cos(latDeg * DEG) * Math.abs(lonDeg - nearLon) * DEG
      const nearLat = Math.round(latDeg / 30) * 30
      const parallels = r * Math.abs(latDeg - nearLat) * DEG
      if (meridians < GRID_TOL_X || parallels < GRID_TOL_Y) layers[rowOff + col] = GLYPH_GRID
    }
  }

  // 2. Rim: a ring of glyphs on the limb, so the sphere reads as a body even
  //    where an ocean leaves the interior empty.
  const rimSteps = Math.max(64, Math.round((2 * Math.PI * r) / Math.min(cw, lh)))
  for (let k = 0; k < rimSteps; k += 1) {
    const a = (k / rimSteps) * Math.PI * 2
    const col = Math.floor((cx + r * Math.cos(a)) / cw)
    const row = Math.floor((cy + r * Math.sin(a)) / lh)
    if (col < 0 || col >= cols || row < 0 || row >= maxRow) continue
    layers[row * cols + col] = GLYPH_RIM
  }

  // 3. Nodes, projected forward from their country centroid.
  const cosL = Math.cos(centerLon * DEG)
  const sinL = Math.sin(centerLon * DEG)
  const cosP = cosLat0
  const sinP = sinLat0
  for (const cluster of opts.clusters) {
    const coord = COUNTRY_COORDS[cluster.code]
    if (!coord) continue
    const phi = coord[0] * DEG
    const lambda = coord[1] * DEG
    const cosPhi = Math.cos(phi)
    const vx = cosPhi * Math.cos(lambda)
    const vy = Math.sin(phi)
    const vz = cosPhi * Math.sin(lambda)
    const x1 = vx * cosL - vz * sinL
    const z1 = vx * sinL + vz * cosL
    const y2 = vy * cosP - z1 * sinP
    const z2 = vy * sinP + z1 * cosP
    // Markers past the limb would pile up on the edge; skip them.
    if (z2 <= 0.1) continue
    const px = cx + r * x1
    const py = cy - r * y2
    const col = Math.floor(px / cw)
    const row = Math.floor(py / lh)
    if (col < 0 || col >= cols || row < 0 || row >= maxRow) continue
    // Halo so a lone marker still reads against the dot matrix.
    for (const [ox, oy] of HALO_CELLS) {
      const hx = col + ox
      const hy = row + oy
      if (hx < 0 || hx >= cols || hy < 0 || hy >= maxRow) continue
      const i = hy * cols + hx
      if (layers[i] < GLYPH_GLOW) layers[i] = GLYPH_GLOW
    }
    layers[row * cols + col] = cluster.online > 0 ? GLYPH_NODE_ON : GLYPH_NODE_OFF
  }

  return out
}

/** Four orthogonal neighbours, used to glow a node's surrounding cells. */
const HALO_CELLS: ReadonlyArray<readonly [number, number]> = [[-1, 0], [1, 0], [0, -1], [0, 1]]

/** Fresh grid buffer; reuse it across frames to keep the loop allocation-free. */
export function createGlobeGrid(): GlobeGrid {
  return { cols: 0, rows: 0, layers: new Uint8Array(0), cx: 0, cy: 0, r: 0 }
}
