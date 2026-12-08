type Tone = "ok" | "warn" | "hot" | "muted"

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
      <span className="bar-bracket">[</span>
      <span className="bar-fill">{"█".repeat(filled)}</span>
      <span className="bar-empty">{"░".repeat(width - filled)}</span>
      <span className="bar-bracket">]</span>
    </span>
  )
}

export function toneFor(value: number): Tone {
  if (value >= 90) return "hot"
  if (value >= 70) return "warn"
  return "ok"
}
