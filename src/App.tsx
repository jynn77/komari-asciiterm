import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { api, useNodes } from "@/lib/api"
import type { KMe, KPublic } from "@/lib/komari"
import { measureCharGrid } from "@/lib/charGrid"
import { setGlobeTheme } from "@/lib/charGlobe"
import { cachedConfig, cachedWavesSettings, DEFAULTS, loadConfig, saveWavesSettings, urlSettings, VERSION, type Config } from "@/lib/config"
import { DEMO, demoNodes } from "@/lib/demo"
import { bytes, clock, speed } from "@/lib/format"
import { COUNTRY_COORDS } from "@/vendor/globe/country-coords"
import { AsciiLogo } from "./components/AsciiLogo"
import { BackgroundSettings } from "./components/BackgroundSettings"
import { CharGlobe } from "./components/CharGlobe"
import { NodeDetail } from "./components/NodeDetail"
import { NodeTable } from "./components/NodeTable"
import { PondBackground } from "./components/PondBackground"
import { StripedWavesBackground, type WavesSettings } from "./components/StripedWavesBackground"
import { TerminalPanel } from "./components/TerminalPanel"

function readRoute(): number | null {
  const match = location.pathname.match(/^\/node\/(\d+)/)
  return match ? Number(match[1]) : null
}

/**
 * Lines the globe panel occupies. It shares its row with the summary, so this
 * is what sets the height of both: 16 lines of 19px leaves the sphere ~300px
 * across, which is enough to read the coastline and still fit a laptop screen
 * without the page scrolling.
 */
const GLOBE_ROWS = 16

/** Project the theme config into the live waves settings object. */
function wavesFromConfig(cfg: Config): WavesSettings {
  return {
    palette: cfg.waves_palette,
    ramp: cfg.waves_ramp,
    mirror: cfg.waves_mirror,
    wires: cfg.waves_wires,
    grain: cfg.waves_grain,
    layout: cfg.waves_layout,
    helixTurns: cfg.waves_turns,
    helixRadius: cfg.waves_radius,
    speed: cfg.waves_speed,
    hover: cfg.waves_hover,
  }
}

/**
 * Resolve the effective panel settings. Precedence (highest last): manifest
 * defaults < served theme config < locally persisted panel edits < `?settings=`
 * URL overrides — so a preview link always wins while the visitor's own tweaks
 * survive a reload without touching the operator's backend config.
 */
function resolveWaves(cfg: Config): WavesSettings {
  const rawUrl = urlSettings()
  const url: Partial<WavesSettings> = {}
  const map: Record<string, keyof WavesSettings> = {
    waves_palette: "palette", waves_ramp: "ramp", waves_mirror: "mirror", waves_wires: "wires",
    waves_grain: "grain", waves_layout: "layout", waves_turns: "helixTurns",
    waves_radius: "helixRadius", waves_speed: "speed", waves_hover: "hover",
  }
  for (const [k, field] of Object.entries(map)) if (rawUrl[k] !== undefined) (url as Record<string, unknown>)[field] = rawUrl[k]
  return { ...wavesFromConfig(cfg), ...cachedWavesSettings(), ...url } as WavesSettings
}

