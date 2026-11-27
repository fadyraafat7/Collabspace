/** Semicircle gauge with a needle pointing at the completion percentage. */
export function Gauge({ value, className }: { value: number; className?: string }) {
  const pct = Math.max(0, Math.min(100, Number.isFinite(value) ? value : 0))
  const angle = Math.PI * (1 - pct / 100)
  const [cx, cy, r] = [100, 100, 80]
  const needle = { x: cx + Math.cos(angle) * 48, y: cy - Math.sin(angle) * 48 }
  const arc = `M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy}`
  return (
    <svg viewBox="0 0 200 112" className={className ?? 'mx-auto w-full max-w-[220px]'} aria-hidden>
      <path d={arc} fill="none" stroke="#e9e9ea" strokeWidth={10} strokeLinecap="round" />
      {pct > 0 && (
        <path d={arc} fill="none" stroke="#000712" strokeWidth={10} strokeLinecap="round" pathLength={100} strokeDasharray={`${pct} 100`} />
      )}
      <line x1={cx} y1={cy} x2={needle.x} y2={needle.y} stroke="#000712" strokeWidth={8} strokeLinecap="round" />
      <circle cx={cx} cy={cy} r={6} fill="#fff" stroke="#000712" strokeWidth={2.5} />
    </svg>
  )
}
