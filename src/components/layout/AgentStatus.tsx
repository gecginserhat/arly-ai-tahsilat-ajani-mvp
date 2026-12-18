import { Bot } from 'lucide-react'
import { useStore } from '../../store/useStore'

/** Ajanın canlı durumu ve bekleyen üretimi */
export function AgentStatus() {
  const drafts = useStore((s) => s.drafts.filter((d) => d.status === 'bekliyor').length)
  const replies = useStore((s) => s.replies.filter((r) => !r.handled).length)
  const ai = useStore((s) => s.settings.aiEnabled)
  return (
    <div className="flex items-center gap-2.5 rounded-xl bg-gradient-to-r from-cyan-400/10 via-indigo-400/10 to-fuchsia-400/10 p-2.5 ring-1 ring-white/10" title="Onayınız olmadan hiçbir mesaj gönderilmez.">
      <span className="relative flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-cyan-400 to-indigo-500 text-white shadow-md shadow-cyan-500/30">
        <Bot className="h-4 w-4" aria-hidden />
        <span className="absolute -right-0.5 -top-0.5 flex h-2.5 w-2.5">
          <span className="absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-70 animate-ping-slow" />
          <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-emerald-400 ring-2 ring-night-950" />
        </span>
      </span>
      <div className="min-w-0">
        <p className="text-xs font-semibold text-white">Arly ajanı aktif <span className="font-normal text-indigo-200/70">· {ai ? 'YZ + kural' : 'kural tabanlı'}</span></p>
        <p className="truncate text-[11px] text-indigo-100/70">
          <span className="font-medium text-white">{drafts}</span> taslak hazır · <span className="font-medium text-white">{replies}</span> cevap okundu
        </p>
      </div>
    </div>
  )
}
