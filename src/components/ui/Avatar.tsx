const PALETTE = ['bg-brand-100 text-brand-800', 'bg-emerald-100 text-emerald-800', 'bg-amber-100 text-amber-900', 'bg-violet-100 text-violet-800', 'bg-sky-100 text-sky-800', 'bg-rose-100 text-rose-800']

export function initialsOf(name: string): string {
  return name
    .split(/\s+/)
    .filter((w) => /^\p{Lu}/u.test(w))
    .slice(0, 2)
    .map((w) => w[0])
    .join('')
}

export function Avatar({ name, id, size = 'md', className = '' }: { name: string; id?: string; size?: 'xs' | 'sm' | 'md' | 'lg'; className?: string }) {
  const key = id ?? name
  let h = 0
  for (const ch of key) h = (h * 31 + ch.charCodeAt(0)) >>> 0
  const sz = { xs: 'h-6 w-6 text-[10px]', sm: 'h-8 w-8 text-xs', md: 'h-9 w-9 text-sm', lg: 'h-12 w-12 text-base' }[size]
  return (
    <span className={`inline-flex shrink-0 items-center justify-center rounded-full font-semibold ${PALETTE[h % PALETTE.length]} ${sz} ${className}`} aria-hidden>
      {initialsOf(name)}
    </span>
  )
}
