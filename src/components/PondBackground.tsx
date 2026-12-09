import { useEffect, useRef } from "react"
import { startKoi } from "@/lib/koi"

export function PondBackground({ show, follow, charMode, hideKoi = false }: {
  show: boolean
  follow: boolean
  charMode?: boolean
  /** Narrow-screen `no_koi`: keep the water, drop the swimmers. */
  hideKoi?: boolean
}) {
  const canvas = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    if (!show || !canvas.current) return
    return startKoi(canvas.current, { followMouse: follow, charMode, hideKoi })
  }, [show, follow, charMode, hideKoi])
  if (!show) return null
  return <canvas ref={canvas} className="pond-canvas" aria-hidden />
}
