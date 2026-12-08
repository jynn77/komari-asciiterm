const GLYPHS: Record<string, [string, string]> = {
  A: ["▄▀█", "█▀█"],
  C: ["█▀▀", "▀▀█"],
  E: ["█▀▀", "██▄"],
  I: ["█", "█"],
  K: ["█ █", "█▀▀"],
  M: ["█▄▄█", "█ █ "],
  O: ["█▀█", "█▀█"],
  R: ["█▀█", "█▀▄"],
  S: ["█▀", "▄█"],
  T: ["▀▀█", " █ "],
  " ": [" ", " "],
}

export function AsciiLogo({ text = "ASCIITERM" }: { text?: string }) {
  const letters = Array.from(text.toUpperCase())
  const rows = [0, 1].map((row) => letters.map((ch) => (GLYPHS[ch] ?? GLYPHS[" "])[row]).join(" "))
  return (
    <pre className="ascii-logo" aria-label={text}>
      {rows[0]}{"\n"}{rows[1]}
    </pre>
  )
}
