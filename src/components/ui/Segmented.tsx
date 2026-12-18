interface SegmentedProps<T extends string> {
  value: T
  onChange: (v: T) => void
  options: { value: T; label: string; count?: number }[]
  size?: 'sm' | 'md'
  ariaLabel?: string
}

/** Sekme benzeri seçim düğmeleri */
export function Segmented<T extends string>({ value, onChange, options, size = 'md', ariaLabel }: SegmentedProps<T>) {
  return (
    <div className="inline-flex max-w-full overflow-x-auto rounded-lg bg-slate-100 p-0.5 scrollbar-thin" role="tablist" aria-label={ariaLabel}>
      {options.map((o) => {
        const active = o.value === value
        return (
          <button
            key={o.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(o.value)}
            className={`flex shrink-0 items-center gap-1.5 rounded-md font-medium transition ${size === 'sm' ? 'px-2.5 py-1 text-xs' : 'px-3 py-1.5 text-sm'} ${
              active ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            {o.label}
            {o.count !== undefined && (
              <span className={`rounded-full px-1.5 text-[11px] tabular ${active ? 'bg-brand-100 text-brand-800' : 'bg-slate-200 text-slate-600'}`}>{o.count}</span>
            )}
          </button>
        )
      })}
    </div>
  )
}
