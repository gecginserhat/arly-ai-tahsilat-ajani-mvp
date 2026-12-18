import type { ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'

interface CardProps {
  title?: ReactNode
  subtitle?: ReactNode
  icon?: LucideIcon
  action?: ReactNode
  children: ReactNode
  className?: string
  bodyClassName?: string
  /** İçerik kenara kadar uzansın (tablolar için) */
  flush?: boolean
}

export function Card({ title, subtitle, icon: Icon, action, children, className = '', bodyClassName = '', flush }: CardProps) {
  return (
    <section className={`overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-[0_1px_2px_rgba(21,10,53,0.04),0_4px_16px_-8px_rgba(21,10,53,0.08)] ${className}`}>
      {(title || action) && (
        <header className="flex items-start justify-between gap-4 px-5 pb-2 pt-4">
          <div className="flex min-w-0 items-center gap-2.5">
            {Icon && (
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-700">
                <Icon className="h-4 w-4" aria-hidden />
              </span>
            )}
            <div className="min-w-0">
              {title && <h2 className="truncate text-sm font-semibold text-slate-900">{title}</h2>}
              {subtitle && <p className="truncate text-xs text-slate-500">{subtitle}</p>}
            </div>
          </div>
          {action && <div className="shrink-0">{action}</div>}
        </header>
      )}
      <div className={flush ? bodyClassName : `px-5 pb-5 pt-2 ${bodyClassName}`}>{children}</div>
    </section>
  )
}
