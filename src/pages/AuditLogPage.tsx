import { Bot, Download, History, Search, ShieldCheck, Sparkles, UserRound } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Avatar } from '../components/ui/Avatar'
import { Badge, type BadgeTone } from '../components/ui/Badge'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { EmptyState } from '../components/ui/EmptyState'
import { inputCls, StatBox } from '../components/ui/form'
import { PageHeader } from '../components/ui/PageHeader'
import { Segmented } from '../components/ui/Segmented'
import { addDays } from '../engine/dates'
import { downloadCSV } from '../lib/csv'
import { formatDate, formatLongDate, formatTime } from '../lib/format'
import { todayISO, useMemberName } from '../store/selectors'
import { AGENT_ID, useStore } from '../store/useStore'

type Range = 'bugun' | '7' | '30' | 'tumu'
const PAGE = 60
const selCls = inputCls.replace('w-full', 'w-auto')

/** İşlem adına göre renk: onay/ret/ayar gibi önemli olaylar bir bakışta ayrışsın */
function actionTone(action: string): BadgeTone {
  if (/reddedildi|bozuldu|karşılıksız|silindi/i.test(action)) return 'danger'
  if (/onaylandı|tutuldu|eşleştirildi|tamamlandı|çözüldü|tahsil/i.test(action)) return 'success'
  if (/ayar|değiştirildi|sıfırla/i.test(action)) return 'violet'
  if (/yapay zekâ/i.test(action)) return 'info'
  if (/düzenlendi|güncellendi|düzeltildi/i.test(action)) return 'warning'
  return 'neutral'
}

