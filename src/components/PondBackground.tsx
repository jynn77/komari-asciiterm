import { useEffect, useRef } from "react"
import { startKoi } from "@/lib/koi"

export function PondBackground({ show, follow, charMode, hideKoi = false, waterGlyphs = "classic", textGap = true, showLily = false, koiSize = 1 }: {
  show: boolean
  follow: boolean
  charMode?: boolean
  /** Narrow-screen `no_koi`: keep the water, drop the swimmers. */
  hideKoi?: boolean
  /** Ambient water field glyph set. */
  waterGlyphs?: "classic" | "braille"
  /** Full-character mode: leave one fully-clear cell beside each word. */
  textGap?: boolean
  /** Draw the lily pads and flower. */
  showLily?: boolean
  /** Overall koi size multiplier. */
  koiSize?: number
}) {
  const canvas = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    if (!show || !canvas.current) return
    return startKoi(canvas.current, { followMouse: follow, charMode, hideKoi, waterGlyphs, textGap, showLily, koiSize })
  }, [show, follow, charMode, hideKoi, waterGlyphs, textGap, showLily, koiSize])
  if (!show) return null
  return <canvas ref={canvas} className="pond-canvas" aria-hidden />
}
