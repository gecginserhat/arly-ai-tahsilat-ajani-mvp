import { useStore } from '../../store/useStore'
import { initialsOf } from '../ui/Avatar'

/** Menünün altında: oturumdaki kullanıcı ve (hayali) firma */
export function CompanyBadge() {
  const user = useStore((s) => s.team.find((t) => t.id === s.settings.currentUserId)!)
  return (
    <div className="flex items-center gap-2.5 px-1">
      <span className="rounded-full bg-gradient-to-br from-cyan-300 via-indigo-400 to-fuchsia-400 p-[2px]" aria-hidden>
        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-night-950 text-[11px] font-bold text-white">{initialsOf(user.name)}</span>
      </span>
      <div className="min-w-0">
        <p className="truncate text-xs font-medium text-white">{user.name}</p>
        <p className="truncate text-[11px] text-indigo-200/60">Ege Ambalaj A.Ş. · örnek firma</p>
      </div>
    </div>
  )
}
