export type Tone = "ok" | "cool" | "warn" | "hot" | "muted"

/**
 * `▆` is the meter's only glyph: lower three-quarters of a cell, so a run of
 * them reads as one solid bar with a flat base and — unlike `█` or `░` — leaves
 * a sliver of the cell above untouched, which keeps the water showing through.
 * The empty part of the track is the same glyph in a much darker ink, so the
 * bar keeps a constant width and the number after it never shifts.
 */
const CELL = "\u2586"

export function Bar({ value, width = 10, tone = "ok", label }: {
  value: number
  width?: number
  tone?: Tone
  label?: string
}) {
  const pct = Math.max(0, Math.min(100, Number.isFinite(value) ? value : 0))
  const filled = Math.round((pct / 100) * width)
  return (
    <span className={`ascii-bar tone-${tone}`} aria-label={label ?? `${Math.round(pct)}%`}>
      <span className="bar-fill">{CELL.repeat(filled)}</span>
      <span className="bar-empty">{CELL.repeat(width - filled)}</span>
    </span>
  )
}

/**
 * Load colour runs green → blue → yellow → red. Four bands, not three: a single
 * jump from green to red leaves everything between 50% and 90% reading as
 * "fine", and the blue band also keeps the meters from being a wall of one hue.
 */
export function toneFor(value: number): Tone {
  if (value >= 88) return "hot"
  if (value >= 70) return "warn"
  if (value >= 50) return "cool"
  return "ok"
}
