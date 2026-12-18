import { CharMask } from "./charMask"
import { charMetrics } from "./charGrid"

type RGB = [number, number, number]

/**
 * Named three-stop palettes. The settings panel lists these by key so a user
 * can switch the filament colours at runtime without editing source. Every
 * entry has a dark and a light trio — the light one is a deeper ink so the
 * filaments stay legible on the pale paper sheet.
 */
export const WAVE_PALETTES: Record<string, { dark: RGB[]; light: RGB[] }> = {
  // Default: green → cyan → blue (what the user asked to replace jade-ink with).
  greenCyanBlue: {
    dark: [[0x1f, 0x9e, 0x7a], [0x2f, 0xb9, 0xc4], [0x4a, 0x8c, 0xe8]],
    light: [[0x14, 0x6e, 0x5e], [0x12, 0x6e, 0x82], [0x2f, 0x4a, 0x96]],
  },
  // Previous theme-matched jade ink.
  jadeInk: {
    dark: [[0x0e, 0x3a, 0x38], [0x1f, 0x9e, 0x7a], [0x43, 0xf0, 0x8a]],
    light: [[0x14, 0x4a, 0x46], [0x12, 0x6e, 0x5e], [0x0f, 0x76, 0x6e]],
  },
  // Original Originkit preset.
  violet: {
    dark: [[0x2a, 0x5c, 0xf0], [0xa0, 0x3a, 0xff], [0x2e, 0x8c, 0xff]],
    light: [[0x1a, 0x2f, 0x6e], [0x52, 0x1a, 0x96], [0x12, 0x45, 0x86]],
  },
  // Violet tuned to the light sheet's lavender/purple ink, with a matching
  // dark variant so it reads on both sheets.
  lavender: {
    dark: [[0x52, 0x1a, 0x96], [0x8b, 0x3a, 0xff], [0xc0, 0x6a, 0xf0]],
    light: [[0x4a, 0x2a, 0x7a], [0x6f, 0x4f, 0x8e], [0x8f, 0x5f, 0xb8]],
  },
  // Hot terminal amber.
  ember: {
    dark: [[0x8a, 0x3a, 0x0e], [0xe0, 0x7a, 0x1f], [0xff, 0xc0, 0x3a]],
    light: [[0x7a, 0x3a, 0x12], [0xa0, 0x54, 0x18], [0x8a, 0x66, 0x1f]],
  },
  // Cold monochrome ice.
  ice: {
    dark: [[0x1a, 0x4a, 0x6e], [0x3a, 0x9e, 0xc4], [0x9a, 0xe8, 0xff]],
    light: [[0x1a, 0x3a, 0x52], [0x2f, 0x6e, 0x8a], [0x2a, 0x7a, 0x9e]],
  },
}

export const WAVE_PALETTE_KEYS = Object.keys(WAVE_PALETTES)

export type StripedWavesOptions = {
  /** Character cell height in px. 8 matches the fine-filament look. */
  grain?: number
  /** Filaments per strand (the ribbon is split into two winding strands). */
  wires?: number
  /** Animation speed multiplier. */
  speed?: number
  /** Pointer stir strength; 0 disables the hover/ripple interaction. */
  hover?: number
  /** Full-character mode: clear cells behind words. */
  charMode?: boolean
  /** Leave a clean cell beside each word. */
  textGap?: boolean
  /** Intensity ramp, dark→bright. */
  ramp?: string
  /** Named palette key from WAVE_PALETTES. */
  palette?: string
  /** Turn count of the double helix. */
  helixTurns?: number
  /** Helix radius as a fraction of the half-height. */
  helixRadius?: number
  /** Mirror the whole ribbon left↔right. */
  mirror?: boolean
  /** Main line: "helix" winds two strands (default); "ribbon" is the plain single strand. */
  layout?: "helix" | "ribbon"
}

export type StripedWavesHandle = (() => void) & {
  /** Update any setting at runtime without remounting the canvas. */
  update: (next: Partial<StripedWavesOptions>) => void
}

/**
 * Character ramps keyed by a short id. The manifest stores the KEY (its select
 * options are comma-separated, so storing the glyph strings themselves — many
 * contain commas — would break parsing); resolveRamp maps key → glyph string.
 */
