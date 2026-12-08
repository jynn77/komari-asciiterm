import type { ThemeHistory, ThemePingPoint } from "@/lib/komari"
import { carryForward, slotCount } from "@/lib/latency"
import { latency } from "@/lib/format"

function toneOf(value: number | null | undefined): "none" | "ok" | "warn" | "hot" | "timeout" {
  if (value === undefined) return "none"
  if (value === null) return "timeout"
  if (value >= 250) return "hot"
  if (value >= 100) return "warn"
  return "ok"
}

/* Block glyphs are full-cell: a run of `░▒▓` paints a solid band as tall as the
   line, which reads as a wall rather than as a trace. The lower blocks keep the
   same advance width and baseline, so the grid is unchanged, but each cell only
   inks its bottom fraction — the strip becomes a hairline where a link is fine
   and grows taller where it isn't, which is the shape the eye should catch. */
const GLYPH = { none: "·", ok: "▂", warn: "▃", hot: "▄", timeout: "▅" }

function seriesOf(points: ThemePingPoint[], taskId: number, start: number, end: number, count: number) {
  const bucket = (end - start) / count
  const slots: (number | null | undefined)[] = Array.from({ length: count }, () => undefined)
  for (const p of points) {
    if (p.task_id !== taskId || p.ts < start || p.ts > end) continue
    const index = Math.max(0, Math.min(count - 1, Math.floor((p.ts - start) / bucket)))
    slots[index] = p.latency
  }
  return carryForward(slots).slots
}

export function PingGrid({ history, hours, loading }: {
  history: ThemeHistory | null
  hours: number
  loading?: boolean
}) {
  if (loading) return <div className="ping-loading">┌─ sampling latency … ─────────────────────┐</div>
  const probes = history?.probes ?? {}
  const ping = history?.ping ?? []
  if (!Object.keys(probes).length) {
    return <div className="ping-empty">no ping tasks configured · 请在 Komari 后台添加延迟监控任务</div>
  }
  const end = Math.max(...ping.map((p) => p.ts), Math.floor(Date.now() / 1000))
  const start = end - hours * 3600
  const count = slotCount(history?.step, hours)

  return (
    <div className="ping-grid">
      {Object.entries(probes).map(([id, name]) => {
        const points = ping.filter((p) => p.task_id === Number(id))
        const slots = seriesOf(points, Number(id), start, end, count)
        const latest = [...slots].reverse().find((v) => v !== undefined) ?? null
        const loss = history?.loss?.[id]
        return (
          <div className="ping-line" key={id}>
            <span className="ping-name">{name}</span>
            <span className="ping-cells" aria-label={`${name} 延迟趋势`}>
              {slots.map((v, i) => {
                const tone = toneOf(v)
                return <span key={i} className={`ping-cell tone-${tone}`} title={v === null ? "超时" : v === undefined ? "无数据" : latency(v)}>{GLYPH[tone]}</span>
              })}
            </span>
            <span className={`ping-value tone-${toneOf(latest)}`}>{latency(latest)}</span>
            <span className="ping-loss">{typeof loss === "number" ? `${loss.toFixed(1)}%` : "—"}</span>
          </div>
        )
      })}
      <div className="ping-axis"><span>-{hours}h</span><span>now</span></div>
    </div>
  )
}
