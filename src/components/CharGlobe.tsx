import { useEffect, useMemo, useRef } from "react"
import { charMetrics } from "@/lib/charGrid"
import {
  createGlobeGrid,
  GLYPH_CHARS,
  GLYPH_COLORS,
  GLYPH_NODE_OFF,
  paintGlobe,
  viewportStatus,
  type GlobeCluster,
} from "@/lib/charGlobe"

const FONT_STACK = "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace"
/**
 * The globe samples on a finer grid than the page. A full-size grid only has
 * ~800 cells, far too coarse to resolve a continent.
 *
 * The split is asymmetric on purpose: a character cell is 8.4 x 19 px, so
 * halving the width and quartering the height lands on ~4.2 x 4.75 px
 * sub-cells — near enough to square that the land reads as an even dot matrix
 * instead of horizontal scan lines.
 */
const SUBDIV_X = 2
const SUBDIV_Y = 4
/** Glyph size for the sub-grid. Slightly wider than a cell; a dot cannot collide. */
const SUB_FONT = 6
/** Nodes are drawn a step larger so a single marker is still findable. */
const NODE_FONT = 9
/** Longitude drift per second while idle. */
const SPIN_DEG_PER_SEC = 1.15
/** Redraw ceiling: the sphere turns ~1°/s, so 15 fps already reads as smooth. */
const FRAME_MS = 66
const INITIAL_LON = 100
const INITIAL_LAT = 18
const LAT_LIMIT = 62

const wrapLon = (v: number) => ((v + 540) % 360) - 180
const clampLat = (v: number) => Math.min(LAT_LIMIT, Math.max(-LAT_LIMIT, v))

export function CharGlobe({
  clusters,
  rows = 18,
  spin = true,
  onFocus,
}: {
  clusters: GlobeCluster[]
  /** Grid rows to occupy. Height follows --lh, so it stays on the text baseline grid. */
  rows?: number
  spin?: boolean
  onFocus?: () => void
}) {
  const hostRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const clustersRef = useRef(clusters)
  const spinRef = useRef(spin)
  clustersRef.current = clusters
  spinRef.current = spin

  // Stable identity: the paint loop reads this instead of re-subscribing.
  const grid = useMemo(() => createGlobeGrid(), [])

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

    const resize = () => {
      const width = host.clientWidth
      if (width < 40) return
      cols = Math.max(24, Math.floor(width / cellW))
      const cssW = cols * cellW
      const cssH = rows * lh
      dpr = Math.min(window.devicePixelRatio || 1, 2)
      canvas.width = Math.round(cssW * dpr)
      canvas.height = Math.round(cssH * dpr)
      canvas.style.width = `${cssW}px`
      canvas.style.height = `${cssH}px`
      draw(performance.now(), true)
    }

    const draw = (now: number, force = false) => {
      if (!force && now - last < FRAME_MS) return
      const dt = last ? Math.min(120, now - last) : 0
      last = now
      if (cols < 24) return
      if (spinRef.current && !dragging) lon = wrapLon(lon + (SPIN_DEG_PER_SEC * dt) / 1000)

      paintGlobe(grid, {
        cols,
        rows: subRows,
        cw: cellW,
        lh: cellH,
        centerLon: lon,
        centerLat: lat,
        clusters: clustersRef.current,
        // Reserve the bottom line for the viewport status caption.
        statusRows: SUBDIV_Y,
      })

      const { layers } = grid
      const width = cols * cellW
      const height = rows * lh
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.clearRect(0, 0, width, height)
      ctx.font = `${SUB_FONT}px ${FONT_STACK}`
      ctx.textAlign = "center"
      ctx.textBaseline = "middle"

      for (let y = 0; y < subRows; y += 1) {
        const py = y * cellH + cellH / 2
        for (let x = 0; x < cols; x += 1) {
          const layer = layers[y * cols + x]
          if (!layer) continue
          const isNode = layer >= GLYPH_NODE_OFF
          if (isNode) {
            ctx.font = `${NODE_FONT}px ${FONT_STACK}`
            ctx.fillStyle = GLYPH_COLORS[layer]
            ctx.fillText(GLYPH_CHARS[layer], x * cellW + cellW / 2, py)
            ctx.font = `${SUB_FONT}px ${FONT_STACK}`
            continue
          }
          ctx.fillStyle = GLYPH_COLORS[layer]
          ctx.fillText(GLYPH_CHARS[layer], x * cellW + cellW / 2, py)
        }
      }

      // Status line, back on the page's own 11px caption size.
      ctx.fillStyle = "rgba(122,140,132,0.8)"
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
  }, [grid, rows])

  return (
    <div ref={hostRef} className="char-globe" data-char-block onClick={onFocus}>
      <canvas ref={canvasRef} className="char-globe-canvas" aria-label="节点分布字符地球" role="img" />
    </div>
  )
}
