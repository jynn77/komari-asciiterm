/**
 * Text-avoidance mask for full-character mode.
 *
 * Ported from the technique used on xiao.sh: walk every text node in the
 * content layer, convert each word's client rect into character-grid cells,
 * mark them occupied, then dilate into a halo. The pond renderer skips
 * occupied cells entirely, so the water characters flow *around* the words
 * instead of sitting behind them. Rebuilt only when the DOM changes.
 */
import { type CharMetrics } from "./charGrid"

/** 0 = open water, 1 = text (clear), 2 = halo (dim / data-tinted), 3 = pane (water window), 4 = gap (clear margin beside text). */
export const CELL_WATER = 0
export const CELL_TEXT = 1
export const CELL_HALO = 2
export const CELL_PANE = 3
export const CELL_GAP = 4

const GAP_FILL = 2 // bridge runs of blank cells shorter than this between words
const HALO_SPAN = 1 // dim water characters this many cells either side of a word
const TEXT_GAP_SPAN = 1 // fully-clear cells immediately beside a word, before the halo

/** Tone carried by halo cells near a node row: 0 neutral, 1 ok, 2 warn, 3 hot, 4 offline. */
export type CharTone = 0 | 1 | 2 | 3 | 4

const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v)

export class CharMask {
  mask = new Uint8Array(0)
  tones = new Uint8Array(0)
  cols = 0
  rows = 0

  private dirty = true
  private metrics: CharMetrics
  private root: HTMLElement
  private canvas: HTMLCanvasElement
  private textGap: boolean
  private observer: MutationObserver | null = null
  private resizeObserver: ResizeObserver | null = null
  private raf = 0
  private lastBuild = 0

  constructor(root: HTMLElement, canvas: HTMLCanvasElement, metrics: CharMetrics, textGap = true) {
    this.root = root
    this.canvas = canvas
    this.metrics = metrics
    this.textGap = textGap
    this.observer = new MutationObserver(() => this.invalidate())
    this.observer.observe(root, { subtree: true, childList: true, characterData: true, attributes: true })
    this.resizeObserver = new ResizeObserver(() => this.invalidate())
    this.resizeObserver.observe(root)
    addEventListener("resize", this.invalidate)
    addEventListener("scroll", this.invalidate, { passive: true })
    addEventListener("input", this.invalidate, true)
    document.fonts?.ready?.then(() => this.invalidate()).catch(() => {})
  }

  setMetrics(m: CharMetrics) {
    this.metrics = m
    this.invalidate()
  }

  invalidate = () => {
    this.dirty = true
  }

  destroy() {
    this.observer?.disconnect()
    this.resizeObserver?.disconnect()
    removeEventListener("resize", this.invalidate)
    removeEventListener("scroll", this.invalidate)
    removeEventListener("input", this.invalidate, true)
    cancelAnimationFrame(this.raf)
    this.observer = null
    this.resizeObserver = null
  }

  /** Called from the render loop; cheap unless something actually changed. */
  refresh(cols: number, rows: number, now: number): void {
    if (cols !== this.cols || rows !== this.rows) {
      this.cols = cols
      this.rows = rows
      this.mask = new Uint8Array(cols * rows)
      this.tones = new Uint8Array(cols * rows)
      this.dirty = true
    }
    if (!this.dirty || now - this.lastBuild < 90) return
    this.dirty = false
    this.lastBuild = now
    this.build()
  }