export const WAVE_RAMPS: Record<string, string> = {
  minimal: "  .:+*#@",       // shipped default — few levels, clean
  dots: " .·:;+*#%@",        // current · with the mid dot
  classic: " .:-=+*#%@",     // classic horizontal strokes
  fine: " .,:;i1tfLCG08@",   // fine strokes
  round: " .·:,;oO0@",       // rounded rings
  blocks: " ▁▂▃▄▅▆▇█",  // block/bars
  wave: " .'\\\"~=+*#%@",   // slashes and waves
  mixed: " .:-~=+ox*#%@",    // mixed with rings and crosses
}
export const WAVE_RAMP_KEYS = Object.keys(WAVE_RAMPS)
const DEFAULT_RAMP_KEY = "minimal"
/** Accept a known key, or a literal ramp string for backwards compatibility. */
export function resolveRamp(key?: string): string {
  if (!key) return WAVE_RAMPS[DEFAULT_RAMP_KEY]
  return WAVE_RAMPS[key] ?? (key.length ? key : WAVE_RAMPS[DEFAULT_RAMP_KEY])
}

const DEFAULT_RAMP = WAVE_RAMPS[DEFAULT_RAMP_KEY]
const LV = 12
const CB = 10

const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v)

/** Three-stop palette, cycled once across the bundle (u in [0,1]). */
function palette(u: number, stops: RGB[]): RGB {
  const p = clamp(u, 0, 1) * 2
  const i = Math.min(1, Math.floor(p))
  const f = p - i
  const a = stops[i], b = stops[i + 1]
  return [
    a[0] + (b[0] - a[0]) * f,
    a[1] + (b[1] - a[1]) * f,
    a[2] + (b[2] - a[2]) * f,
  ]
}

