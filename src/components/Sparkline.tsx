import type { Tone } from "./Bar"

const LEVELS = "▁▂▃▄▅▆▇█"

export function Sparkline({ values, width = 24, tone = "ok" }: {
  values: readonly number[]
  width?: number
  tone?: Tone
}) {
  if (!values.length) return <span className={`sparkline tone-${tone}`}>{"─".repeat(width)}</span>
  const recent = values.slice(-width)
  const min = Math.min(...recent)
  const max = Math.max(...recent)
  const span = max - min || 1
  const chars = recent.map((v) => LEVELS[Math.max(0, Math.min(LEVELS.length - 1, Math.round(((v - min) / span) * (LEVELS.length - 1))))])
  const padded = "─".repeat(Math.max(0, width - chars.length)) + chars.join("")
  return <span className={`sparkline tone-${tone}`}>{padded}</span>
}
