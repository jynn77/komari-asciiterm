type Tone = "ok" | "warn" | "hot" | "muted"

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

export function toneFor(value: number): Tone {
  if (value >= 90) return "hot"
  if (value >= 70) return "warn"
  return "ok"
}
