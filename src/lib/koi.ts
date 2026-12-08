/** xiao.sh-style koi pond, mounted behind the terminal UI. */
import type { PondHandle } from "@/vendor/ascii-koi/index.js"

let engine: Promise<typeof import("@/vendor/ascii-koi/index.js")> | null = null
const loadEngine = () =>
  (engine ??= import("@/vendor/ascii-koi/index.js").catch((e: unknown) => {
    engine = null
    throw e
  }))

export function preloadKoi() {
  loadEngine().catch(() => {})
}

export function startKoi(canvas: HTMLCanvasElement, followMouse = false): () => void {
  let stopped = false
  let handle: PondHandle | null = null
  void loadEngine().then((mod) => {
    if (stopped) return
    mod.setKoiTheme(true)
    mod.setWaterTheme(true)
    mod.setWaterGlyphs()
    handle = mod.mountPond(canvas, {
      scene: (cols, rows) => new mod.KoiSim(cols, rows, cols < 64 ? 0.5 : 1),
      className: "koi",
      fps: 30,
      maxDpr: 1.5,
      ripples: true,
      ambient: 1,
      ignore: 'a, button, input, textarea, select, label, [role="button"], [data-pond-ignore]',
      followMouse,
    })
  })
  return () => {
    stopped = true
    handle?.destroy()
    handle = null
  }
}
