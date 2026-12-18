import { WAVE_PALETTES, WAVE_PALETTE_KEYS, WAVE_RAMP_KEYS, WAVE_RAMPS } from "@/lib/stripedWaves"
import type { WavesSettings } from "./StripedWavesBackground"

const RAMP_LABELS: Record<string, string> = {
  minimal: "极简", dots: "点·中点", classic: "横笔", fine: "细笔",
  round: "圈", blocks: "方块", wave: "波纹", mixed: "混合",
}

const PALETTE_LABELS: Record<string, string> = {
  greenCyanBlue: "绿·青·蓝",
  jadeInk: "青绿墨",
  violet: "原版蓝紫",
  lavender: "淡紫",
  ember: "琥珀橙",
  ice: "冰蓝",
}

/** Palette swatch: three stops side by side, so the choice is visual. */
function Swatch({ stops }: { stops: [number, number, number][] }) {
  return (
    <span className="swatch" aria-hidden>
      {stops.map((rgb, i) => (
        <i key={i} style={{ background: `rgb(${rgb[0]},${rgb[1]},${rgb[2]})` }} />
      ))}
    </span>
  )
}

type NumberKey = "wires" | "grain" | "helixTurns" | "helixRadius" | "speed" | "hover"

const NUMBERS: { key: NumberKey; label: string; min: number; max: number; step: number; fmt?: (v: number) => string }[] = [
  { key: "wires", label: "丝数", min: 1, max: 12, step: 1 },
  { key: "grain", label: "粒度", min: 6, max: 24, step: 1 },
  { key: "helixTurns", label: "圈数", min: 0, max: 8, step: 0.5 },
  { key: "helixRadius", label: "螺径", min: 0.04, max: 0.3, step: 0.01, fmt: (v) => v.toFixed(2) },
  { key: "speed", label: "速度", min: 0, max: 3, step: 0.1, fmt: (v) => v.toFixed(1) },
  { key: "hover", label: "搅动", min: 0, max: 2, step: 0.1, fmt: (v) => v.toFixed(1) },
]

export function BackgroundSettings({
  settings,
  onChange,
  onClose,
}: {
  settings: WavesSettings
  onChange: (next: Partial<WavesSettings>) => void
  onClose: () => void
}) {
  return (
    <div className="bg-settings" role="dialog" aria-label="Background settings">
      <div className="bg-settings-head">
        <span className="bg-settings-title">[ bg ] STRIPED WAVES</span>
        <button type="button" className="bg-settings-close" onClick={onClose} title="[b] close">[x]</button>
      </div>

      <div className="bg-settings-section">主线 / MAIN LINE</div>
      <div className="layout-grid">
        {(["ribbon", "helix"] as const).map((mode) => {
          const active = (settings.layout ?? "helix") === mode
          return (
            <button
              type="button"
              key={mode}
              className={`layout-choice${active ? " active" : ""}`}
              onClick={() => onChange({ layout: mode })}
              aria-pressed={active}
            >
              {mode === "ribbon" ? "丝带 / ribbon" : "双螺旋 / helix"}
            </button>
          )
        })}
      </div>

      <div className="bg-settings-section">配色 / PALETTE</div>
      <div className="palette-grid">
        {WAVE_PALETTE_KEYS.map((key) => {
          const stops = WAVE_PALETTES[key]
          const active = settings.palette === key
          return (
            <button
              type="button"
              key={key}
              className={`palette-choice${active ? " active" : ""}`}
              onClick={() => onChange({ palette: key })}
              aria-pressed={active}
            >
              <Swatch stops={[stops.dark[0], stops.dark[1], stops.dark[2]]} />
              <span>{PALETTE_LABELS[key] ?? key}</span>
            </button>
          )
        })}
      </div>

      <div className="bg-settings-section">字符 / CHARACTERS</div>
      <div className="ramp-grid">
        {WAVE_RAMP_KEYS.map((key) => {
          const glyphs = WAVE_RAMPS[key]
          const active = (settings.ramp ?? "minimal") === key
          // Show the brighter half of the ramp so each choice is legible.
          const preview = glyphs.slice(Math.floor(glyphs.length / 2)).replace(/ /g, "·")
          return (
            <button
              type="button"
              key={key}
              className={`ramp-choice${active ? " active" : ""}`}
              onClick={() => onChange({ ramp: key })}
              aria-pressed={active}
              title={glyphs}
            >
              <span className="ramp-preview">{preview}</span>
              <span className="ramp-label">{RAMP_LABELS[key] ?? key}</span>
            </button>
          )
        })}
      </div>

      <div className="bg-settings-section">参数 / PARAMETERS</div>
      <div className="bg-settings-rows">
        <div className="bg-row">
          <button
            type="button"
            className={`bg-toggle${settings.mirror ? " on" : ""}`}
            onClick={() => onChange({ mirror: !settings.mirror })}
            aria-pressed={!!settings.mirror}
          >
            左右镜像 / mirror
          </button>
        </div>
        {NUMBERS.map((f) => {
          const raw = (settings[f.key] ?? f.min) as number
          return (
            <div className="bg-row" key={f.key}>
              <label>{f.label}</label>
              <input
                type="range"
                min={f.min}
                max={f.max}
                step={f.step}
                value={raw}
                onChange={(e) => onChange({ [f.key]: Number(e.target.value) } as Partial<WavesSettings>)}
              />
              <output>{f.fmt ? f.fmt(raw) : raw}</output>
            </div>
          )
        })}
      </div>

      <div className="bg-settings-foot">[b] 关闭面板 · 改动自动保存到本地，刷新后仍生效</div>
    </div>
  )
}
