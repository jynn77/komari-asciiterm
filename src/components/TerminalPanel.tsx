import type { ReactNode } from "react"

export function TerminalPanel({ title, right, children, className = "" }: {
  title: string
  right?: ReactNode
  children: ReactNode
  className?: string
}) {
  return (
    <section className={`term-panel ${className}`}>
      <header className="term-panel-head">
        <span className="panel-title">┌─ {title} </span>
        <span className="panel-rule">─</span>
        {right ? <span className="panel-right">{right} ┐</span> : <span className="panel-right">┐</span>}
      </header>
      <div className="term-panel-body">{children}</div>
      <footer className="term-panel-foot">└────────────────────────────────────────┘</footer>
    </section>
  )
}
