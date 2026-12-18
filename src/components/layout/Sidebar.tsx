import { Logo } from '../ui/Logo'
import { AgentStatus } from './AgentStatus'
import { CompanyBadge } from './CompanyBadge'
import { DailyProgress } from './DailyProgress'
import { NavList } from './NavList'
import { SidebarGlow } from './SidebarGlow'

/** Masaüstü yan menü (lg ve üstü ekranlarda görünür) */
export function Sidebar() {
  return (
    <aside className="relative hidden w-[272px] shrink-0 flex-col border-r border-white/5 lg:flex">
      <SidebarGlow />
      <div className="relative flex h-16 items-center px-5">
        <Logo inverted />
      </div>
      <div className="relative px-4 pb-3">
        <DailyProgress />
      </div>
      <div data-tour="menu" className="relative flex-1 overflow-y-auto px-4 pb-4 scrollbar-thin">
        <NavList />
      </div>
      <div className="relative space-y-2.5 border-t border-white/10 p-3">
        <AgentStatus />
        <CompanyBadge />
      </div>
    </aside>
  )
}
