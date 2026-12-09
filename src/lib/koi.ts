/** xiao.sh-style koi pond, mounted behind the terminal UI. */
import type { PondHandle } from "@/vendor/ascii-koi/index.js"
import { charMetrics } from "./charGrid"
import { CharMask } from "./charMask"

let engine: Promise<typeof import("@/vendor/ascii-koi/index.js")> | null = null
const loadEngine = () =>
  (engine ??= import("@/vendor/ascii-koi/index.js").catch((e: unknown) => {
    engine = null
    throw e
  }))

export function preloadKoi() {
  loadEngine().catch(() => {})
}

export type KoiOptions = {
  followMouse?: boolean
  /** Full-character mode: content and water share one character grid. */
  charMode?: boolean
  /** Narrow-screen `no_koi`: draw the water field but no swimmers. */
  hideKoi?: boolean
}

export function startKoi(canvas: HTMLCanvasElement, options: KoiOptions = {}): () => void {
  let stopped = false
  let handle: PondHandle | null = null
  let mask: CharMask | null = null
  const cleanups: (() => void)[] = []
  const { followMouse = false, charMode = false, hideKoi = false } = options

  void loadEngine().then((mod) => {
    if (stopped) return
    // The palette follows the document, it is not hardcoded. The glyph tables
    // are snapshots of the palette, so they have to be rebuilt on every swap,
    // not just once: a theme change that only re-read the colours leaves grey
    // characters on white. Same three sheets as komari-btop.
    const readMode = (): "dark" | "lavender" | "paper" => {
      const root = document.documentElement
      if (root.dataset.mode !== "light") return "dark"
      return root.dataset.tone === "paper" ? "paper" : "lavender"
    }
    const applyTheme = () => {
      const mode = readMode()
      mod.setKoiTheme(mode)
      mod.setWaterTheme(mode)
      mod.setWaterGlyphs()
    }
    applyTheme()
    const themeWatch = new MutationObserver(applyTheme)
    themeWatch.observe(document.documentElement, { attributes: true, attributeFilter: ["data-mode", "data-tone"] })
    cleanups.push(() => themeWatch.disconnect())

    if (charMode) {
      const root = document.querySelector<HTMLElement>(".terminal-shell")
      if (root) mask = new CharMask(root, canvas, charMetrics())
    }

    handle = mod.mountPond(canvas, {
      // In full-character mode the koi are one more layer of text, so keep them
      // smaller — at full size the bright `#` blocks out-shout the content.
      // A plain Pond has no `cell()` layer, so the renderer paints only the
      // surface glyphs: narrow-screen `no_koi` keeps the water, drops the fish.
      scene: hideKoi
        ? (cols, rows) => new mod.Pond(cols, rows)
        : (cols, rows) => new mod.KoiSim(cols, rows, cols < 64 ? 0.5 : charMode ? 0.72 : 1),
      className: "koi",
      fps: 30,
      maxDpr: 1.5,
      ripples: true,
      ambient: 1,
      ignore: 'a, button, input, textarea, select, label, [role="button"], [data-pond-ignore]',
      followMouse,
      ...(mask
        ? {
            grid: () => charMetrics(),
            charMask: mask,
          }
        : {}),
    })
  })
  return () => {
    stopped = true
    for (const fn of cleanups) fn()
    handle?.destroy()
    handle = null
    mask?.destroy()
    mask = null
  }
}
