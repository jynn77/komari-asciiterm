import { useMemo, useRef, useState } from "react"
import type { Node } from "@/lib/api"
import { bytes, pad, percent, speed, truncate, uptime } from "@/lib/format"
import { Bar, toneFor } from "./Bar"

/** Tone the water characters next to this row: 1 ok, 2 warn, 3 hot, 4 offline. */
function charTone(n: Node): number {
  if (!n.online) return 4
  const cpu = n.metrics?.cpu ?? 0
  if (cpu >= 90) return 3
  if (cpu >= 70) return 2
  return 1
}

export function NodeTable({ nodes, onSelect, selectedId }: {
  nodes: Node[]
  onSelect: (id: number) => void
  selectedId?: number
}) {
  const [query, setQuery] = useState("")
  // Where the pointer went down, so a drag can be told apart from a click.
  const press = useRef<{ x: number; y: number } | null>(null)
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return nodes
    return nodes.filter((n) => [n.name, n.group, n.country, n.os, n.cpu_name].some((v) => (v ?? "").toLowerCase().includes(q)))
  }, [nodes, query])

  return (
    <div className="node-table-wrap">
      <div className="table-toolbar">
        <span className="muted">filter</span>
        <span className="prompt">&gt;</span>
        <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="name / region / group / os" aria-label="筛选节点" />
        <span className="toolbar-count">{filtered.length}/{nodes.length}</span>
      </div>
      <div className="node-table" role="table" aria-label="节点列表">
        <div className="node-row node-row-head" role="row">
          <span>#</span><span>NODE</span><span className="col-reg">REG</span><span>CPU</span><span className="col-mem">MEM</span><span className="col-disk">DISK</span><span className="col-net">NET ↓/↑</span><span className="col-up">UP</span>
        </div>
        {filtered.map((n, i) => {
          const m = n.metrics
          const cpu = m?.cpu ?? 0
          const mem = percent(m?.mem_used, m?.mem_total || n.mem_total)
          const disk = percent(m?.disk_used, m?.disk_total || n.disk_total)
          return (
            <button
              type="button"
              role="row"
              key={n.id}
              className={`node-row ${n.online ? "is-online" : "is-offline"} ${selectedId === n.id ? "is-selected" : ""}`}
              data-char-tone={charTone(n)}
              onPointerDown={(e) => { press.current = { x: e.clientX, y: e.clientY } }}
              onClick={(e) => {
                // A drag still reports a click when it ends inside the element.
                // Selecting a value — or just swiping across a row — must not
                // navigate; only a press that stayed put does. Keyboard
                // activation arrives with detail 0 and no coordinates.
                const from = press.current
                const moved = from ? Math.hypot(e.clientX - from.x, e.clientY - from.y) : 0
                if (e.detail !== 0 && (moved > 4 || !getSelection()?.isCollapsed)) return
                onSelect(n.id)
              }}
              title={`${n.name} · ${n.online ? "在线" : "离线"}`}
            >
              <span className="row-index">{selectedId === n.id ? ">" : pad(String(i + 1), 2)}</span>
              <span className="node-name">
                <span className="status-dot">{n.online ? "●" : "○"}</span>
                <span className="node-name-text">{truncate(n.name, 24)}</span>
              </span>
              <span className="node-region col-reg">[{n.country || "??"}]</span>
              <span className="node-meter">
                <Bar value={cpu} width={7} tone={n.online ? toneFor(cpu) : "muted"} />
                <span className="meter-value">{n.online ? `${Math.round(cpu)}%` : "—"}</span>
              </span>
              <span className="node-meter col-mem">
                <Bar value={mem} width={7} tone={n.online ? toneFor(mem) : "muted"} />
                <span className="meter-value">{n.online ? `${Math.round(mem)}%` : "—"}</span>
              </span>
              <span className="node-meter col-disk">
                <Bar value={disk} width={7} tone={n.online ? toneFor(disk) : "muted"} />
                <span className="meter-value">{n.online ? `${Math.round(disk)}%` : "—"}</span>
              </span>
              <span className="node-net col-net">{n.online && m ? `${speed(m.net_rx)} ${speed(m.net_tx)}` : "—"}</span>
              <span className="node-uptime col-up">{n.online && m ? uptime(m.uptime) : "—"}</span>
            </button>
          )
        })}
        {!filtered.length && <div className="table-empty">┌─ no nodes matched ─────────────────────┐</div>}
      </div>
      <div className="table-legend">
        <span><i className="legend-ok">●</i> online</span>
        <span><i className="legend-off">○</i> offline</span>
        <span className="legend-total">Σ {bytes(nodes.reduce((sum, n) => sum + (n.metrics?.net_rx ?? 0), 0))}/s ↓</span>
      </div>
    </div>
  )
}
