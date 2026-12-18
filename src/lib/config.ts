import manifest from "../../komari-theme.json"
import { api } from "@/lib/api"
import { DEMO } from "@/lib/demo"
import type { KPublic } from "@/lib/komari"

/** The manifest is the single source of truth; the UI must never hard-code it. */
export const VERSION = (manifest as { version?: string }).version ?? "0.0.0"

export type Config = {
  site_title: string
  color_mode: "dark" | "light" | "auto"
  light_tone: "lavender" | "paper"
  show_summary: boolean
  footer: string
  show_price: boolean
  show_ping: boolean
  ping_hours: "1" | "6" | "24"
  pond: boolean
  bg_mode: "pond" | "waves"
  waves_layout: "helix" | "ribbon"
  waves_palette: string
  waves_ramp: string
  waves_mirror: boolean
  waves_wires: number
  waves_grain: number
  waves_turns: number
  waves_radius: number
  waves_speed: number
  waves_hover: number
  water_glyphs: "classic" | "braille"
  mobile_bg: "full" | "no_koi" | "none"
  char_mode: boolean
  text_gap: boolean
  globe: boolean
  globe_style: "lines" | "dots"
  globe_leaders: boolean
  crt: boolean
  koi_follow: boolean
  show_lily: boolean
  koi_size: number
}

type Field = {
  key?: string
  type: string
  default?: unknown
  options?: string | { value: string }[]
  min?: number
  max?: number
}

const fields = ((manifest.configuration?.data ?? []) as unknown as Field[]).filter((f) => f.type !== "title")
const optionValues = (field: Field): string[] => {
  if (Array.isArray(field.options)) return field.options.map((o) => o.value)
  if (typeof field.options === "string") return field.options.split(",").map((s) => s.trim()).filter(Boolean)
  return []
}

function fits(field: Field, value: unknown): boolean {
  switch (field.type) {
    case "switch":
    case "boolean":
      return typeof value === "boolean"
    case "number":
      return typeof value === "number" && Number.isFinite(value)
        && value >= (field.min ?? -Infinity) && value <= (field.max ?? Infinity)
    case "select":
      return optionValues(field).includes(String(value))
    default:
      return typeof value === "string"
  }
}

const pick = (saved: Record<string, unknown>) =>
  Object.fromEntries(
    fields.filter((f) => !!f.key).map((f) => {
      const key = f.key!
      return [key, fits(f, saved[key]) ? saved[key] : f.default]
    }),
  ) as Config

export const DEFAULTS = pick({})
const CACHE_KEY = "asciiterm:config"

export function cachedConfig(): Config | null {
  try {
    const raw = typeof localStorage !== "undefined" ? localStorage.getItem(CACHE_KEY) : null
    if (!raw) return null
    const parsed = JSON.parse(raw)
    return parsed && typeof parsed === "object" ? pick(parsed as Record<string, unknown>) : null
  } catch {
    return null
  }
}

/**
 * Panel edits are persisted under their own key, separate from the served
 * theme config. That keeps a visitor's local tweak alive across reloads
 * without ever writing back to the operator's backend settings.
 */
export function saveWavesSettings(settings: Record<string, unknown>): void {
  try {
    if (typeof localStorage !== "undefined") localStorage.setItem("asciiterm:waves", JSON.stringify(settings))
  } catch {
    // Ignore storage errors (private mode / quota).
  }
}

export function cachedWavesSettings(): Record<string, unknown> | null {
  try {
    const raw = typeof localStorage !== "undefined" ? localStorage.getItem("asciiterm:waves") : null
    if (!raw) return null
    const parsed: unknown = JSON.parse(raw)
    return parsed && typeof parsed === "object" ? parsed as Record<string, unknown> : null
  } catch {
    return null
  }
}

/** `?settings={"crt":false}` overrides saved settings — handy for previews. */
export function urlSettings(): Record<string, unknown> {
  if (typeof location === "undefined") return {}
  const raw = new URLSearchParams(location.search).get("settings")
  if (!raw) return {}
  try {
    const parsed: unknown = JSON.parse(raw)
    return parsed && typeof parsed === "object" ? (parsed as Record<string, unknown>) : {}
  } catch {
    return {}
  }
}

export function loadConfig(): Promise<Config> {
  const override = urlSettings()
  const apply = (saved: Record<string, unknown>): Config => {
    const cfg = pick({ ...saved, ...override })
    try {
      if (typeof localStorage !== "undefined") localStorage.setItem(CACHE_KEY, JSON.stringify(cfg))
    } catch {
      // Ignore storage errors.
    }
    return cfg
  }
  // A backend-less preview must never wait on (or retry) /api/public.
  if (DEMO) return Promise.resolve(apply({}))
  return api<KPublic["data"]>("/public")
    .then((data) => {
      const saved = (data?.theme_settings && typeof data.theme_settings === "object" ? data.theme_settings : {}) as Record<string, unknown>
      return apply(saved)
    })
    .catch(() => apply((cachedConfig() ?? {}) as Record<string, unknown>))
}