export function startStripedWaves(
  canvas: HTMLCanvasElement,
  options: StripedWavesOptions = {},
): StripedWavesHandle {
  const {
    grain = 7,
    wires = 4,
    speed = 1,
    hover = 1,
    charMode = false,
    textGap = true,
    ramp = DEFAULT_RAMP,
    palette: paletteKey = "greenCyanBlue",
    helixTurns = 3,
    helixRadius = 0.11,
    mirror = true,
    layout = "helix",
  } = options

  const ctx = canvas.getContext("2d", { alpha: false })
  if (!ctx) {
    const noop = (() => {}) as StripedWavesHandle
    noop.update = () => {}
    return noop
  }

  const readLight = () => document.documentElement.dataset.mode === "light"
  const readBg = () => getComputedStyle(document.documentElement).getPropertyValue("--bg").trim() || "#0A0A0A"
  let light = readLight()
  let bg = readBg()

  // Mutable settings — the settings panel calls handle.update() to change any
  // of these in place, so the animation keeps its phase and never remounts.
  const cfg = {
    grain, wires, speed, hover, charMode, textGap, ramp, paletteKey,
    helixTurns, helixRadius, mirror, layout,
  }
  // Grain changes the cell size, so the mask has to be rebuilt on update.
  let mask: CharMask | null = null
  let maskRoot: HTMLElement | null = null
  function buildMask() {
    if (mask) { mask.destroy(); mask = null }
    if (!cfg.charMode) return
    const root = maskRoot ?? document.querySelector<HTMLElement>(".terminal-shell")
    if (!root) return
    maskRoot = root
    const base = charMetrics()
    // The mask must share the renderer's cell size, otherwise it clears the
    // wrong cells and filaments sit on top of the words instead of flowing
    // around them.
    mask = new CharMask(root, canvas, { ...base, cw: cfg.grain * 0.62, lh: cfg.grain }, cfg.textGap)
  }
  buildMask()
  const cleanups: (() => void)[] = [() => { if (mask) mask.destroy() }]

  let W = 0, H = 0, cols = 0, rows = 0, cw = 0, ch = 0
  let t = 0, last = performance.now(), raf = 0, stopped = false
  const ptr = { x: 0, y: 0, tx: 0, ty: 0, pres: 0 }

  let acc = new Float32Array(0)
  let hue = new Float32Array(0)

  // Two style banks per (colour bucket, level): slot 0 is the untouched
  // original curve used everywhere except under the pointer; slot 1 is only
  // used for light-mode cells inside the hover halo. Keeping them separate
  // means the idle/static look is byte-for-byte what it was before.
  const styles: string[] = []
  const styleIndex = (cb: number, lv: number, slot: number) => (cb * LV + (lv - 1)) * 2 + slot
  function buildStyles() {
    styles.length = 0
    const pal = WAVE_PALETTES[cfg.paletteKey] ?? WAVE_PALETTES.greenCyanBlue
    const stops = pal[light ? "light" : "dark"]
    // The bright end of each palette (its dark-sheet stops) is the theme's
    // saturated colour. On the pale sheet that reads as "lit up", so the
    // hover bank borrows these instead of mixing toward white (bleaches out)
    // or toward black (reads as a burnt-in line).
    const brightStops = pal.dark
    for (let cb = 0; cb < CB; cb++) {
      const [r0, g0, b0] = palette(cb / (CB - 1), stops)
      const [br0, bg0, bb0] = palette(cb / (CB - 1), brightStops)
      for (let lv = 1; lv <= LV; lv++) {
        const L = lv / LV
        const white = Math.pow(L, 3.6) * 0.88
        const r = (r0 + (255 - r0) * white) | 0
        const g = (g0 + (255 - g0) * white) | 0
        const b = (b0 + (255 - b0) * white) | 0
        const a = light ? Math.min(0.92, 0.24 + L * 0.82) : Math.min(1, 0.30 + L * 1.0)
        styles[styleIndex(cb, lv, 0)] = `rgba(${r},${g},${b},${a.toFixed(2)})`

        // Hover bank. Dark mode had no visibility problem (white on black is
        // already brighter), so it reuses slot 0. Light mode uses the theme's
        // saturated bright colour, nudged a little deeper so it still reads on
        // a near-white sheet, with alpha rising by level.
        if (light) {
          const k = 0.82
          const ha = Math.min(1, 0.50 + L * 0.50)
          styles[styleIndex(cb, lv, 1)] = `rgba(${(br0 * k) | 0},${(bg0 * k) | 0},${(bb0 * k) | 0},${ha.toFixed(2)})`
        } else {
          styles[styleIndex(cb, lv, 1)] = styles[styleIndex(cb, lv, 0)]
        }
      }
    }
  }
  buildStyles()

  function resize() {
    W = innerWidth
    H = innerHeight
    const dpr = Math.min(1.5, devicePixelRatio || 1)
    canvas.width = Math.round(W * dpr)
    canvas.height = Math.round(H * dpr)
    canvas.style.width = W + "px"
    canvas.style.height = H + "px"
    ctx!.setTransform(dpr, 0, 0, dpr, 0, 0)
    ch = cfg.grain
    cw = cfg.grain * 0.62
    cols = Math.ceil(W / cw)
    rows = Math.ceil(H / ch)
    const n = cols * rows
    if (acc.length !== n) {
      acc = new Float32Array(n)
      hue = new Float32Array(n)
    }
    for (let i = 0; i < n; i++) { acc[i] = 0; hue[i] = 0 }
    buildMask()
  }
  resize()

  const onResize = () => resize()
  const onPointer = (e: PointerEvent) => {
    ptr.tx = e.clientX / W
    ptr.ty = e.clientY / H
  }
  addEventListener("resize", onResize)
  addEventListener("pointermove", onPointer, { passive: true })

  const themeWatch = new MutationObserver(() => {
    const next = readLight()
    if (next !== light) {
      light = next
      bg = readBg()
      buildStyles()
    }
  })
  themeWatch.observe(document.documentElement, { attributes: true, attributeFilter: ["data-mode", "data-tone"] })

  const buckets: number[][] = Array.from({ length: CB * LV * 2 }, () => [])
  const STEPS = 1100

  function frame(now: number) {
    if (stopped) return
    const dt = Math.min(0.05, (now - last) / 1000)
    last = now
    t += dt * cfg.speed * 0.62

    ptr.x += (ptr.tx - ptr.x) * Math.min(1, dt * 6)
    ptr.y += (ptr.ty - ptr.y) * Math.min(1, dt * 6)
    ptr.pres += (((ptr.tx || ptr.ty) ? 1 : 0) - ptr.pres) * Math.min(1, dt * 3)

    ctx!.fillStyle = bg
    ctx!.fillRect(0, 0, W, H)
    const n = cols * rows
    for (let i = 0; i < n; i++) { acc[i] = 0; hue[i] = 0 }
    for (let i = 0; i < buckets.length; i++) buckets[i].length = 0

    if (mask) mask.refresh(cols, rows, now)
    const mm = mask && mask.cols === cols && mask.rows === rows ? mask : null

    // Wire bundle. x runs -1.6..1.6, y is -1..1 (canvas y grows downward).
    // Two layouts share this loop:
    //   helix  — two strands wind ±π around the S centre line (double helix).
    //   ribbon — one plain strand, the original Striped-Waves weave.
    const hoverX = ptr.x * W, hoverY = ptr.y * H
    const hoverR = 0.18 * Math.min(W, H)
    const wires = Math.max(1, cfg.wires)
    const helix = cfg.layout === "helix"
    const strands = helix ? 2 : 1
    for (let side = 0; side < strands; side++) {
      const sPhase = side * Math.PI
      for (let w = 0; w < wires; w++) {
        const u = wires === 1 ? 0 : (w / (wires - 1)) * 2 - 1  // -1..1 across the bundle
        const phase = u * 1.7
        for (let s = 0; s <= STEPS; s++) {
          const f = s / STEPS
          const x = -1.6 + 3.2 * f
          const cy = 0.60 - 1.22 * f + 0.46 * Math.sin(f * Math.PI * 1.2)
          const xn = x / 1.6
          const theta = f * cfg.helixTurns * Math.PI * 2 + t * 0.9 + sPhase
          const hy = helix ? cfg.helixRadius * Math.cos(theta) : 0
          const hz = helix ? cfg.helixRadius * Math.sin(theta) : 0
          const spread = 0.05 + 0.62 * xn * xn
          const tw = xn * Math.PI * 1.55 + 0.55 + t * 0.16
          const nx = Math.cos(tw), ny = Math.sin(tw)
          const off = u * spread
          const wave = 0.052 * Math.sin(x * 2.3 + t * 0.9 + phase)
            + 0.034 * Math.sin(x * 3.7 - t * 0.7 + phase * 1.6)
            + 0.024 * Math.sin(x * 6.1 + t * 1.2 + phase * 0.7)
          const px = x + nx * off * 0.82
          const py = cy + hy + ny * off + wave
          const z = helix
            ? clamp((hz / (cfg.helixRadius || 1)) * 0.35 + (ny + 1) * 0.35, 0, 1)
            : (ny + 1) * 0.5
          const waist = Math.exp(-xn * xn * 9)
          const weight = (0.75 + z * 1.75) * (1 + waist * 2.2)

          // Mirror flips the final screen x (the ribbon is symmetric under
          // traversal order, so reversing f alone would change nothing).
          const normX = (px / 1.6 + 1) * 0.5
          const sx = (cfg.mirror ? 1 - normX : normX) * W
          const sy = ((py + 1) * 0.5) * H
          if (sx < 0 || sx >= W || sy < 0 || sy >= H) continue
          const gx = (sx / cw) | 0
          const gy = (sy / ch) | 0
          const gi = gy * cols + gx
          if (mm) {
            const cell = mm.mask[gi]
            if (cell === 1 || cell === 4) continue
          }
          let a = weight
          if (cfg.hover > 0 && ptr.pres > 0.01) {
            const dx = sx - hoverX, dy = sy - hoverY
            a *= 1 + cfg.hover * ptr.pres * 1.6 * Math.exp(-(dx * dx + dy * dy) / (hoverR * hoverR))
          }
          acc[gi] += a
          // Helix: hue picks the front/back strand; ribbon: hue rides across
          // the bundle so the green→cyan→blue ramp shows across the filaments.
          hue[gi] += a * (helix ? (side ? 0.24 : 0.76) * (0.7 + 0.3 * (u + 1) * 0.5) : (u + 1) * 0.5)
        }
      }
    }

    // Glyph pass: intensity → ramp level, mean hue → colour bucket.
    for (let gy = 0; gy < rows; gy++) {
      for (let gx = 0; gx < cols; gx++) {
        const gi = gy * cols + gx
        const a = acc[gi]
        if (a <= 0.01) continue
        let level = 1 - Math.exp(-a * 0.11)
        if (mm && mm.mask[gi] === 2) level *= 0.5
        if (level < 0.1) continue
        const hv = hue[gi] / a
        const lv = clamp(Math.round(level * LV), 1, LV)
        const cb = clamp(Math.round(hv * (CB - 1)), 0, CB - 1)
        const rampIdx = Math.min(cfg.ramp.length - 1, Math.round(level * (cfg.ramp.length - 1)))
        // Only light-mode cells near the pointer take the dark-ink bank; the
        // rest of the screen keeps the exact original styling.
        let slot = 0
        if (light && cfg.hover > 0 && ptr.pres > 0.01) {
          const dx = (gx + 0.5) * cw - hoverX, dy = (gy + 0.5) * ch - hoverY
          const infl = cfg.hover * ptr.pres * Math.exp(-(dx * dx + dy * dy) / (hoverR * hoverR))
          if (infl > 0.12) slot = 1
        }
        buckets[styleIndex(cb, lv, slot)].push(gx * cw, gy * ch, rampIdx)
      }
    }

    ctx!.font = ch * 0.98 + "px ui-monospace, Menlo, Consolas, monospace"
    ctx!.textBaseline = "top"
    for (let cb = 0; cb < CB; cb++) {
      for (let lv = 1; lv <= LV; lv++) {
        for (let slot = 0; slot < 2; slot++) {
          const si = styleIndex(cb, lv, slot)
          const arr = buckets[si]
          if (!arr.length) continue
          ctx!.fillStyle = styles[si]
          for (let i = 0; i < arr.length; i += 3) ctx!.fillText(cfg.ramp[arr[i + 2]], arr[i], arr[i + 1])
        }
      }
    }
    raf = requestAnimationFrame(frame)
  }
  raf = requestAnimationFrame(frame)

  const update = (next: Partial<StripedWavesOptions>) => {
    let needResize = false
    let needMask = false
    let needStyles = false
    if (next.grain !== undefined && next.grain !== cfg.grain) { cfg.grain = next.grain; needResize = true }
    if (next.wires !== undefined) cfg.wires = next.wires
    if (next.speed !== undefined) cfg.speed = next.speed
    if (next.hover !== undefined) cfg.hover = next.hover
    if (next.ramp !== undefined && next.ramp.length) cfg.ramp = next.ramp
    if (next.helixTurns !== undefined) cfg.helixTurns = next.helixTurns
    if (next.helixRadius !== undefined) cfg.helixRadius = next.helixRadius
    if (next.mirror !== undefined) cfg.mirror = next.mirror
    if (next.layout !== undefined) cfg.layout = next.layout
    if (next.palette !== undefined && next.palette !== cfg.paletteKey) {
      cfg.paletteKey = next.palette
      needStyles = true
    }
    if (next.charMode !== undefined && next.charMode !== cfg.charMode) { cfg.charMode = next.charMode; needMask = true }
    if (next.textGap !== undefined && next.textGap !== cfg.textGap) { cfg.textGap = next.textGap; needMask = true }
    if (needResize) resize()
    else if (needMask) buildMask()
    if (needStyles) buildStyles()
  }

  const destroy = () => {
    stopped = true
    cancelAnimationFrame(raf)
    removeEventListener("resize", onResize)
    removeEventListener("pointermove", onPointer)
    themeWatch.disconnect()
    for (const fn of cleanups) fn()
  }
  // Callable cleanup (every existing caller does `stop = startStripedWaves()`),
  // with an extra .update() for the live settings panel.
  const handle = destroy as StripedWavesHandle
  handle.update = update
  return handle
}
