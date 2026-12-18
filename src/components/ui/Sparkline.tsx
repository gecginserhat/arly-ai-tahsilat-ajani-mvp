/** Küçük trend çizgisi (KPI kartları için). Son nokta vurgulanır. */
interface SparklineProps {
  values: number[]
  className?: string
  /** çizgi rengi (Tailwind text-* sınıfı ile currentColor) */
  tone?: string
  height?: number
}

export function Sparkline({ values, className = '', tone = 'text-brand-500', height = 32 }: SparklineProps) {
  if (values.length < 2) return null
  const w = 100
  const h = height
  const min = Math.min(...values)
  const max = Math.max(...values)
  const span = max - min || 1
  const pts = values.map((v, i) => [(i / (values.length - 1)) * w, h - 3 - ((v - min) / span) * (h - 6)] as const)
  const d = pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`).join(' ')
  const area = `${d} L${w},${h} L0,${h} Z`
  const [lx, ly] = pts[pts.length - 1]
  return (
    <svg viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" className={`${tone} ${className}`} style={{ height }} aria-hidden>
      <path d={area} fill="currentColor" fillOpacity={0.08} />
      <path d={d} fill="none" stroke="currentColor" strokeWidth="2" vectorEffect="non-scaling-stroke" strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={lx} cy={ly} r="2.5" fill="currentColor" vectorEffect="non-scaling-stroke" />
    </svg>
  )
}
