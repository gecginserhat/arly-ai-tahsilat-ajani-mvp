import { ArrowDownUp, Building2, Gauge, Search, ShieldAlert, Users, Wallet } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ChannelBadge, ScoreRing, SegmentBadge } from '../components/domain/indicators'
import { Avatar } from '../components/ui/Avatar'
import { Card } from '../components/ui/Card'
import { EmptyState } from '../components/ui/EmptyState'
import { StatBox, inputCls, tdCls, thCls } from '../components/ui/form'
import { PageHeader } from '../components/ui/PageHeader'
import { Segmented } from '../components/ui/Segmented'
import { SEGMENT_INFO } from '../engine/scoring'
import { formatTL, formatTLCompact, formatPercent } from '../lib/format'
import { useInsights, type CustomerInsight } from '../store/selectors'
import { useStore } from '../store/useStore'
import type { Customer, Segment } from '../types'

type Sort = 'acik' | 'gecikme' | 'skor' | 'ad'
const SEGMENTS: Segment[] = ['A', 'B', 'C', 'D']
const selCls = inputCls.replace('w-full', 'w-auto')
const SEG_BAR: Record<Segment, string> = { A: 'bg-emerald-500', B: 'bg-sky-500', C: 'bg-amber-500', D: 'bg-rose-500' }

