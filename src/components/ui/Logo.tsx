interface LogoProps {
  className?: string
  /** Koyu zemin üzerinde kullanılıyorsa açık renk */
  inverted?: boolean
  withMark?: boolean
}

/** Yazı logosu "Arly." + yükselen ok biçimli işaret ("paranı erken al") */
export function Logo({ className = '', inverted = false, withMark = true }: LogoProps) {
  return (
    <span className={`inline-flex select-none items-center gap-2 ${className}`} aria-label="Arly">
      {withMark && (
        <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-cyan-400 via-indigo-500 to-fuchsia-500 text-white shadow-lg shadow-indigo-500/40" aria-hidden>
          <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
            <path d="M4 17 L10 11 L13.5 14.5 L20 8" />
            <path d="M15 8 H20 V13" />
          </svg>
        </span>
      )}
      <span className={`text-[22px] font-bold tracking-tight ${inverted ? 'text-white' : 'text-brand-950'}`}>
        Arly<span className={inverted ? 'text-cyan-300' : 'text-accent-500'}>.</span>
      </span>
    </span>
  )
}
