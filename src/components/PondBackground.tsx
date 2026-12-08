import { useEffect, useRef } from "react"
import { startKoi } from "@/lib/koi"

export function PondBackground({ show, follow }: { show: boolean; follow: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    if (!show || !canvas.current) return
    return startKoi(canvas.current, follow)
  }, [show, follow])
  if (!show) return null
  return <canvas ref={canvas} className="pond-canvas" aria-hidden />
}
