import { useEffect, useRef } from "react"
import { resolveRamp, startStripedWaves, type StripedWavesHandle, type StripedWavesOptions } from "@/lib/stripedWaves"

export type WavesSettings = Pick<
  StripedWavesOptions,
  "palette" | "mirror" | "wires" | "grain" | "helixTurns" | "helixRadius" | "speed" | "hover" | "layout"
> & {
  /** Ramp KEY (e.g. "minimal"); the engine receives the resolved glyph string. */
  ramp?: string
}

/** Config holds a short ramp key; the engine wants the literal glyph string. */
function toEngine(s: WavesSettings): StripedWavesOptions {
  const { ramp, ...rest } = s
  return { ...rest, ramp: resolveRamp(ramp) }
}

/** Originkit-style double-helix wire bundle, mounted behind the terminal UI. */
export function StripedWavesBackground({
  settings, charMode = false, textGap = true, show = true,
}: {
  settings: WavesSettings
  charMode?: boolean
  textGap?: boolean
  show?: boolean
}) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const handle = useRef<StripedWavesHandle | null>(null)

  // Mount once (only `show` may tear it down). Runtime settings flow through
  // handle.update() in the effect below so the animation never restarts.
  useEffect(() => {
    if (!show || !canvas.current) return
    const h = startStripedWaves(canvas.current, { charMode, textGap, ...toEngine(settings) })
    handle.current = h
    return () => { h(); handle.current = null }
    // settings/charMode/textGap are applied via update() — not mount deps.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [show])

  useEffect(() => {
    handle.current?.update({ charMode, textGap, ...toEngine(settings) })
  }, [settings, charMode, textGap])

  if (!show) return null
  return <canvas ref={canvas} className="waves-canvas" aria-hidden />
}