export default function App() {
  const live = useNodes(!DEMO)
  const nodes = DEMO ? demoNodes : live.nodes
  const error = DEMO ? null : live.error
  const [config, setConfig] = useState<Config>(() => cachedConfig() ?? DEFAULTS)
  const [systemDark, setSystemDark] = useState(() =>
    typeof matchMedia === "function" && matchMedia("(prefers-color-scheme: dark)").matches,
  )
  // `d` picks a concrete dark/light (and leaves auto); `p` toggles auto on/off.
  // Both are session-only overrides, never written back to the theme settings.
  const [override, setOverride] = useState<"dark" | "light" | "auto" | null>(null)
  // CRT can be flipped at runtime with `r`; the manifest value is the initial
  // state and is re-synced whenever the config arrives from the backend.
  const [crt, setCrt] = useState(() => (cachedConfig() ?? DEFAULTS).crt !== false)
  // Live striped-waves settings: config → persisted panel edits → URL override,
  // and runtime edits via the hidden `b` panel are written back to localStorage.
  const [wavesSettings, setWavesSettings] = useState<WavesSettings>(() => resolveWaves(cachedConfig() ?? DEFAULTS))
  const [bgPanel, setBgPanel] = useState(false)
  const [narrow, setNarrow] = useState(() =>
    typeof matchMedia === "function" && matchMedia("(max-width: 768px)").matches,
  )
  // Only a concrete dark/light is ever published on <html>: `auto` is resolved
  // here against the OS preference, so the CSS, pond engine and globe never
  // need to know a third mode exists. An `auto` override re-attaches the page
  // to the system theme without a reload.
  const mode: "dark" | "light" | "auto" = override ?? config.color_mode
  const palette: "dark" | "light" = mode === "auto" ? (systemDark ? "dark" : "light") : mode
  // `p`: enter auto (follow the OS), or leave it and pin the current sheet.
  const toggleAuto = useCallback(() => {
    setOverride(mode === "auto" ? palette : "auto")
  }, [mode, palette])
  // `d`: flip the visible sheet and drop auto — a manual choice is explicit.
  const toggleDark = useCallback(() => {
    setOverride(palette === "dark" ? "light" : "dark")
  }, [palette])
  const [siteName, setSiteName] = useState("Komari Monitor")
  const [me, setMe] = useState<KMe | null>(null)
  const [route, setRoute] = useState<number | null>(readRoute)
  const [now, setNow] = useState(() => new Date())
  const [selected, setSelected] = useState(0)
  const pointerRef = useRef<HTMLSpanElement>(null)

  useEffect(() => {
    void loadConfig().then((cfg) => {
      setConfig(cfg)
      setOverride(null)
      setCrt(cfg.crt !== false)
      setWavesSettings(resolveWaves(cfg))
    })
    if (!DEMO) {
      void api<KPublic["data"]>("/public").then((d) => { if (d?.sitename) setSiteName(d.sitename) }).catch(() => {})
      void api<KMe>("/me").then(setMe).catch(() => {})
    }
    const timer = setInterval(() => setNow(new Date()), 1000)
    const sync = () => setRoute(readRoute())
    // Coordinates live in a ref-backed span: update the text node directly so
    // pointer movement never re-renders the tree.
    let raf = 0
    let px = 0
    let py = 0
    const onPointer = (e: PointerEvent) => {
      px = e.clientX
      py = e.clientY
      if (raf) return
      raf = requestAnimationFrame(() => {
        raf = 0
        if (pointerRef.current) pointerRef.current.textContent = `x:${String(px).padStart(4, " ")} y:${String(py).padStart(4, " ")}`
      })
    }
    addEventListener("popstate", sync)
    addEventListener("pointermove", onPointer, { passive: true })
    return () => {
      clearInterval(timer)
      removeEventListener("popstate", sync)
      removeEventListener("pointermove", onPointer)
      if (raf) cancelAnimationFrame(raf)
    }
  }, [])

  // `auto` tracks the OS preference live, and the narrow-screen background rule
  // tracks the viewport live: switching the system theme, or rotating a phone,
  // re-sheets / re-scenes the page without a reload. A manual override (`p` /
  // header button) wins until the page is reloaded.
  useEffect(() => {
    if (typeof matchMedia !== "function") return
    const dark = matchMedia("(prefers-color-scheme: dark)")
    const width = matchMedia("(max-width: 768px)")
    const onDark = (e: MediaQueryListEvent) => setSystemDark(e.matches)
    const onWidth = (e: MediaQueryListEvent) => setNarrow(e.matches)
    dark.addEventListener("change", onDark)
    width.addEventListener("change", onWidth)
    return () => {
      dark.removeEventListener("change", onDark)
      width.removeEventListener("change", onWidth)
    }
  }, [])

  // Publish the sheet on <html>: body draws its own background from the
  // variables and sits outside the app element. The pond and the globe are
  // canvas, so they cannot inherit a custom property — the pond engine watches
  // these same attributes, and the globe's ink is swapped here.
  useEffect(() => {
    const root = document.documentElement
    root.dataset.mode = palette
    root.dataset.tone = config.light_tone
    setGlobeTheme(root.dataset.mode !== "light" ? "dark" : root.dataset.tone === "paper" ? "paper" : "lavender")
  }, [palette, config.light_tone])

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
      if (e.metaKey || e.ctrlKey || e.altKey) return
      const key = e.key.toLowerCase()
      if (key === "p") {
        e.preventDefault()
        toggleAuto()
        return
      }
      if (key === "d") {
        e.preventDefault()
        toggleDark()
        return
      }
      if (key === "r") {
        e.preventDefault()
        setCrt((v) => !v)
        return
      }
      if (key === "b") {
        e.preventDefault()
        setBgPanel((v) => !v)
        return
      }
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
  }, [route, list, selected, go, toggleAuto, toggleDark])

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

  const showGlobe = config.globe && !activeNode && clusters.length > 0
  // Narrow screens: `none` puts the pond away entirely, `no_koi` keeps the
  // water but leaves the fish out. Desktops always see the full scene.
  const hideKoi = narrow && config.mobile_bg !== "full"
  const bgOff = narrow && config.mobile_bg === "none"
  const waves = config.bg_mode === "waves"
  const pondShow = !waves && config.pond && !bgOff
  const wavesShow = waves && !bgOff

  return (
    <div className="terminal-app" data-char-mode={config.char_mode ? "on" : "off"} data-bg={waves ? "waves" : "pond"} data-mode={palette} data-tone={config.light_tone}>
      <PondBackground show={pondShow} follow={config.koi_follow} charMode={config.char_mode} hideKoi={hideKoi} waterGlyphs={config.water_glyphs} textGap={config.text_gap} showLily={config.show_lily} koiSize={config.koi_size} />
      <StripedWavesBackground settings={wavesSettings} show={wavesShow} charMode={config.char_mode} textGap={config.text_gap} />
      {crt && (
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
            <button type="button" className="palette-btn" onClick={toggleDark} title="[d] dark / light">
              [d] {palette}
            </button>
            <button
              type="button"
              className={`hdr-toggle${mode === "auto" ? " tone-ok" : ""}`}
              onClick={toggleAuto}
              title="[p] auto on / off"
              aria-pressed={mode === "auto"}
            >
              [p] auto
            </button>
            <button
              type="button"
              className={`hdr-toggle${crt ? " tone-ok" : ""}`}
              onClick={() => setCrt((v) => !v)}
              title="[r] CRT on / off"
              aria-pressed={crt}
            >
              [r] crt
            </button>
            <span className={error ? "tone-hot" : "tone-ok"}>{error ? "× link interrupted" : "● live"}</span>
            <span className="header-clock">{clock(now)}</span>
            {me?.logged_in && <a href="/admin" className="admin-link">[ admin ]</a>}
          </div>
        </header>

        {/* Overview only: a node page is about that one node, not the map. */}
        {(config.show_summary || showGlobe) && (
          <div className={`overview-row ${config.show_summary && showGlobe ? "is-split" : ""}`}>
            {config.show_summary && (
              <TerminalPanel title="SYSTEM SUMMARY" right={<span>{list.length} nodes</span>} className="summary-panel">
                <div className="summary-grid">
                  <div><span className="summary-label">NODES</span><span className="summary-figure"><b>{summary.online}<em>/{summary.total}</em></b></span><span className="summary-note">online</span></div>
                  <div><span className="summary-label">NETWORK</span><span className="summary-figure"><b className="tone-ok">↓ {speed(summary.rx)}</b><b className="tone-warn">↑ {speed(summary.tx)}</b></span></div>
                  <div><span className="summary-label">TRAFFIC</span><span className="summary-figure"><b>{bytes(summary.traffic)}</b></span><span className="summary-note">cumulative</span></div>
                  <div><span className="summary-label">STATUS</span><span className="summary-figure"><b className={error ? "tone-hot" : "tone-ok"}>{error ? "RETRYING" : "CONNECTED"}</b></span><span className="summary-note">/api/clients</span></div>
                </div>
              </TerminalPanel>
            )}

            {showGlobe && (
              <TerminalPanel
                title="NODE GLOBE"
                right={<span>{clusters.length} regions · drag to orbit</span>}
                className="globe-panel"
              >
                <CharGlobe
                  clusters={clusters}
                  style={config.globe_style}
                  leaders={config.globe_leaders}
                  rows={GLOBE_ROWS}
                />
              </TerminalPanel>
            )}
          </div>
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

        {waves && bgPanel && !bgOff && (
          <BackgroundSettings
            settings={wavesSettings}
            onChange={(next) => {
              // Persist only the fields the visitor actually changed on top of
              // prior local edits — never bake config defaults or `?settings=`
              // preview overrides into permanent storage.
              saveWavesSettings({ ...cachedWavesSettings(), ...next })
              setWavesSettings((prev) => ({ ...prev, ...next }))
            }}
            onClose={() => setBgPanel(false)}
          />
        )}
      </div>

      {/* Outside the shell: the status line belongs to the window, not to the
          end of the node list, so it sits on the bottom edge of the viewport.
          The bar is full-bleed (its plate must reach both screen edges); the
          inner row keeps the same 1480px grid as the content above it. */}
      <footer className="terminal-footer">
        <div className="footer-inner">
          <span className="footer-keys">[↑↓] select&nbsp;&nbsp;[enter] open&nbsp;&nbsp;[esc] back</span>
          <span className="footer-xy" ref={pointerRef}>x:   0 y:   0</span>
          {config.footer ? <span className="footer-message">{config.footer}</span> : null}
          <span className="footer-credit">komari-asciiterm · {summary.online}/{summary.total} online</span>
        </div>
      </footer>
    </div>
  )
}
