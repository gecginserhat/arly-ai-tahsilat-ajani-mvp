import { Menu } from 'lucide-react'
import { NavLink } from 'react-router-dom'
import { MOBILE_TABS, findNavItem } from '../../lib/nav'
import { useNavCounts } from '../../store/selectors'

const SHORT: Record<string, string> = { '/': 'Özet', '/onay-kuyrugu': 'Onay', '/arama-listesi': 'Arama', '/gelen-cevaplar': 'Cevaplar' }

/** Telefonda ekranın altında sabit duran kısayol menüsü */
export function BottomNav({ onOpenMenu }: { onOpenMenu: () => void }) {
  const counts = useNavCounts()
  const tabs = MOBILE_TABS.map((p) => findNavItem(p)!).filter(Boolean)
  return (
    <nav
      data-tour="menu"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-200 bg-white/95 backdrop-blur lg:hidden"
      style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
      aria-label="Kısayollar"
    >
      <ul className="grid grid-cols-5">
        {tabs.map(({ path, icon: Icon }) => (
          <li key={path}>
            <NavLink
              to={path}
              end={path === '/'}
              className={({ isActive }) => `relative flex flex-col items-center gap-0.5 py-2 text-[11px] ${isActive ? 'font-semibold text-brand-800' : 'text-slate-500'}`}
            >
              {({ isActive }) => (
                <>
                  {isActive && <span className="absolute inset-x-6 top-0 h-0.5 rounded-b-full bg-gradient-to-r from-cyan-400 to-fuchsia-500" aria-hidden />}
                  <span className="relative">
                    <Icon className="h-5 w-5" aria-hidden />
                    {!!counts[path] && (
                      <span className="absolute -right-2.5 -top-1.5 min-w-4 rounded-full bg-rose-500 px-1 text-center text-[10px] font-semibold leading-4 text-white tabular">
                        {counts[path]}
                      </span>
                    )}
                  </span>
                  {SHORT[path]}
                </>
              )}
            </NavLink>
          </li>
        ))}
        <li>
          <button type="button" onClick={onOpenMenu} className="flex w-full flex-col items-center gap-0.5 py-2 text-[11px] text-slate-500">
            <Menu className="h-5 w-5" aria-hidden />
            Menü
          </button>
        </li>
      </ul>
    </nav>
  )
}