export default function AuditLogPage() {
  const audit = useStore((s) => s.audit)
  const team = useStore((s) => s.team)
  const memberName = useMemberName()
  const today = todayISO()
  const [q, setQ] = useState('')
  const [actor, setActor] = useState('')
  const [entity, setEntity] = useState('')
  const [range, setRange] = useState<Range>('30')
  const [limit, setLimit] = useState(PAGE)

  const entities = useMemo(() => [...new Set(audit.map((a) => a.entity))].sort((a, b) => a.localeCompare(b, 'tr')), [audit])

  const filtered = useMemo(() => {
    const from = range === 'tumu' ? '' : range === 'bugun' ? today : addDays(today, -Number(range) + 1)
    const needle = q.trim().toLocaleLowerCase('tr-TR')
    return audit.filter((a) => {
      if (from && a.at.slice(0, 10) < from) return false
      if (actor && a.actorId !== actor) return false
      if (entity && a.entity !== entity) return false
      if (needle && !`${a.action} ${a.entity} ${a.detail}`.toLocaleLowerCase('tr-TR').includes(needle)) return false
      return true
    })
  }, [audit, range, today, q, actor, entity])

  const stats = useMemo(() => {
    const todays = audit.filter((a) => a.at.startsWith(today))
    return {
      today: todays.length,
      human: todays.filter((a) => a.actorId !== AGENT_ID).length,
      agent: todays.filter((a) => a.actorId === AGENT_ID).length,
      approvals: audit.filter((a) => /Taslak onaylandı|planlandı/.test(a.action) && a.at.slice(0, 10) >= addDays(today, -6)).length,
    }
  }, [audit, today])

  const groups = useMemo(() => {
    const map = new Map<string, typeof filtered>()
    for (const a of filtered.slice(0, limit)) {
      const d = a.at.slice(0, 10)
      map.set(d, [...(map.get(d) ?? []), a])
    }
    return [...map.entries()]
  }, [filtered, limit])

  const exportCSV = () => {
    downloadCSV(`arly-denetim-kaydi-${today}.csv`, [
      ['Tarih', 'Saat', 'Kim', 'İşlem', 'Kayıt türü', 'Kayıt no', 'Ayrıntı'],
      ...filtered.map((a) => [formatDate(a.at.slice(0, 10)), formatTime(a.at), memberName(a.actorId), a.action, a.entity, a.entityId ?? '', a.detail]),
    ])
  }

  const dayLabel = (d: string) => (d === today ? 'Bugün' : d === addDays(today, -1) ? 'Dün' : formatLongDate(new Date(`${d}T12:00:00`)))
  const hasFilter = q || actor || entity || range !== '30'

  return (
    <div className="space-y-5">
      <PageHeader
        title="Denetim kaydı"
        description="Ajanın ve ekibin yaptığı her işlem zaman damgasıyla burada. Kayıtlar düzenlenemez; yalnız okunur ve dışa aktarılır."
        actions={<Button variant="secondary" icon={Download} onClick={exportCSV} disabled={!filtered.length}>CSV indir</Button>}
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatBox label="Bugünkü işlem" value={stats.today} icon={History} tone="brand" />
        <StatBox label="Ekip işlemi (bugün)" value={stats.human} icon={UserRound} tone="emerald" />
        <StatBox label="Ajan işlemi (bugün)" value={stats.agent} icon={Bot} tone="accent" />
        <StatBox label="Onaylanan mesaj (7 gün)" value={stats.approvals} icon={ShieldCheck} tone="amber" hint="Her gönderim bir insan onayıyla" />
      </div>

      <Card flush>
        <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 p-4">
          <div className="relative min-w-[200px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden />
            <input value={q} onChange={(e) => { setQ(e.target.value); setLimit(PAGE) }} placeholder="İşlem, müşteri ya da ayrıntı ara" className={`${inputCls} pl-9`} aria-label="Denetim kaydında ara" />
          </div>
          <select value={actor} onChange={(e) => { setActor(e.target.value); setLimit(PAGE) }} className={selCls} aria-label="Kim">
            <option value="">Herkes</option>
            <option value={AGENT_ID}>Arly ajanı</option>
            {team.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
          </select>
          <select value={entity} onChange={(e) => { setEntity(e.target.value); setLimit(PAGE) }} className={selCls} aria-label="Kayıt türü">
            <option value="">Tüm kayıtlar</option>
            {entities.map((e) => <option key={e} value={e}>{e}</option>)}
          </select>
          <Segmented<Range>
            size="sm" value={range} onChange={(r) => { setRange(r); setLimit(PAGE) }} ariaLabel="Zaman aralığı"
            options={[{ value: 'bugun', label: 'Bugün' }, { value: '7', label: '7 gün' }, { value: '30', label: '30 gün' }, { value: 'tumu', label: 'Tümü' }]}
          />
        </div>

        <div className="flex items-center justify-between px-4 py-2 text-xs text-slate-500">
          <span><span className="font-semibold text-slate-700">{filtered.length}</span> kayıt</span>
          {hasFilter && (
            <button type="button" className="font-medium text-brand-700 hover:underline" onClick={() => { setQ(''); setActor(''); setEntity(''); setRange('30'); setLimit(PAGE) }}>
              Filtreleri temizle
            </button>
          )}
        </div>

        {filtered.length === 0 ? (
          <div className="p-6">
            <EmptyState icon={History} title="Bu filtrelerle kayıt yok" description="Zaman aralığını genişletin ya da aramayı değiştirin." />
          </div>
        ) : (
          <div className="pb-2">
            {groups.map(([day, rows]) => (
              <section key={day}>
                <h3 className="sticky top-0 z-[1] border-y border-slate-100 bg-slate-50/95 px-4 py-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500 backdrop-blur">
                  {dayLabel(day)} <span className="font-normal normal-case text-slate-400">· {rows.length} işlem</span>
                </h3>
                <ol>
                  {rows.map((a) => {
                    const isAgent = a.actorId === AGENT_ID
                    return (
                      <li key={a.id} className="flex items-start gap-3 border-b border-slate-50 px-4 py-2.5 last:border-0 hover:bg-slate-50/60">
                        <span className="w-11 shrink-0 pt-0.5 text-xs tabular text-slate-400">{formatTime(a.at)}</span>
                        {isAgent ? (
                          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-accent-400 to-brand-600 text-white" aria-hidden>
                            {/yapay zekâ/i.test(a.action) ? <Sparkles className="h-3.5 w-3.5" /> : <Bot className="h-3.5 w-3.5" />}
                          </span>
                        ) : (
                          <Avatar name={memberName(a.actorId)} size="sm" />
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                            <Badge tone={actionTone(a.action)}>{a.action}</Badge>
                            <span className="text-xs text-slate-400">{a.entity}</span>
                          </div>
                          <p className="mt-0.5 break-words text-sm text-slate-700">{a.detail || '—'}</p>
                          <p className="text-[11px] text-slate-400">{isAgent ? 'Arly ajanı (otomatik)' : memberName(a.actorId)}</p>
                        </div>
                      </li>
                    )
                  })}
                </ol>
              </section>
            ))}
            {filtered.length > limit && (
              <div className="flex justify-center p-3">
                <Button variant="ghost" onClick={() => setLimit((l) => l + PAGE)}>Daha fazla göster ({filtered.length - limit} kayıt kaldı)</Button>
              </div>
            )}
          </div>
        )}
      </Card>
    </div>
  )
}
