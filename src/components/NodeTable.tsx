import { useEffect, useMemo, useRef, useState } from "react"
import type { Node } from "@/lib/api"
import { bytes, pad, percent, speed, truncate, uptime } from "@/lib/format"
import { Bar, toneFor } from "./Bar"
import { ScrambleName } from "./ScrambleName"

/** Tone the water characters next to this row: 1 ok, 2 warn, 3 hot, 4 offline. */
function charTone(n: Node): number {
  if (!n.online) return 4
  const cpu = n.metrics?.cpu ?? 0
  if (cpu >= 90) return 3
  if (cpu >= 70) return 2
  return 1
}

/**
 * Names are a mix of `hk-01`, `新加坡` and `德-法兰克福`, so the collator is
 * told to be numeric (`hk-2` before `hk-10`) and to read han characters by
 * pinyin rather than by code point.
 */
const collator = new Intl.Collator("zh-Hans-CN", { numeric: true, sensitivity: "base" })

type SortKey = "weight" | "name" | "country"

const SORTS: { key: SortKey; label: string; hint: string }[] = [
  { key: "weight", label: "default", hint: "后台顺序：在线优先，再按权重" },
  { key: "name", label: "name", hint: "按名字排序（拼音）" },
  { key: "country", label: "reg", hint: "按国家/地区排序" },
]

export function NodeTable({ nodes, onSelect }: {
  nodes: Node[]
  onSelect: (id: number) => void
}) {
  const [query, setQuery] = useState("")
  const [sort, setSort] = useState<{ key: SortKey; desc: boolean }>({ key: "weight", desc: false })
  // The keyboard cursor is an index into `rows` — the same ordered, filtered
  // list the table paints. Keeping it here (rather than as a raw index into
  // the unsorted API list in App) is what makes ↑↓ walk the visible order.
  const [cursor, setCursor] = useState(0)
  // Only light the decode after the visitor actually used the keys; otherwise
  // row 0 would flicker forever on page load.
  const [navActive, setNavActive] = useState(false)
  const navScrolled = useRef(false)
  const selectedRef = useRef<HTMLButtonElement>(null)
  // Where the pointer went down, so a drag can be told apart from a click.
  const press = useRef<{ x: number; y: number } | null>(null)
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return nodes
    return nodes.filter((n) => [n.name, n.group, n.country, n.os, n.cpu_name].some((v) => (v ?? "").toLowerCase().includes(q)))
  }, [nodes, query])
  const rows = useMemo(() => {
    const dir = sort.desc ? -1 : 1
    const cmp = (a: Node, b: Node) => {
      if (sort.key === "name") return collator.compare(a.name, b.name)
      if (sort.key === "country") return collator.compare(a.country || "\uffff", b.country || "\uffff")
      // Same rule as Komari's own UI: online first, then `weight` ascending,
      // then id. `/api/nodes` hands the nodes over in database order, which is
      // why the bare list never matched the admin panel.
      if (a.online !== b.online) return a.online ? -1 : 1
      return a.sort - b.sort || a.id - b.id
    }
    return [...filtered].sort((a, b) => cmp(a, b) * dir)
  }, [filtered, sort])
  const pick = (key: SortKey) => setSort((s) => (s.key === key ? { key, desc: !s.desc } : { key, desc: false }))
  // Clamp so a filter that shrinks the list never leaves the cursor dangling.
  const cursorIndex = Math.min(cursor, Math.max(0, rows.length - 1))

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null
      if (target && /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)) return
      if (e.metaKey || e.ctrlKey || e.altKey) return
      if (e.key === "ArrowDown") {
        e.preventDefault()
        setNavActive(true)
        navScrolled.current = true
        setCursor((i) => Math.min(rows.length - 1, Math.min(i, rows.length - 1) + 1))
      } else if (e.key === "ArrowUp") {
        e.preventDefault()
        setNavActive(true)
        navScrolled.current = true
        setCursor((i) => Math.max(0, Math.min(i, rows.length - 1) - 1))
      } else if (e.key === "Enter") {
        // A focused row/button owns its own Enter — let the browser activate it.
        if (target && /^(BUTTON|A)$/.test(target.tagName)) return
        e.preventDefault()
        const node = rows[Math.min(cursor, rows.length - 1)]
        if (node) onSelect(node.id)
      }
    }
    addEventListener("keydown", onKey)
    return () => removeEventListener("keydown", onKey)
  }, [rows, cursor, onSelect])

  // Keep the keyboard cursor in view when walking a long list.
  useEffect(() => {
    if (!navScrolled.current) return
    navScrolled.current = false
    selectedRef.current?.scrollIntoView({ block: "nearest" })
  }, [cursorIndex])

  return (
    <div className="node-table-wrap">
      <div className="table-toolbar">
        <span className="muted">filter</span>
        <span className="prompt">&gt;</span>
        <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="name / region / group / os" aria-label="筛选节点" />
        <span className="sort-group" role="group" aria-label="排序">
          <span className="muted">sort</span>
          {SORTS.map((s) => {
            const active = sort.key === s.key
            return (
              <button
                type="button"
                key={s.key}
                className={`sort-btn${active ? " is-active" : ""}`}
                aria-pressed={active}
                onClick={() => pick(s.key)}
                title={s.hint}
              >
                {s.label}
                {active && <i className="sort-arrow">{sort.desc ? "↓" : "↑"}</i>}
              </button>
            )
          })}
        </span>
        <span className="toolbar-count">{rows.length}/{nodes.length}</span>
      </div>
      <div className="node-table" role="table" aria-label="节点列表">
        <div className="node-row node-row-head" role="row">
          <span className="col-idx">#</span><span className="col-node">REG NODE</span><span className="col-cpu">CPU</span><span className="col-mem">MEM</span><span className="col-disk">DISK</span><span className="node-net col-net"><span>↓ rx</span><span>↑ tx</span></span><span className="col-up">UP TIME</span>
        </div>
        {rows.map((n, i) => {
          const m = n.metrics
          const cpu = m?.cpu ?? 0
          const mem = percent(m?.mem_used, m?.mem_total || n.mem_total)
          const disk = percent(m?.disk_used, m?.disk_total || n.disk_total)
          return (
            <button
              type="button"
              role="row"
              key={n.id}
              ref={i === cursorIndex ? selectedRef : undefined}
              className={`node-row ${n.online ? "is-online" : "is-offline"} ${i === cursorIndex ? "is-selected" : ""}`}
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
              <span className="row-index col-idx">{i === cursorIndex ? ">" : pad(String(i + 1), 2)}</span>
              <span className="node-name col-node">
                <span className="node-region col-reg">[{n.country || "??"}]</span>
                <span className="status-dot">{n.online ? "●" : "○"}</span>
                <ScrambleName name={truncate(n.name, 24)} online={n.online} active={navActive && i === cursorIndex} />
              </span>
              <span className="node-meter col-cpu">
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
              <span className="node-net col-net">
                <span className="net-down">{n.online && m ? speed(m.net_rx) : "—"}</span>
                <span className="net-up">{n.online && m ? speed(m.net_tx) : "—"}</span>
              </span>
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
