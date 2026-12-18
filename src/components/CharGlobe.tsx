import { useEffect, useMemo, useRef } from "react"
import { charMetrics } from "@/lib/charGrid"
import {
  createGlobeGrid,
  GLOBE_GLYPHS,
  GLOBE_INK,
  LAYER_GRID,
  LAYER_NODE_OFF,
  paintGlobe,
  viewportStatus,
  type GlobeCluster,
  type GlobeStyle,
} from "@/lib/charGlobe"

const FONT_STACK = "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace"
/**
 * The globe samples on a finer grid than the page. A full-size grid only has
 * ~800 cells, far too coarse to resolve a continent.
 *
 * One character cell is ~8.4 x 19 px. A 2 x 4 split lands on ~4.2 x 4.75 px
 * sub-cells, a dense near-square dot field. The glyph size is scaled down to
 * match (3px) so dots stay separate; the old 2 x 4 with 5px glyphs smeared
 * together. 1 x 3 (~8.4 x 6.3px) was the coarser setting before this.
 */
const SUBDIV_X = 2
const SUBDIV_Y = 4
/** Glyph size for the sub-grid. Slightly wider than a cell; a dot cannot collide. */
const SUB_FONT = 5
/** Nodes are drawn a step larger so a single marker is still findable. */
const NODE_FONT = 9
/** Callout labels sit outside the sphere at page-caption size. */
const LABEL_FONT = 10
/** Longitude drift per second while idle spinning is enabled. */
const SPIN_DEG_PER_SEC = 1.15
/** Redraw ceiling while spinning: 30fps keeps the slow rotation smooth. */
const FRAME_MS = 33
/**
 * Idle redraw interval. A static globe has nothing to animate, so repainting
 * thousands of glyphs 30x/s is pure waste. A slow tick keeps node online/offline
 * markers current without burning CPU; dragging always redraws in real time.
 */
const IDLE_FRAME_MS = 1000
const INITIAL_LON = 100
const INITIAL_LAT = 18
const LAT_LIMIT = 62

const wrapLon = (v: number) => ((v + 540) % 360) - 180
const clampLat = (v: number) => Math.min(LAT_LIMIT, Math.max(-LAT_LIMIT, v))

