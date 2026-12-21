import { CircleHelp, Menu, Presentation as PresentationIcon, Search } from 'lucide-react'
import { usePresentation } from '../presentation/Presentation'
import { useOnboarding } from '../../store/onboarding'
import { useLocation, useNavigate } from 'react-router-dom'
import { findNavItem } from '../../lib/nav'
import { formatLongDate } from '../../lib/format'
import { useStore } from '../../store/useStore'
import { Avatar } from '../ui/Avatar'
import { HomeLogo } from './HomeLogo'
import { Notifications } from './Notifications'
import { demoNow } from '../../lib/demoClock'

function greeting(h: number) {
  if (h < 6) return 'İyi geceler'
  if (h < 12) return 'Günaydın'
  if (h < 18) return 'İyi günler'
  return 'İyi akşamlar'
}

/** Üst çubuk: telefonda logo + menü düğmesi; masaüstünde bölüm adı, arama, bildirimler ve kullanıcı */
export function Topbar({ onOpenMenu, onOpenSearch }: { onOpenMenu: () => void; onOpenSearch: () => void }) {
  const { pathname } = useLocation()
  const current = findNavItem(pathname) ?? (pathname.startsWith('/musteriler') ? findNavItem('/musteriler') : undefined)
  const user = useStore((s) => s.team.find((t) => t.id === s.settings.currentUserId)!)
  const now = demoNow()
  const navigate = useNavigate()
  const startTour = useOnboarding((s) => s.startTour)
  const isMac = typeof navigator !== 'undefined' && /Mac/i.test(navigator.platform)

  return (
    <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-3 border-b border-slate-200/80 bg-white/85 px-4 backdrop-blur-md sm:px-6 lg:h-16 lg:px-8">
      <div className="flex min-w-0 items-center gap-3">
        <button type="button" onClick={onOpenMenu} className="-ml-2 rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden" aria-label="Menüyü aç">
          <Menu className="h-5 w-5" />
        </button>
        <HomeLogo className="lg:hidden" withMark={false} />
        <div className="hidden min-w-0 lg:block">
          <p className="truncate text-sm font-semibold text-slate-900">
            {greeting(now.getHours())}, {user.name.split(' ')[0]}
          </p>
          <p className="truncate text-xs text-slate-500">
            {formatLongDate(now)} {current && current.path !== '/' && <>· {current.label}</>}
          </p>
        </div>
      </div>
      <div className="flex items-center gap-1.5 sm:gap-3">
        <button
          type="button"
          onClick={onOpenSearch}
          className="flex h-9 items-center gap-2 rounded-lg px-2 text-sm text-slate-500 hover:bg-slate-100 sm:w-64 sm:bg-slate-100/80 sm:px-3 sm:ring-1 sm:ring-inset sm:ring-slate-200 sm:hover:bg-slate-100"
          aria-label="Ara"
        >
          <Search className="h-4 w-4" aria-hidden />
          <span className="hidden flex-1 text-left sm:inline">Müşteri, fatura ara…</span>
          <kbd className="hidden rounded border border-slate-300 bg-white px-1.5 text-[10px] font-medium text-slate-500 sm:inline">{isMac ? '⌘' : 'Ctrl'} K</kbd>
        </button>
        <button
          type="button"
          onClick={() => usePresentation.getState().open()}
          className="flex h-9 items-center gap-1.5 rounded-lg px-2 text-sm font-medium text-brand-800 hover:bg-brand-50 sm:px-2.5"
          aria-label="Sunum modu: hazır senaryoyu başlat"
          title="Sunum modu"
        >
          <PresentationIcon className="h-5 w-5" aria-hidden />
          <span className="hidden xl:inline">Sunum</span>
        </button>
        <button
          type="button"
          onClick={() => { navigate('/'); startTour() }}
          className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-700"
          aria-label="Nasıl kullanılır? Turu başlat"
          title="Nasıl kullanılır?"
        >
          <CircleHelp className="h-5 w-5" aria-hidden />
        </button>
        <Notifications />
        <div className="hidden h-8 w-px bg-slate-200 sm:block" aria-hidden />
        <div className="flex items-center gap-2.5">
          <div className="hidden text-right sm:block">
            <p className="text-sm font-medium leading-tight text-slate-900">{user.name}</p>
            <p className="text-xs leading-tight text-slate-500">{user.title}</p>
          </div>
          <Avatar name={user.name} id={user.id} />
        </div>
      </div>
    </header>
  )
}