export default function CustomersPage() {
  const customers = useStore((s) => s.customers)
  const team = useStore((s) => s.team)
  const insights = useInsights()
  const navigate = useNavigate()
  const [q, setQ] = useState('')
  const [seg, setSeg] = useState<Segment | 'hepsi'>('hepsi')
  const [owner, setOwner] = useState('')
  const [sort, setSort] = useState<Sort>('acik')
  const [view, setView] = useState<'tablo' | 'kart'>('tablo')

  const rows = useMemo(() => {
    const needle = q.trim().toLocaleLowerCase('tr')
    return customers
      .map((c) => ({ c, i: insights.get(c.id)! }))
      .filter(({ c }) => !needle || `${c.name} ${c.code} ${c.contactName} ${c.city} ${c.sector}`.toLocaleLowerCase('tr').includes(needle))
      .filter(({ i }) => seg === 'hepsi' || i.segment === seg)
      .filter(({ c }) => !owner || c.assignedTo === owner)
      .sort((a, b) =>
        sort === 'acik' ? b.i.open - a.i.open : sort === 'gecikme' ? b.i.maxOverdueDays - a.i.maxOverdueDays : sort === 'skor' ? a.i.score - b.i.score : a.c.shortName.localeCompare(b.c.shortName, 'tr'),
      )
  }, [customers, insights, q, seg, owner, sort])

  const all = customers.map((c) => insights.get(c.id)!)
  const segCounts = Object.fromEntries(SEGMENTS.map((s) => [s, all.filter((i) => i.segment === s).length])) as Record<Segment, number>
  const overLimit = customers.filter((c) => insights.get(c.id)!.open > c.creditLimit).length
  const totalOpen = all.reduce((s, i) => s + i.open, 0)
  const top5 = [...all].sort((a, b) => b.open - a.open).slice(0, 5).reduce((s, i) => s + i.open, 0)

  return (
    <div className="space-y-5">
      <PageHeader title="Müşteriler" description="Ödeme skoru, segment ve açık bakiyeye göre müşteri portföyü. Skor; ortalama gecikme, bozulan sözler, limit kullanımı ve karşılıksız evrak geçmişinden hesaplanır." />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 stagger">
        <StatBox icon={Users} tone="brand" label="Aktif müşteri" value={customers.length} hint={`${team.length} kişilik ekip takip ediyor`} />
        <StatBox icon={Wallet} tone="accent" label="Toplam açık bakiye" value={formatTLCompact(totalOpen)} hint={`ilk 5 müşteri: ${formatPercent((top5 / Math.max(1, totalOpen)) * 100)}`} />
        <StatBox icon={ShieldAlert} tone="rose" label="Riskli (C + D)" value={segCounts.C + segCounts.D} hint="telefon ve yönetici takibi" />
        <StatBox icon={Gauge} tone="amber" label="Limiti aşan" value={overLimit} hint="yeni sevkiyatta teminat sorulmalı" />
      </div>

      <Card title="Segment dağılımı" subtitle="Bir segmente tıklayınca liste süzülür" icon={Gauge}>
        <div className="flex h-3 overflow-hidden rounded-full bg-slate-100" role="img" aria-label={SEGMENTS.map((s) => `${s}: ${segCounts[s]}`).join(', ')}>
          {SEGMENTS.map((s) => <div key={s} className={`${SEG_BAR[s]} transition-all`} style={{ width: `${(segCounts[s] / customers.length) * 100}%` }} />)}
        </div>
        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {SEGMENTS.map((s) => (
            <button key={s} type="button" onClick={() => setSeg(seg === s ? 'hepsi' : s)} aria-pressed={seg === s}
              className={`flex items-start gap-2.5 rounded-xl border p-2.5 text-left transition ${seg === s ? 'border-brand-300 bg-brand-50 ring-2 ring-brand-100' : 'border-slate-200 hover:bg-slate-50'}`}>
              <span className={`mt-1 h-2.5 w-2.5 shrink-0 rounded-full ${SEG_BAR[s]}`} />
              <span className="min-w-0">
                <span className="block text-sm font-semibold text-slate-800">{SEGMENT_INFO[s].label} <span className="tabular text-slate-400">· {segCounts[s]}</span></span>
                <span className="block text-[11px] leading-snug text-slate-500">{SEGMENT_INFO[s].description}</span>
              </span>
            </button>
          ))}
        </div>
      </Card>

      <Card flush>
        <div className="flex flex-col gap-3 border-b border-slate-100 p-4 lg:flex-row lg:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Unvan, cari kod, yetkili, şehir" className={`${inputCls} pl-9`} aria-label="Müşteri ara" />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select value={owner} onChange={(e) => setOwner(e.target.value)} className={selCls} aria-label="Sorumlu">
              <option value="">Tüm sorumlular</option>
              {team.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
            </select>
            <label className="flex items-center gap-1.5 text-xs text-slate-500">
              <ArrowDownUp className="h-3.5 w-3.5" />
              <select value={sort} onChange={(e) => setSort(e.target.value as Sort)} className={selCls} aria-label="Sıralama">
                <option value="acik">Açık bakiye (yüksek)</option>
                <option value="gecikme">En uzun gecikme</option>
                <option value="skor">Skor (düşükten)</option>
                <option value="ad">Ada göre</option>
              </select>
            </label>
            <Segmented size="sm" value={view} onChange={setView} ariaLabel="Görünüm" options={[{ value: 'tablo', label: 'Tablo' }, { value: 'kart', label: 'Kart' }]} />
          </div>
        </div>

        {rows.length === 0 ? (
          <EmptyState icon={Building2} title="Eşleşen müşteri yok" description="Arama ya da filtreleri değiştirin." />
        ) : view === 'tablo' ? (
          <>
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full text-sm">
                <thead className="bg-slate-50/70">
                  <tr>
                    <th className={thCls}>Müşteri</th>
                    <th className={thCls}>Skor</th>
                    <th className={`${thCls} text-right`}>Açık bakiye</th>
                    <th className={`${thCls} text-right`}>Vadesi geçen</th>
                    <th className={thCls}>Limit kullanımı</th>
                    <th className={thCls}>Sorumlu</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {rows.map(({ c, i }) => {
                    const util = c.creditLimit ? i.open / c.creditLimit : 0
                    const member = team.find((t) => t.id === c.assignedTo)
                    return (
                      <tr key={c.id} onClick={() => navigate(`/musteriler/${c.id}`)} className="cursor-pointer hover:bg-brand-50/40">
                        <td className={tdCls}>
                          <Link to={`/musteriler/${c.id}`} onClick={(e) => e.stopPropagation()} className="font-medium text-slate-900 hover:text-brand-700">{c.shortName}</Link>
                          <p className="text-[11px] text-slate-400">{c.code} · {c.sector} · {c.city}</p>
                        </td>
                        <td className={tdCls}><div className="flex items-center gap-2"><ScoreRing score={i.score} segment={i.segment} size={36} /><SegmentBadge segment={i.segment} /></div></td>
                        <td className={`${tdCls} whitespace-nowrap text-right font-semibold tabular text-slate-900`}>{formatTL(i.open)}</td>
                        <td className={`${tdCls} whitespace-nowrap text-right tabular`}>
                          <p className={i.overdue ? 'text-rose-600' : 'text-slate-400'}>{i.overdue ? formatTL(i.overdue) : '—'}</p>
                          {i.maxOverdueDays > 0 && <p className="text-[11px] text-slate-400">en eski {i.maxOverdueDays} gün</p>}
                        </td>
                        <td className={tdCls}><LimitBar util={util} limit={c.creditLimit} /></td>
                        <td className={tdCls}>
                          <div className="flex items-center gap-2">
                            {member && <Avatar name={member.name} id={member.id} size="xs" />}
                            <ChannelBadge channel={c.preferredChannel} compact />
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
            <div className="md:hidden"><CardsGrid rows={rows} /></div>
          </>
        ) : (
          <CardsGrid rows={rows} />
        )}
      </Card>
    </div>
  )
}

function LimitBar({ util, limit }: { util: number; limit: number }) {
  const pct = Math.round(util * 100)
  const tone = util > 1 ? 'bg-rose-500' : util > 0.8 ? 'bg-amber-500' : 'bg-brand-500'
  return (
    <div className="min-w-[120px]" title={`Kredi limiti ${formatTL(limit)}`}>
      <div className="h-1.5 overflow-hidden rounded-full bg-slate-100"><div className={`h-full rounded-full ${tone}`} style={{ width: `${Math.min(100, pct)}%` }} /></div>
      <p className={`mt-1 text-[11px] tabular ${util > 1 ? 'font-medium text-rose-600' : 'text-slate-500'}`}>%{pct} · limit {formatTLCompact(limit)}</p>
    </div>
  )
}

function CardsGrid({ rows }: { rows: { c: Customer; i: CustomerInsight }[] }) {
  return (
    <ul className="grid gap-3 p-4 sm:grid-cols-2 xl:grid-cols-3">
      {rows.map(({ c, i }) => (
        <li key={c.id}>
          <Link to={`/musteriler/${c.id}`} className="block rounded-2xl border border-slate-200 bg-white p-4 transition hover:-translate-y-0.5 hover:border-brand-200 hover:shadow-md">
            <div className="flex items-start gap-3">
              <ScoreRing score={i.score} segment={i.segment} />
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold text-slate-900">{c.shortName}</p>
                <p className="truncate text-xs text-slate-500">{c.sector} · {c.city}</p>
              </div>
              <SegmentBadge segment={i.segment} />
            </div>
            <div className="mt-3 grid grid-cols-2 gap-2 text-sm">
              <div><p className="text-[11px] text-slate-400">Açık</p><p className="font-semibold tabular text-slate-900">{formatTLCompact(i.open)}</p></div>
              <div><p className="text-[11px] text-slate-400">Vadesi geçen</p><p className={`font-semibold tabular ${i.overdue ? 'text-rose-600' : 'text-slate-400'}`}>{i.overdue ? formatTLCompact(i.overdue) : '—'}</p></div>
            </div>
            <div className="mt-3"><LimitBar util={c.creditLimit ? i.open / c.creditLimit : 0} limit={c.creditLimit} /></div>
          </Link>
        </li>
      ))}
    </ul>
  )
}

