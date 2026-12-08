import { useEffect, useState } from "react"
import { history, type Node } from "@/lib/api"
import type { ThemeHistory, ThemePoint } from "@/lib/komari"
import { bytes, money, percent, speed, uptime } from "@/lib/format"
import type { Config } from "@/lib/config"
import { Bar, toneFor } from "./Bar"
import { Sparkline } from "./Sparkline"
import { PingGrid } from "./PingGrid"
import { TerminalPanel } from "./TerminalPanel"

type MetricsHistory = { metrics: ThemePoint[]; step: number }

export function NodeDetail({ node, config, onBack }: {
  node: Node
  config: Config
  onBack: () => void
}) {
  const [metricsHistory, setMetricsHistory] = useState<MetricsHistory | null>(null)
  const [pingHistory, setPingHistory] = useState<ThemeHistory | null>(null)
  const [pingLoading, setPingLoading] = useState(false)
  const hours = Number(config.ping_hours)

  useEffect(() => {
    let alive = true
    setMetricsHistory(null)
    history<MetricsHistory>(`/nodes/${node.id}/metrics?hours=1&series=metrics`, true)
      .then((h) => { if (alive) setMetricsHistory(h) })
      .catch(() => {})
    return () => { alive = false }
  }, [node.id])

  useEffect(() => {
    if (!config.show_ping) return
    let alive = true
    setPingLoading(true)
    setPingHistory(null)
    history<ThemeHistory>(`/nodes/${node.id}/metrics?hours=${hours}&series=ping`, true)
      .then((h) => { if (alive) setPingHistory(h) })
      .catch(() => {})
      .finally(() => { if (alive) setPingLoading(false) })
    return () => { alive = false }
  }, [node.id, hours, config.show_ping])

  const spark = config.char_mode ? 11 : 24
  const m = node.metrics
  const points = metricsHistory?.metrics ?? []
  const cpuValues = points.map((p) => p.cpu)
  const memValues = points.map((p) => percent(p.mem_used, m?.mem_total))
  const diskValues = points.map((p) => percent(p.disk_used, m?.disk_total))
  const cpu = m?.cpu ?? 0
  const mem = percent(m?.mem_used, m?.mem_total || node.mem_total)
  const disk = percent(m?.disk_used, m?.disk_total || node.disk_total)
  const swap = percent(m?.swap_used, m?.swap_total || node.swap_total)

  return (
    <TerminalPanel
      title={`NODE / ${node.name}`}
      right={<button type="button" className="panel-close" onClick={onBack}>[ esc ] back</button>}
      charTone={!node.online ? 4 : cpu >= 90 ? 3 : cpu >= 70 ? 2 : 1}
    >
      <div className="detail-grid">
        <section className="detail-block">
          <h3>┌─ system</h3>
          <dl className="kv">
            <div><dt>status</dt><dd className={node.online ? "tone-ok" : "tone-muted"}>{node.online ? "● online" : "○ offline"}</dd></div>
            <div><dt>region</dt><dd>[{node.country || "??"}] {node.group || "ungrouped"}</dd></div>
            <div><dt>os</dt><dd>{node.os || "—"}</dd></div>
            <div><dt>kernel</dt><dd>{node.kernel || "—"}</dd></div>
            <div><dt>arch</dt><dd>{node.arch || "—"} / {node.virt || "—"}</dd></div>
            <div><dt>cpu</dt><dd>{node.cpu_name || "—"}</dd></div>
            <div><dt>cores</dt><dd>{node.cpu_cores || "—"}</dd></div>
            <div><dt>uptime</dt><dd>{m ? uptime(m.uptime) : "—"}</dd></div>
          </dl>
        </section>

        <section className="detail-block">
          <h3>┌─ resources</h3>
          {/* Meter, then history, then the number: the graph is the picture and
              the figure closes the row flush right, so the four percentages
              form one readable column. */}
          <div className="resource-row"><span>cpu</span><Bar value={cpu} width={14} tone={toneFor(cpu)} /><Sparkline values={cpuValues} width={spark} tone={toneFor(cpu)} /><b>{Math.round(cpu)}%</b></div>
          <div className="resource-row"><span>mem</span><Bar value={mem} width={14} tone={toneFor(mem)} /><Sparkline values={memValues} width={spark} tone={toneFor(mem)} /><b>{Math.round(mem)}%</b></div>
          <div className="resource-row"><span>disk</span><Bar value={disk} width={14} tone={toneFor(disk)} /><Sparkline values={diskValues} width={spark} tone={toneFor(disk)} /><b>{Math.round(disk)}%</b></div>
          <div className="resource-row"><span>swap</span><Bar value={swap} width={14} tone={toneFor(swap)} /><b>{Math.round(swap)}%</b></div>
          <div className="detail-note">mem {bytes(m?.mem_used)} / {bytes(m?.mem_total || node.mem_total)} · disk {bytes(m?.disk_used)} / {bytes(m?.disk_total || node.disk_total)}</div>
        </section>

        <section className="detail-block">
          <h3>┌─ network</h3>
          <dl className="kv">
            <div><dt>down</dt><dd className="tone-ok">{m ? speed(m.net_rx) : "—"}</dd></div>
            <div><dt>up</dt><dd className="tone-warn">{m ? speed(m.net_tx) : "—"}</dd></div>
            <div><dt>total ↓</dt><dd>{bytes(m?.total_rx)}</dd></div>
            <div><dt>total ↑</dt><dd>{bytes(m?.total_tx)}</dd></div>
            <div><dt>tcp / udp</dt><dd>{m?.tcp ?? "—"} / {m?.udp ?? "—"}</dd></div>
            <div><dt>process</dt><dd>{m?.procs ?? "—"}</dd></div>
            <div><dt>load</dt><dd>{m ? m.load.map((v) => v.toFixed(2)).join(" / ") : "—"}</dd></div>
          </dl>
        </section>

        {config.show_price && (
          <section className="detail-block">
            <h3>┌─ plan</h3>
            <dl className="kv">
              <div><dt>price</dt><dd>{money(node.price, node.currency)} / {node.billing_cycle || "?"}d</dd></div>
              <div><dt>expires</dt><dd>{node.expires_at ? new Date(node.expires_at).toLocaleDateString() : "—"}</dd></div>
              <div><dt>traffic</dt><dd>{node.traffic_limit ? bytes(node.traffic_limit) : "unlimited"}</dd></div>
            </dl>
          </section>
        )}
      </div>

      {config.show_ping && (
        <section className="detail-block detail-ping">
          <h3>┌─ latency / {hours}h</h3>
          <PingGrid history={pingHistory} hours={hours} loading={pingLoading} />
        </section>
      )}
    </TerminalPanel>
  )
}
