import { X } from 'lucide-react'
import { useEffect } from 'react'
import { HomeLogo } from './HomeLogo'
import { AgentStatus } from './AgentStatus'
import { DailyProgress } from './DailyProgress'
import { NavList } from './NavList'
import { SidebarGlow } from './SidebarGlow'

interface MobileDrawerProps {
  open: boolean
  onClose: () => void
}

/** Telefonda tam menüyü açan çekmece */
export function MobileDrawer({ open, onClose }: MobileDrawerProps) {
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    document.addEventListener('keydown', onKey)
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = ''
    }
  }, [open, onClose])

  return (
    <div className={`fixed inset-0 z-50 lg:hidden ${open ? '' : 'pointer-events-none'}`} aria-hidden={!open} inert={!open}>
      <div className={`absolute inset-0 bg-slate-900/50 backdrop-blur-[2px] transition-opacity ${open ? 'opacity-100' : 'opacity-0'}`} onClick={onClose} />
      <aside
        className={`absolute inset-y-0 left-0 flex w-72 max-w-[85vw] flex-col overflow-hidden shadow-2xl transition-transform duration-300 ease-out ${
          open ? 'translate-x-0' : '-translate-x-full'
        }`}
        role={open ? 'dialog' : undefined}
        aria-modal={open || undefined}
        aria-label="Menü"
      >
        <SidebarGlow />
        <div className="relative flex h-16 items-center justify-between px-5">
          <HomeLogo inverted onClick={onClose} />
          <button type="button" onClick={onClose} className="rounded-lg p-2 text-brand-100 hover:bg-white/10" aria-label="Menüyü kapat">
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="relative px-4 pb-3">
          <DailyProgress />
        </div>
        <div className="relative flex-1 overflow-y-auto px-4 pb-4">
          <NavList onNavigate={onClose} />
        </div>
        <div className="relative border-t border-white/10 p-3">
          <AgentStatus />
        </div>
      </aside>
    </div>
  )
}
