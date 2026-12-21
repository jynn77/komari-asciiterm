import { useEffect, useRef, useState } from "react"

/**
 * Xbox Labs' "1024 EXPERIMENTS" readout effect, adapted to node names.
 * On hover the text decodes left-to-right from a symbol ramp into its real
 * value, then keeps a light per-character flicker while the pointer stays.
 * Online names decode to the node name (green); offline names decode to
 * "OFFLINE" over a red plate.
 */
const GLYPHS = "·:+=*#%01<>/"
const glyph = () => GLYPHS[(Math.random() * GLYPHS.length) | 0]

export function ScrambleName({ name, online, active = false }: {
  name: string
  online: boolean
  /** Keyboard-selected rows share the pointer-hover decode effect. */
  active?: boolean
}) {
  const [hover, setHover] = useState(false)
  const [shown, setShown] = useState("")
  const raf = useRef(0)
  // Hovering with the pointer OR being the keyboard cursor both light the name.
  const on = hover || active
  // The word the decoding animation converges to while active.
  const target = online ? name : "OFFLINE"

  useEffect(() => {
    cancelAnimationFrame(raf.current)
    if (!on) {
      setShown(name)
      return
    }
    const start = performance.now()
    const dur = 420
    const chars = Array.from(target)
    let last = ""
    const frame = (now: number) => {
      const p = Math.min(1, (now - start) / dur)
      const reveal = Math.floor(p * chars.length)
      let out = chars.slice(0, reveal).join("")
      for (let i = reveal; i < chars.length; i++) out += chars[i] === " " ? " " : glyph()
      if (p >= 1) {
        // Hover: an occasional single glyph slips, like a live readout.
        if (Math.random() < 0.12 && chars.length) {
          const c = [...chars]
          const k = (Math.random() * c.length) | 0
          if (c[k] !== " ") {
            c[k] = glyph()
            out = c.join("")
          }
        } else {
          out = target
        }
      }
      if (out !== last) {
        last = out
        setShown(out)
      }
      raf.current = requestAnimationFrame(frame)
    }
    raf.current = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(raf.current)
  }, [on, online, target, name])

  return (
    <span
      className={`node-name-text${on ? (online ? " is-scrambling" : " is-offline-hover") : ""}`}
      aria-label={name}
      onPointerEnter={() => setHover(true)}
      onPointerLeave={() => setHover(false)}
    >
      {shown || name}
    </span>
  )
}
