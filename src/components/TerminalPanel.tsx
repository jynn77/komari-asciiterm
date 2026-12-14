import type { ReactNode } from "react"

// The rule is drawn with actual characters, not a CSS border: the element clips
// a long run of `─` down to whatever width the panel has.
const RULE = "─".repeat(400)

export function TerminalPanel({ title, right, children, className = "", charTone }: {
  title: string
  right?: ReactNode
  children: ReactNode
  className?: string
  /** Tints the water characters near this panel's text (full-character mode). */
  charTone?: number
}) {
  return (
    <section className={`term-panel ${className}`} data-char-tone={charTone}>
      <header className="term-panel-head">
        <span className="panel-title">┌─ {title} </span>
        <span className="panel-rule" data-water-pane="line" aria-hidden>{RULE}</span>
        {right ? <span className="panel-right">{right} ┐</span> : <span className="panel-right">┐</span>}
      </header>
      <div className="term-panel-body">{children}</div>
      <footer className="term-panel-foot">
        <span aria-hidden>└</span>
        <span className="panel-rule" data-water-pane="line" aria-hidden>{RULE}</span>
        <span aria-hidden>┘</span>
      </footer>
    </section>
  )
}
