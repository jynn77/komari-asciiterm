import { useEffect, useMemo, useRef } from "react"
import { charMetrics } from "@/lib/charGrid"
import {
  createGlobeGrid,
  GLOBE_GLYPHS,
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
 * The split is asymmetric on purpose: a character cell is 8.4 x 19 px, so
 * halving the width and quartering the height lands on ~4.2 x 4.75 px
 * sub-cells — near enough to square that both the land fill and the stippled
 * coastline read as even lines instead of horizontal scan lines.
 */
const SUBDIV_X = 2
const SUBDIV_Y = 4
/** Glyph size for the sub-grid. Slightly wider than a cell; a dot cannot collide. */
const SUB_FONT = 5
/** Nodes are drawn a step larger so a single marker is still findable. */
const NODE_FONT = 9
/** Callout labels sit outside the sphere at page-caption size. */
const LABEL_FONT = 10
const LABEL_ON = "rgba(214,238,226,0.94)"
const LABEL_OFF = "rgba(128,146,138,0.78)"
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
  style = "dots",
  leaders = true,
  spin = true,
  onFocus,
}: {
  clusters: GlobeCluster[]
  /** Grid rows to occupy. Height follows --lh, so it stays on the text baseline grid. */
  rows?: number
  /** Drawing style: the filled dot matrix or the blueprint wireframe. */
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

  // Stable identity: the paint loop reads this instead of re-subscribing.
  const grid = useMemo(() => createGlobeGrid(), [])
  const glyphs = GLOBE_GLYPHS[style]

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
        style,
        leaders,
        // Reserve the bottom line for the viewport status caption.
        statusRows: SUBDIV_Y,
        labelPad: leaders ? labelWidth + 26 : 0,
        labelWidth,
      })

      const { layers } = grid
      // Publish the sphere's geometry for the text-avoidance mask. It reserves
      // exactly the circle the canvas painted, so the pond runs through the
      // rest of the panel instead of being held out of the whole canvas box.
      if (grid.r !== lastR) {
        lastR = grid.r
        canvas.style.setProperty("--globe-cx", `${grid.cx}px`)
        canvas.style.setProperty("--globe-cy", `${grid.cy}px`)
        canvas.style.setProperty("--globe-r", `${grid.r}px`)
      }
      const width = cols * cellW
      const height = rows * lh
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.clearRect(0, 0, width, height)
      let fontPx = -1
      const useFont = (px: number) => {
        if (px === fontPx) return
        fontPx = px
        ctx.font = `${px}px ${FONT_STACK}`
      }
      useFont(SUB_FONT)
      ctx.textAlign = "center"
      ctx.textBaseline = "middle"

      for (let y = 0; y < subRows; y += 1) {
        const py = y * cellH + cellH / 2
        for (let x = 0; x < cols; x += 1) {
          const layer = layers[y * cols + x]
          if (!layer) continue
          const isNode = layer >= LAYER_NODE_OFF
          useFont(isNode ? NODE_FONT : (glyphs.fonts?.[layer] ?? SUB_FONT))
          ctx.fillStyle = glyphs.colors[layer]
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
          ctx.fillStyle = label.online ? LABEL_ON : LABEL_OFF
          ctx.fillText(label.text, label.x, label.y)
        }
        ctx.textAlign = "center"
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
  }, [grid, rows, style, leaders, glyphs])

  return (
    <div ref={hostRef} className="char-globe" onClick={onFocus}>
      <canvas ref={canvasRef} className="char-globe-canvas" data-char-block="disc" aria-label="节点分布字符地球" role="img" />
    </div>
  )
}
