import { NavLink } from 'react-router-dom'
import { HUE_CLASSES, NAV_GROUPS } from '../../lib/nav'
import { useNavCounts } from '../../store/selectors'

interface NavListProps {
  /** Çekmecede bir bağlantıya tıklanınca çekmeceyi kapatmak için */
  onNavigate?: () => void
}

/** Yan menü listesi: her grup kendi rengini taşır, bekleyen işler rozetle görünür */
export function NavList({ onNavigate }: NavListProps) {
  const counts = useNavCounts()
  return (
    <nav className="flex flex-col gap-4" aria-label="Ana menü">
      {NAV_GROUPS.map((group) => {
        const hue = HUE_CLASSES[group.hue]
        return (
          <div key={group.title}>
            <p className={`mb-1 flex items-center gap-2 px-3 text-[10.5px] font-semibold uppercase tracking-[0.1em] ${hue.title}`}>
              <span className={`h-1 w-1 rounded-full bg-gradient-to-r ${hue.bar}`} aria-hidden />
              {group.title}
            </p>
            <ul className="flex flex-col gap-0.5">
              {group.items.map(({ path, label, icon: Icon }) => {
                const count = counts[path]
                return (
                  <li key={path}>
                    <NavLink
                      to={path}
                      end={path === '/'}
                      onClick={onNavigate}
                      className={({ isActive }) =>
                        `group relative flex items-center gap-2.5 rounded-xl py-[5px] pl-2 pr-2.5 text-[13.5px] transition-all duration-200 ${
                          isActive
                            ? 'bg-gradient-to-r from-white/[0.12] to-white/[0.03] font-medium text-white ring-1 ring-inset ring-white/10'
                            : 'text-indigo-100/70 hover:translate-x-0.5 hover:bg-white/[0.05] hover:text-white'
                        }`
                      }
                    >
                      {({ isActive }) => (
                        <>
                          {isActive && <span className={`absolute -left-3 inset-y-1.5 w-1 rounded-r-full bg-gradient-to-b ${hue.bar} shadow-[0_0_12px_2px] shadow-current`} aria-hidden />}
                          <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg transition-all duration-200 ${isActive ? hue.active : `${hue.tile} group-hover:scale-105`}`}>
                            <Icon className="h-[15px] w-[15px]" aria-hidden />
                          </span>
                          <span className="flex-1 truncate">{label}</span>
                          {!!count && (
                            <span
                              className={`min-w-5 rounded-full px-1.5 text-center text-[11px] font-semibold leading-5 tabular ${isActive ? hue.activeBadge : hue.badge}`}
                              aria-label={`${count} bekleyen`}
                            >
                              {count}
                            </span>
                          )}
                        </>
                      )}
                    </NavLink>
                  </li>
                )
              })}
            </ul>
          </div>
        )
      })}
    </nav>
  )
}