  private build() {
    const { cols, rows } = this
    const { cw, lh } = this.metrics
    const mask = this.mask
    const tones = this.tones
    mask.fill(CELL_WATER)
    tones.fill(0)
    if (!cols || !rows || !cw || !lh) return

    const base = this.canvas.getBoundingClientRect()
    const mark = (r: DOMRect, tone: CharTone = 0) => {
      if (r.width <= 0.5 || r.height <= 0.5) return
      const left = Math.max(r.left, base.left)
      const right = Math.min(r.right, base.right)
      const top = Math.max(r.top, base.top)
      const bottom = Math.min(r.bottom, base.bottom)
      if (right - left <= 0.5 || bottom - top <= 0.5) return
      const x0 = clamp(Math.floor((left - base.left + cw * 0.25) / cw), 0, cols - 1)
      const x1 = clamp(Math.floor((right - base.left - cw * 0.25) / cw), 0, cols - 1)
      const y0 = clamp(Math.floor((top - base.top + lh * 0.25) / lh), 0, rows - 1)
      const y1 = clamp(Math.floor((bottom - base.top - lh * 0.25) / lh), 0, rows - 1)
      for (let y = y0; y <= y1; y += 1) {
        for (let x = x0; x <= x1; x += 1) {
          const i = y * cols + x
          mask[i] = CELL_TEXT
          if (tone) tones[i] = tone
        }
      }
    }

    // 1. Every word in the content layer, measured with Range so wrapped lines
    //    and inline spans each get their own rect. Rects are clamped to the
    //    text's own host box: a clipped rule (a 400-char `─` run) must not
    //    punch a hole across the whole viewport.
    const walker = document.createTreeWalker(this.root, NodeFilter.SHOW_TEXT)
    const range = document.createRange()
    const words = /\S+/g
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const text = node.nodeValue
      if (!text || !text.trim()) continue
      // A pane's glyphs are invisible placeholders (see step 4b): clearing the
      // water behind them is what would punch a hole in the track, and the pane
      // pass marks those cells itself.
      if (node.parentElement?.closest("[data-water-pane]")) continue
      const host = node.parentElement
      const hb = host?.getBoundingClientRect()
      const tone = (host?.closest<HTMLElement>("[data-char-tone]")?.dataset.charTone ?? "0") as CharTone | "0"
      const t = (Number(tone) || 0) as CharTone
      words.lastIndex = 0
      let m: RegExpExecArray | null
      while ((m = words.exec(text))) {
        range.setStart(node, m.index)
        range.setEnd(node, m.index + m[0].length)
        for (const rect of range.getClientRects()) {
          const c = hb
            ? new DOMRect(
                Math.max(rect.left, hb.left),
                Math.max(rect.top, hb.top),
                Math.min(rect.right, hb.right) - Math.max(rect.left, hb.left),
                Math.min(rect.bottom, hb.bottom) - Math.max(rect.top, hb.top),
              )
            : rect
          mark(c, t)
        }
      }
    }

    // 2. Inputs have no text nodes; reserve the width of their value/placeholder.
    for (const input of this.root.querySelectorAll<HTMLInputElement>("input")) {
      const text = input.value || input.placeholder || ""
      const r = input.getBoundingClientRect()
      mark(new DOMRect(r.x, r.y, Math.min(r.width, (text.length + 1) * cw), r.height))
    }

    // 3. Blocks that paint their own glyph grid (the character globe) reserve
    //    their box, otherwise the water threads between their cells.
    //    A `disc` block is a sphere: only the circle it actually covers is
    //    reserved, so the pond keeps flowing around it instead of the whole
    //    canvas leaving a dry rectangle in the water.
    const markDisc = (cx: number, cy: number, rad: number) => {
      const x0 = clamp(Math.floor((cx - rad - base.left) / cw), 0, cols - 1)
      const x1 = clamp(Math.ceil((cx + rad - base.left) / cw), 0, cols - 1)
      const y0 = clamp(Math.floor((cy - rad - base.top) / lh), 0, rows - 1)
      const y1 = clamp(Math.ceil((cy + rad - base.top) / lh), 0, rows - 1)
      const r2 = (rad + 1) * (rad + 1)
      for (let y = y0; y <= y1; y += 1) {
        const dy = base.top + (y + 0.5) * lh - cy
        for (let x = x0; x <= x1; x += 1) {
          const dx = base.left + (x + 0.5) * cw - cx
          if (dx * dx + dy * dy <= r2) mask[y * cols + x] = CELL_TEXT
        }
      }
    }
    for (const el of this.root.querySelectorAll<HTMLElement>("[data-char-block]")) {
      if (el.dataset.charBlock !== "disc") {
        mark(el.getBoundingClientRect())
        continue
      }
      const box = el.getBoundingClientRect()
      const cs = getComputedStyle(el)
      const px = (name: string, fallback: number) => {
        const v = parseFloat(cs.getPropertyValue(name))
        return Number.isFinite(v) ? v : fallback
      }
      // The sphere publishes its own centre and radius in CSS px, so the mask
      // reserves the exact circle the canvas drew, not a guessed inset.
      markDisc(
        box.left + px("--globe-cx", box.width / 2),
        box.top + px("--globe-cy", box.height / 2),
        px("--globe-r", Math.min(box.width, box.height) / 2),
      )
    }

