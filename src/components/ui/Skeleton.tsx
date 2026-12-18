export function Skeleton({ className = '' }: { className?: string }) {
  return <div className={`skeleton ${className}`} aria-hidden />
}

/** Grafik yüklenirken gösterilen iskelet */
export function ChartSkeleton({ height = 240 }: { height?: number }) {
  return (
    <div className="flex items-end gap-2 px-2" style={{ height }} role="status" aria-label="Grafik yükleniyor">
      {[55, 80, 40, 65, 30, 72, 50, 85, 45, 60].map((h, i) => (
        <div key={i} className="skeleton flex-1 rounded-t-md" style={{ height: `${h}%` }} />
      ))}
    </div>
  )
}
