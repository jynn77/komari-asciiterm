import { useCallback, useEffect, useMemo, useState } from "react"
import { api, useNodes } from "@/lib/api"
import type { KMe, KPublic } from "@/lib/komari"
import { measureCharGrid } from "@/lib/charGrid"
import { cachedConfig, DEFAULTS, loadConfig, VERSION, type Config } from "@/lib/config"
import { DEMO, demoNodes } from "@/lib/demo"
import { bytes, clock, speed } from "@/lib/format"
import { COUNTRY_COORDS } from "@/vendor/globe/country-coords"
import { AsciiLogo } from "./components/AsciiLogo"
import { CharGlobe } from "./components/CharGlobe"
import { NodeDetail } from "./components/NodeDetail"
import { NodeTable } from "./components/NodeTable"
import { PondBackground } from "./components/PondBackground"
import { TerminalPanel } from "./components/TerminalPanel"

function readRoute(): number | null {
  const match = location.pathname.match(/^\/node\/(\d+)/)
  return match ? Number(match[1]) : null
}

/** Cells in a region's online meter. */
const GLOBE_BAR = 10

export default function App() {
  const live = useNodes(!DEMO)
  const nodes = DEMO ? demoNodes : live.nodes
  const error = DEMO ? null : live.error
  const [config, setConfig] = useState<Config>(() => cachedConfig() ?? DEFAULTS)
  const [siteName, setSiteName] = useState("Komari Monitor")
  const [me, setMe] = useState<KMe | null>(null)
  const [route, setRoute] = useState<number | null>(readRoute)
  const [now, setNow] = useState(() => new Date())
  const [selected, setSelected] = useState(0)

  useEffect(() => {
    void loadConfig().then(setConfig)
    if (!DEMO) {
      void api<KPublic["data"]>("/public").then((d) => { if (d?.sitename) setSiteName(d.sitename) }).catch(() => {})
      void api<KMe>("/me").then(setMe).catch(() => {})
    }
    const timer = setInterval(() => setNow(new Date()), 1000)
    const sync = () => setRoute(readRoute())
    addEventListener("popstate", sync)
    return () => {
      clearInterval(timer)
      removeEventListener("popstate", sync)
    }
  }, [])

  const list = useMemo(() => nodes ?? [], [nodes])
  const activeNode = route !== null ? list.find((n) => n.id === route) : undefined

  const go = useCallback((id: number | null) => {
    const path = id === null ? "/" : `/node/${id}`
    if (location.pathname + location.search !== path) history.pushState({}, "", path)
    setRoute(id)
    if (id === null) setSelected(0)
  }, [])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null
      if (target && /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)) return
      if (e.key === "Escape" && route !== null) {
        e.preventDefault()
        go(null)
        return
      }
      if (route !== null || !list.length) return
      if (e.key === "ArrowDown") {
        e.preventDefault()
        setSelected((i) => Math.min(list.length - 1, i + 1))
      } else if (e.key === "ArrowUp") {
        e.preventDefault()
        setSelected((i) => Math.max(0, i - 1))
      } else if (e.key === "Enter") {
        e.preventDefault()
        const node = list[selected]
        if (node) go(node.id)
      }
    }
    addEventListener("keydown", onKey)
    return () => removeEventListener("keydown", onKey)
  }, [route, list, selected, go])

  useEffect(() => {
    document.title = activeNode ? `${activeNode.name} · ${siteName}` : `${config.site_title || siteName} · komari-asciiterm`
  }, [activeNode, siteName, config.site_title])

  // Full-character mode: publish the shared cell size before the pond mounts,
  // so DOM text and canvas glyphs share one grid.
  useEffect(() => {
    if (config.char_mode) measureCharGrid()
  }, [config.char_mode])

  const summary = useMemo(() => {
    const online = list.filter((n) => n.online && n.metrics)
    return {
      total: list.length,
      online: online.length,
      rx: online.reduce((sum, n) => sum + (n.metrics?.net_rx ?? 0), 0),
      tx: online.reduce((sum, n) => sum + (n.metrics?.net_tx ?? 0), 0),
      traffic: online.reduce((sum, n) => sum + (n.metrics?.total_rx ?? 0) + (n.metrics?.total_tx ?? 0), 0),
    }
  }, [list])

  // Country rollup for the globe: one marker per ISO code, sized by node count.
  const clusters = useMemo(() => {
    const byCode = new Map<string, { code: string; online: number; total: number }>()
    for (const node of list) {
      const code = (node.country || "").toUpperCase()
      if (!code || !COUNTRY_COORDS[code]) continue
      const entry = byCode.get(code) ?? { code, online: 0, total: 0 }
      entry.total += 1
      if (node.online) entry.online += 1
      byCode.set(code, entry)
    }
    return [...byCode.values()].sort((a, b) => b.total - a.total || a.code.localeCompare(b.code))
  }, [list])

  return (
    <div className="terminal-app" data-char-mode={config.char_mode ? "on" : "off"}>
      <PondBackground show={config.pond} follow={config.koi_follow} charMode={config.char_mode} />
      {config.crt !== false && (
        <>
          <div className="crt-scanlines" aria-hidden />
          <div className="crt-vignette" aria-hidden />
        </>
      )}

      <div className="terminal-shell">
        <header className="terminal-header">
          <div className="brand">
            <AsciiLogo text="ASCIITERM" />
            <div className="brand-sub">
              <span className="brand-name">{config.site_title || siteName}</span>
              <span className="muted">komari-asciiterm // v{VERSION}</span>
            </div>
          </div>
          <div className="header-status">
            <span className={error ? "tone-hot" : "tone-ok"}>{error ? "× link interrupted" : "● live"}</span>
            <span className="header-clock">{clock(now)}</span>
            {me?.logged_in && <a href="/admin" className="admin-link">[ admin ]</a>}
          </div>
        </header>

        {config.show_summary && (
          <TerminalPanel title="SYSTEM SUMMARY" right={<span>{list.length} nodes</span>} className="summary-panel">
            <div className="summary-grid">
              <div><span className="summary-label">NODES</span><b>{summary.online}<em>/{summary.total}</em></b><span className="summary-note">online</span></div>
              <div><span className="summary-label">NETWORK</span><b className="tone-ok">↓ {speed(summary.rx)}</b><b className="tone-warn">↑ {speed(summary.tx)}</b></div>
              <div><span className="summary-label">TRAFFIC</span><b>{bytes(summary.traffic)}</b><span className="summary-note">cumulative</span></div>
              <div><span className="summary-label">STATUS</span><b className={error ? "tone-hot" : "tone-ok"}>{error ? "RETRYING" : "CONNECTED"}</b><span className="summary-note">/api/clients</span></div>
            </div>
          </TerminalPanel>
        )}

        {/* Overview only: a node page is about that one node, not the map. */}
        {config.globe && !activeNode && clusters.length > 0 && (
          <TerminalPanel
            title="NODE GLOBE"
            right={<span>drag to orbit</span>}
            className="globe-panel"
          >
            <div className="globe-layout">
              <CharGlobe clusters={clusters} style={config.globe_style} />
              <div className="globe-side">
                <div className="globe-regions" data-char-block>
                  {clusters.map((c) => {
                    const filled = c.total ? Math.round((c.online / c.total) * GLOBE_BAR) : 0
                    return (
                      <div key={c.code} className={`globe-region ${c.online ? "" : "is-off"}`}>
                        <span className="globe-code">[{c.code}]</span>
                        <span className="globe-bar">
                          {"\u2588".repeat(filled)}
                          {"\u2591".repeat(GLOBE_BAR - filled)}
                        </span>
                        <span className="globe-count">{c.online}/{c.total}</span>
                      </div>
                    )
                  })}
                </div>
                <div className="globe-hint">
                  {clusters.length} regions · {summary.online}/{summary.total} nodes mapped
                </div>
              </div>
            </div>
          </TerminalPanel>
        )}

        <main className="terminal-main">
          {nodes === null ? (
            <TerminalPanel title="BOOT" right={<span>please wait</span>}>
              <div className="boot-lines">
                <div><span className="tone-ok">[ ok ]</span> mounting komari-asciiterm</div>
                <div><span className="tone-ok">[ ok ]</span> connecting to /api/clients</div>
                <div><span className="tone-warn">[ .. ]</span> waiting for node data…</div>
              </div>
            </TerminalPanel>
          ) : activeNode ? (
            <NodeDetail node={activeNode} config={config} onBack={() => go(null)} />
          ) : (
            <TerminalPanel title="NODES" right={<span>↑↓ select · enter open</span>}>
              <NodeTable nodes={list} onSelect={go} selectedId={list[selected]?.id} />
            </TerminalPanel>
          )}
        </main>

        <footer className="terminal-footer">
          <span className="footer-keys">[↑↓] select&nbsp;&nbsp;[enter] open&nbsp;&nbsp;[esc] back</span>
          <span className="footer-message">{config.footer || "all systems nominal"}</span>
          <span className="footer-credit">komari-asciiterm · {summary.online}/{summary.total} online</span>
        </footer>
      </div>
    </div>
  )
}