    // 4. Any remaining element that still paints a background or a border is
    //    solid, so the water must clear behind it too.
    for (const el of this.root.querySelectorAll<HTMLElement>("*")) {
      const s = el.style
      const opaque = (s.background && s.background !== "transparent") ||
        (s.backgroundColor && s.backgroundColor !== "transparent") || !!s.border
      if (opaque) mark(el.getBoundingClientRect())
    }

    // 4b. Panes: the empty half of a meter is a window, not a gap. It wins over
    //     the text and halo around it, so the same water that fills the page
    //     also fills the track — the bar ends where its fill ends, and nothing
    //     is painted over the surface behind it. Laid on its own bounds, since
    //     `mark()` pads a quarter cell and that padding would eat the first and
    //     last cell of a seven-cell track.
    for (const el of this.root.querySelectorAll<HTMLElement>("[data-water-pane]")) {
      const r = el.getBoundingClientRect()
      if (r.width <= 0.5 || r.height <= 0.5) continue
      const x0 = clamp(Math.round((r.left - base.left) / cw), 0, cols - 1)
      const x1 = clamp(Math.round((r.right - base.left) / cw) - 1, 0, cols - 1)
      let y0: number
      let y1: number
      if (el.dataset.waterPane === "line") {
        // A panel rule is exactly one row tall; pin it to the row its centre
        // falls on so the pane can't spill into the body row below it.
        const row = clamp(Math.floor((r.top + r.height / 2 - base.top) / lh), 0, rows - 1)
        y0 = row
        y1 = row
      } else {
        y0 = clamp(Math.floor((r.top - base.top + lh * 0.25) / lh), 0, rows - 1)
        y1 = clamp(Math.floor((r.bottom - base.top - lh * 0.25) / lh), 0, rows - 1)
      }
      if (x1 < x0) continue
      for (let y = y0; y <= y1; y += 1) {
        for (let x = x0; x <= x1; x += 1) mask[y * cols + x] = CELL_PANE
      }
    }

    // 5. Dilate: fill short gaps between words on the same line, and mark the
    //    cells either side. With textGap on, the whole band beside a word is a
    //    fully-clear gap — no water glyph AND no halo — so the node row's data
    //    tone cannot tint characters next to the text. With it off, the halo
    //    hugs the word and picks up the tone as before.
    const span = this.textGap ? TEXT_GAP_SPAN + HALO_SPAN : HALO_SPAN
    for (let y = 0; y < rows; y += 1) {
      const off = y * cols
      let last = -1
      for (let x = 0; x < cols; x += 1) {
        if (mask[off + x] !== CELL_TEXT) continue
        if (x - last - 1 <= GAP_FILL) {
          for (let k = Math.max(0, last + 1); k < x; k += 1) {
            if (mask[off + k] === CELL_TEXT || mask[off + k] === CELL_PANE) continue
            if (this.textGap) mask[off + k] = CELL_GAP
            else mask[off + k] ||= CELL_HALO
          }
        }
        for (let k = Math.max(0, x - span); k <= Math.min(cols - 1, x + span); k += 1) {
          if (k === x) continue
          const v = mask[off + k]
          if (v === CELL_TEXT || v === CELL_PANE) continue
          // textGap: every cell in the band is a clear gap, never a tinted halo.
          if (this.textGap) mask[off + k] = CELL_GAP
          else mask[off + k] ||= CELL_HALO
        }
        last = x
      }
      // spread the tone across the whole line's halo
      let rowTone: CharTone = 0
      for (let x = 0; x < cols; x += 1) {
        if (tones[off + x]) { rowTone = Math.max(rowTone, tones[off + x]) as CharTone; break }
      }
      if (rowTone) {
        for (let x = 0; x < cols; x += 1) {
          if (mask[off + x] === CELL_HALO) tones[off + x] = rowTone
        }
      }
    }
  }
}