export function CharGlobe({
  clusters,
  rows = 18,
  style = "dots",
  leaders = true,
  spin = true,
  onFocus,
}: {
  clusters: GlobeCluster[]
  /** Grid rows to occupy. Height follows --lh, so it stays on the text baseline grid. */
  rows?: number
  /** Globe style. Currently a single filled-dot-matrix reading. */
  style?: GlobeStyle
  /** Callout labels in the side gutters, joined to their markers by a leader. */
  leaders?: boolean
  spin?: boolean
  onFocus?: () => void
}) {
  const hostRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const clustersRef = useRef(clusters)
  const spinRef = useRef(spin)
  clustersRef.current = clusters
  spinRef.current = spin

  // One raster buffer, painted and read in the same frame. The scanline wipe
  // briefly used a second buffer; that is gone — a single grid is simpler and
  // keeps drag latency at zero.
  const grid = useMemo(() => createGlobeGrid(), [])
  const glyphs = GLOBE_GLYPHS[style]

  // The ocean bed is screen-locked: every limb cell gets a dot whose glyph,
  // size and ink depend only on its screen position (orthographic z) and the
  // theme — not on longitude/latitude. Re-drawing ~3800 of these every spin
  // frame was the dominant cost (measured ~6000 fillText/frame). Cache the bed
  // into an offscreen canvas and rebuild only when geometry or theme changes;
  // each frame blits once and paints just the layers that actually move.
  const bedRef = useRef<HTMLCanvasElement | null>(null)

  useEffect(() => {
    const host = hostRef.current
    const canvas = canvasRef.current
    if (!host || !canvas) return
    const ctx = canvas.getContext("2d")
    if (!ctx) return

    const { cw, lh } = charMetrics()
    // Sub-grid: half a character wide, a quarter of a line tall.
    const cellW = cw / SUBDIV_X
    const cellH = lh / SUBDIV_Y
    const subRows = rows * SUBDIV_Y
    let cols = 0
    let frame = 0
    let lon = INITIAL_LON
    let lat = INITIAL_LAT
    let last = 0
    let dragging = false
    let lastX = 0
    let lastY = 0
    let dpr = Math.min(window.devicePixelRatio || 1, 2)
    // Two-letter codes are all the gutter has to hold; measured once per size.
    let labelWidth = 12
    let lastR = -1

    // Offscreen ocean bed. One canvas, reused; rebuilt only when its inputs
    // (size / theme ramp) change. bedKey folds those inputs into one string.
    const bed = bedRef.current ?? (bedRef.current = document.createElement("canvas"))
    const bedCtx = bed.getContext("2d")!
    let bedKey = ""
    let bedOcean: unknown = null

    const resize = () => {
      const width = host.clientWidth
      if (width < 40) return
      // The sphere is bounded by the panel height, not its width: past that the
      // extra columns would be empty canvas either side of the labels. Cap the
      // grid at what the drawing actually needs and let flex centre it.
      const maxRow = rows * SUBDIV_Y - SUBDIV_Y
      const sphereHalf = Math.max(0, (maxRow * cellH) / 2 - Math.max(cellW, cellH) * 0.35)
      // Only reserve canvas for the gutters when callouts are actually drawn.
      const gutter = leaders ? labelWidth + 26 : 0
      const wantHalf = sphereHalf + gutter + 10
      cols = Math.max(
        24,
        Math.min(Math.floor(width / cellW), Math.ceil((wantHalf * 2) / cellW)),
      )
      const cssW = cols * cellW
      const cssH = rows * lh
      dpr = Math.min(window.devicePixelRatio || 1, 2)
      canvas.width = Math.round(cssW * dpr)
      canvas.height = Math.round(cssH * dpr)
      canvas.style.width = `${cssW}px`
      canvas.style.height = `${cssH}px`
      ctx.font = `${LABEL_FONT}px ${FONT_STACK}`
      labelWidth = ctx.measureText("MM").width
      draw(performance.now(), true)
    }

    const draw = (now: number, force = false) => {
      const spinning = spinRef.current && !dragging
      // Static globe: throttle to the idle tick. Spinning: 30fps is plenty.
      const interval = spinning ? FRAME_MS : IDLE_FRAME_MS
      if (!force && now - last < interval) return
      const dt = last ? Math.min(120, now - last) : 0
      last = now
      if (cols < 24) return

      if (spinning) lon = wrapLon(lon + (SPIN_DEG_PER_SEC * dt) / 1000)

      paintGlobe(grid, {
        cols,
        rows: subRows,
        cw: cellW,
        lh: cellH,
        centerLon: lon,
        centerLat: lat,
        clusters: clustersRef.current,
        style,
        leaders,
        // Reserve the bottom line for the viewport status caption.
        statusRows: SUBDIV_Y,
        labelPad: leaders ? labelWidth + 26 : 0,
        labelWidth,
      })

      const { layers, shades, cx, cy, r } = grid
      // Publish the sphere's geometry for the text-avoidance mask. It reserves
      // exactly the circle the canvas painted, so the pond runs through the
      // rest of the panel instead of being held out of the whole canvas box.
      if (r !== lastR) {
        lastR = r
        canvas.style.setProperty("--globe-cx", `${cx}px`)
        canvas.style.setProperty("--globe-cy", `${cy}px`)
        canvas.style.setProperty("--globe-r", `${r}px`)
      }
      const width = cols * cellW
      const height = rows * lh
      const body = glyphs.body
      const ocean = body?.[LAYER_GRID]

      // The ocean bed depends only on screen geometry + theme ramp, both fixed
      // while spinning. Rebuild the offscreen copy only when one of those
      // changes; a frame then costs one blit instead of thousands of fillText.
      const nextBedKey = `${Math.round(width)}x${Math.round(height)}|${dpr}`
      // setGlobeTheme rebuilds the ramp arrays in place, so a changed ramp
      // object identity — not just its first colour — must invalidate the bed.
      if (nextBedKey !== bedKey || ocean !== bedOcean) {
        bedKey = nextBedKey
        bedOcean = ocean
        bed.width = canvas.width
        bed.height = canvas.height
        bedCtx.setTransform(dpr, 0, 0, dpr, 0, 0)
        bedCtx.clearRect(0, 0, width, height)
        bedCtx.textAlign = "center"
        bedCtx.textBaseline = "middle"
        if (ocean) {
          let bf = -1
          let bc = ""
          for (let y = 0; y < subRows; y += 1) {
            const py = y * cellH + cellH / 2
            for (let x = 0; x < cols; x += 1) {
              const i = y * cols + x
              // Every in-limb cell can be ocean at some rotation. paintFill
              // gives all of them an ocean shade before land raises the layer,
              // so cache a dot at each — a cell that later becomes land is
              // erased and overpainted in the moving pass below.
              if (layers[i] < LAYER_GRID) continue
              const band = shades[i]
              if (band >= ocean.chars.length) continue
              const f = ocean.fonts[band] ?? SUB_FONT
              if (f !== bf) { bf = f; bedCtx.font = `${f}px ${FONT_STACK}` }
              const c = ocean.colors[band] ?? glyphs.colors[LAYER_GRID]
              if (c !== bc) { bc = c; bedCtx.fillStyle = c }
              bedCtx.fillText(ocean.chars[band], x * cellW + cellW / 2, py)
            }
          }
        }
      }

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.clearRect(0, 0, width, height)
      // Blit the cached ocean first, then paint only the moving layers on top.
      // A cell upgraded from ocean to land must have its ∙ erased, so clear
      // just those cells before stamping the land glyph.
      ctx.drawImage(bed, 0, 0, width, height)
      let fontPx = -1
      let fillCol = ""
      const useFont = (px: number) => {
        if (px === fontPx) return
        fontPx = px
        ctx.font = `${px}px ${FONT_STACK}`
      }
      const useColor = (col: string) => {
        if (col === fillCol) return
        fillCol = col
        ctx.fillStyle = col
      }
      useFont(SUB_FONT)
      ctx.textAlign = "center"
      ctx.textBaseline = "middle"

      // Body layers carry a depth ramp; nodes, leaders and halo keep their
      // fixed glyph/ink so callouts never shimmer as the sphere turns.
      for (let y = 0; y < subRows; y += 1) {
        const py = y * cellH + cellH / 2
        for (let x = 0; x < cols; x += 1) {
          const i = y * cols + x
          const layer = layers[i]
          if (!layer || layer === LAYER_GRID) continue
          // This cell was an ocean dot in the blitted bed; erase it first.
          ctx.clearRect(x * cellW, y * cellH, cellW, cellH)
          const band = shades[i]
          const ramp = body?.[layer]
          if (ramp && band < ramp.chars.length) {
            useFont(ramp.fonts[band] ?? SUB_FONT)
            useColor(ramp.colors[band] ?? glyphs.colors[layer])
            ctx.fillText(ramp.chars[band], x * cellW + cellW / 2, py)
            continue
          }
          const isNode = layer >= LAYER_NODE_OFF
          useFont(isNode ? NODE_FONT : (glyphs.fonts?.[layer] ?? SUB_FONT))
          useColor(glyphs.colors[layer])
          ctx.fillText(glyphs.chars[layer], x * cellW + cellW / 2, py)
        }
      }

      // Callout labels: real type rather than glyphs, because two letters at a
      // 4px cell would be illegible. They sit in the reserved gutter, so they
      // never cover the sphere.
      if (leaders && grid.labelCount) {
        ctx.font = `${LABEL_FONT}px ${FONT_STACK}`
        for (let i = 0; i < grid.labelCount; i += 1) {
          const label = grid.labels[i]
          ctx.textAlign = label.anchor
          ctx.fillStyle = label.online ? GLOBE_INK.labelOn : GLOBE_INK.labelOff
          ctx.fillText(label.text, label.x, label.y)
        }
        ctx.textAlign = "center"
      }

      // Status line, back on the page's own 11px caption size.
      ctx.fillStyle = GLOBE_INK.status
      ctx.font = `11px ${FONT_STACK}`
      ctx.fillText(viewportStatus(lon, lat), width / 2, height - lh * 0.5)
    }

    const loop = () => {
      // Skip the work entirely in a background tab; the frame clock stops but
      // the spin resumes from where it was because `lon` is a closure value.
      if (!document.hidden) draw(performance.now())
      frame = requestAnimationFrame(loop)
    }

    const onPointerDown = (e: PointerEvent) => {
      dragging = true
      lastX = e.clientX
      lastY = e.clientY
      canvas.setPointerCapture(e.pointerId)
      canvas.style.cursor = "grabbing"
    }
    const onPointerMove = (e: PointerEvent) => {
      if (!dragging) return
      lon = wrapLon(lon - (e.clientX - lastX) * 0.42)
      lat = clampLat(lat + (e.clientY - lastY) * 0.32)
      lastX = e.clientX
      lastY = e.clientY
      // Repaint on every pointer event so dragging tracks the cursor exactly.
      draw(performance.now(), true)
    }
    const onPointerUp = () => {
      dragging = false
      canvas.style.cursor = "grab"
    }

    const observer = new ResizeObserver(resize)
    observer.observe(host)
    resize()

    canvas.addEventListener("pointerdown", onPointerDown)
    canvas.addEventListener("pointermove", onPointerMove)
    canvas.addEventListener("pointerup", onPointerUp)
    canvas.addEventListener("pointercancel", onPointerUp)
    frame = requestAnimationFrame(loop)

    return () => {
      cancelAnimationFrame(frame)
      observer.disconnect()
      canvas.removeEventListener("pointerdown", onPointerDown)
      canvas.removeEventListener("pointermove", onPointerMove)
      canvas.removeEventListener("pointerup", onPointerUp)
      canvas.removeEventListener("pointercancel", onPointerUp)
    }
  }, [grid, rows, style, leaders, glyphs])

  return (
    <div ref={hostRef} className="char-globe" data-pond-ignore onClick={onFocus}>
      <canvas ref={canvasRef} className="char-globe-canvas" data-char-block="disc" aria-label="节点分布字符地球" role="img" />
    </div>
  )
}
