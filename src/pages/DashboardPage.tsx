import {
  ArrowRight,
  Bot,
  CalendarClock,
  ChartColumn,
  CircleGauge,
  ClipboardCheck,
  Clock3,
  Handshake,
  Landmark,
  MessageSquareText,
  PhoneCall,
  ScrollText,
  Sparkles,
  Table2,
  TrendingUp,
  TriangleAlert,
  Wallet,
} from 'lucide-react'
import { lazy, Suspense, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { FORECAST_SERIES } from '../components/charts/series'
import { ScoreRing, SegmentBadge } from '../components/domain/indicators'
import { GettingStarted } from '../components/onboarding/GettingStarted'
import { Avatar } from '../components/ui/Avatar'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { KpiTile } from '../components/ui/KpiTile'
import { ChartSkeleton } from '../components/ui/Skeleton'
import { addDays, diffDays } from '../engine/dates'
import { formatDate, formatPercent, formatRelative, formatTL0, formatTLCompact } from '../lib/format'
import { todayISO, useCallList, useForecast, useInsights, useKpis, useMemberName, useNavCounts } from '../store/selectors'
import { useStore } from '../store/useStore'

// Grafik kütüphanesi ayrı parçada yüklenir: ilk açılış hızlı kalır
const AgingChart = lazy(() => import('../components/charts/AgingChart'))
const ForecastChart = lazy(() => import('../components/charts/ForecastChart'))

export default function DashboardPage() {
  const kpi = useKpis()
  const forecast = useForecast(30)
  const insights = useInsights()
  const counts = useNavCounts()
  const calls = useCallList()
  const navigate = useNavigate()
  const customers = useStore((s) => s.customers)
  const promises = useStore((s) => s.promises)
  const cheques = useStore((s) => s.cheques)
  const audit = useStore((s) => s.audit)
  const memberName = useMemberName()
  const [showTable, setShowTable] = useState(false)
  const today = todayISO()

  const overdueShare = kpi.receivables ? (kpi.overdue / kpi.receivables) * 100 : 0
  const promisesToday = promises.filter((p) => p.status === 'bekliyor' && p.promisedDate === today).length
  const chequesSoon = cheques.filter((c) => (c.status === 'portfoyde' || c.status === 'tahsilde') && diffDays(today, c.dueDate) >= 0 && diffDays(today, c.dueDate) <= 7)

  const topRisk = useMemo(
    () =>
      customers
        .map((c) => ({ c, i: insights.get(c.id)! }))
        .filter((x) => x.i.overdue > 0)
        .sort((a, b) => b.i.overdue - a.i.overdue)
        .slice(0, 5),
    [customers, insights],
  )

  const weekly = useMemo(() => {
    const rows: { label: string; fatura: number; soz: number; cek: number; total: number }[] = []
    for (let w = 0; w < 5; w++) {
      const slice = forecast.days.slice(w * 7, w * 7 + 7)
      if (!slice.length) continue
      const sum = (k: 'fatura' | 'soz' | 'cek' | 'total') => slice.reduce((s, d) => s + d[k], 0)
      rows.push({ label: `${formatDate(slice[0].date).slice(0, 5)} – ${formatDate(slice[slice.length - 1].date).slice(0, 5)}`, fatura: sum('fatura'), soz: sum('soz'), cek: sum('cek'), total: sum('total') })
    }
    return rows
  }, [forecast])

  const todo = [
    { n: counts['/onay-kuyrugu'], label: 'Onay bekleyen mesaj taslağı', to: '/onay-kuyrugu', icon: ClipboardCheck, tone: 'bg-brand-50 text-brand-700' },
    { n: counts['/arama-listesi'], label: 'Bugün aranacak müşteri', to: '/arama-listesi', icon: PhoneCall, tone: 'bg-violet-50 text-violet-700' },
    { n: counts['/gelen-cevaplar'], label: 'İşlenmemiş müşteri cevabı', to: '/gelen-cevaplar', icon: MessageSquareText, tone: 'bg-sky-50 text-sky-700' },
    { n: promisesToday, label: 'Bugün vadesi gelen ödeme sözü', to: '/odeme-sozleri', icon: Handshake, tone: 'bg-amber-50 text-amber-700' },
    { n: counts['/banka-mutabakati'], label: 'Eşleşme bekleyen banka hareketi', to: '/banka-mutabakati', icon: Landmark, tone: 'bg-emerald-50 text-emerald-700' },
    { n: chequesSoon.length, label: '7 gün içinde vadesi gelen çek/senet', to: '/cek-senet', icon: ScrollText, tone: 'bg-slate-100 text-slate-700' },
  ]
  const todoTotal = todo.reduce((s, t) => s + t.n, 0)

  return (
    <div className="space-y-6">
      {/* Karşılama: ajanın sabah özeti + tek kahraman rakam */}
      <section data-tour="ozet" className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-brand-950 via-brand-800 to-violet-800 p-6 text-white shadow-lg shadow-brand-900/20 sm:p-7">
        <div className="pointer-events-none absolute -right-16 -top-20 h-72 w-72 rounded-full bg-accent-400/20 blur-3xl" aria-hidden />
        <div className="pointer-events-none absolute bottom-0 right-0 h-full w-1/2 opacity-[0.07]" aria-hidden style={{ backgroundImage: 'radial-gradient(circle at 1px 1px, white 1px, transparent 0)', backgroundSize: '18px 18px' }} />
        <div className="relative grid gap-6 lg:grid-cols-[1.4fr_1fr] lg:items-center">
          <div>
            <p className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-2.5 py-1 text-xs font-medium text-accent-200 ring-1 ring-white/15">
              <Sparkles className="h-3.5 w-3.5" aria-hidden /> Ajanın sabah özeti
            </p>
            <h1 className="mt-3 text-xl font-semibold leading-snug sm:text-2xl">
              {customers.length} müşteri tarandı. <span className="bg-gradient-to-r from-accent-300 to-fuchsia-300 bg-clip-text text-transparent">{todoTotal} iş</span> sizi bekliyor.
            </h1>
            <p className="mt-2 max-w-xl text-sm leading-relaxed text-brand-100/80">
              {counts['/onay-kuyrugu']} mesaj taslağı hazır, {counts['/gelen-cevaplar']} müşteri cevabı okundu ve sınıflandırıldı, {counts['/banka-mutabakati']} banka hareketi için eşleşme önerisi var.
              Hiçbir mesaj sizin onayınız olmadan gönderilmez.
            </p>
            <div className="mt-5 flex flex-wrap gap-2">
              <Link to="/onay-kuyrugu" className="inline-flex h-10 items-center gap-2 rounded-lg bg-accent-400 px-4 text-sm font-semibold text-brand-950 shadow-lg shadow-accent-500/30 transition hover:bg-accent-300 active:scale-[0.98]">
                <ClipboardCheck className="h-4 w-4" aria-hidden /> Onay kuyruğunu aç
              </Link>
              <Link to="/arama-listesi" className="inline-flex h-10 items-center gap-2 rounded-lg bg-white/10 px-4 text-sm font-medium text-white ring-1 ring-white/20 transition hover:bg-white/15">
                <PhoneCall className="h-4 w-4" aria-hidden /> Arama listesi ({calls.length})
              </Link>
            </div>
          </div>
          <div className="rounded-xl bg-white/[0.06] p-5 ring-1 ring-white/10 backdrop-blur-sm">
            <p className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide text-brand-200">
              <TrendingUp className="h-3.5 w-3.5" aria-hidden /> Önümüzdeki 30 günde beklenen nakit
            </p>
            <p className="mt-2 text-4xl font-semibold tracking-tight sm:text-5xl">{formatTLCompact(forecast.total)}</p>
            <div className="mt-4 space-y-2">
              {FORECAST_SERIES.map((s) => {
                const v = forecast.bySource[s.key]
                const pct = forecast.total ? (v / forecast.total) * 100 : 0
                return (
                  <div key={s.key} className="text-xs">
                    <div className="mb-1 flex justify-between text-brand-100/80">
                      <span className="flex items-center gap-1.5">
                        <span className="h-2 w-2 rounded-sm" style={{ background: s.color }} /> {s.label}
                      </span>
                      <span className="tabular text-white">{formatTL0(v)}</span>
                    </div>
                    <div className="h-1.5 overflow-hidden rounded-full bg-white/10">
                      <div className="h-full rounded-full transition-[width] duration-700" style={{ width: `${pct}%`, background: s.color }} />
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        </div>
      </section>

      <GettingStarted />

      {/* KPI kartları */}
      <div className="stagger grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiTile
          label="Toplam alacak" value={formatTLCompact(kpi.receivables)} icon={Wallet} trend={kpi.trendReceivables}
          delta={((kpi.receivables - kpi.receivablesPrev) / (kpi.receivablesPrev || 1)) * 100} formatDelta={(n) => formatPercent(n, 1)}
          deltaLabel="30 gün öncesine göre" upIsGood={false}
        />
        <KpiTile
          label="Vadesi geçen" value={formatTLCompact(kpi.overdue)} icon={TriangleAlert} accent="rose" trend={kpi.trendOverdue}
          delta={((kpi.overdue - kpi.overduePrev) / (kpi.overduePrev || 1)) * 100} formatDelta={(n) => formatPercent(n, 1)}
          deltaLabel={`· alacağın ${formatPercent(overdueShare)}'i`} upIsGood={false}
        />
        <KpiTile
          label="DSO · ortalama tahsilat süresi" value={`${Math.round(kpi.dso)} gün`} icon={Clock3} accent="amber" trend={kpi.trendDso}
          delta={kpi.dso - kpi.dsoPrev} formatDelta={(n) => `${Math.round(n)} gün`} deltaLabel="30 gün öncesine göre" upIsGood={false}
        />
        <KpiTile
          label="CEI · tahsilat etkinliği" value={formatPercent(kpi.cei)} icon={CircleGauge} accent="emerald" trend={kpi.trendCei}
          delta={kpi.cei - kpi.ceiPrev} formatDelta={(n) => `${Math.round(n)} puan`} deltaLabel="son 90 gün" upIsGood
        />
      </div>

      <div className="grid gap-6 xl:grid-cols-3">
        {/* Yaşlandırma */}
        <Card
          className="xl:col-span-2" icon={ChartColumn} title="Alacak yaşlandırma"
          subtitle="Açık bakiyenin vadeden bu yana geçen güne göre dağılımı · çubuğa tıklayınca faturalar açılır"
        >
          <Suspense fallback={<ChartSkeleton height={250} />}>
            <AgingChart data={kpi.aging} onSelect={(key) => navigate(`/faturalar?yas=${key}`)} />
          </Suspense>
          <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-5">
            {kpi.aging.map((b) => (
              <div key={b.key} className="rounded-lg bg-slate-50 px-3 py-2">
                <p className="text-[11px] text-slate-500">{b.label}</p>
                <p className="text-sm font-semibold tabular text-slate-900">{formatPercent(kpi.receivables ? (b.amount / kpi.receivables) * 100 : 0)}</p>
              </div>
            ))}
          </div>
        </Card>

        {/* Bugünün işleri */}
        <Card icon={CalendarClock} title="Bugünün işleri" subtitle={`${todoTotal} iş · öncelik sırasıyla`} bodyClassName="!px-2 !pb-2">
          <ul className="stagger">
            {todo.map((t) => (
              <li key={t.to + t.label}>
                <Link to={t.to} className={`group flex items-center gap-3 rounded-xl px-3 py-2.5 transition hover:bg-slate-50 ${t.n === 0 ? 'opacity-50' : ''}`}>
                  <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${t.tone}`}>
                    <t.icon className="h-4 w-4" aria-hidden />
                  </span>
                  <span className="flex-1 text-sm text-slate-700">{t.label}</span>
                  <span className="text-lg font-semibold tabular text-slate-900">{t.n}</span>
                  <ArrowRight className="h-4 w-4 text-slate-300 transition group-hover:translate-x-0.5 group-hover:text-brand-600" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      </div>

      <div className="grid gap-6 xl:grid-cols-3">
        {/* Nakit tahmini */}
        <Card
          className="xl:col-span-2" icon={TrendingUp} title="30 günlük nakit tahmini"
          subtitle="Açık faturalar × müşterinin ödeme davranışı + ödeme sözleri + portföydeki çek/senetler (olasılık ağırlıklı)"
          action={<Button size="sm" variant="ghost" icon={Table2} onClick={() => setShowTable((v) => !v)}>{showTable ? 'Grafik' : 'Tablo'}</Button>}
        >
          <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
            {FORECAST_SERIES.map((s) => (
              <span key={s.key} className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm" style={{ background: s.color }} /> {s.label}
              </span>
            ))}
          </div>
          {showTable ? (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-left text-xs text-slate-500">
                    <th className="py-2 font-medium">Hafta</th>
                    {FORECAST_SERIES.map((s) => <th key={s.key} className="py-2 text-right font-medium">{s.label}</th>)}
                    <th className="py-2 text-right font-medium">Toplam</th>
                  </tr>
                </thead>
                <tbody className="tabular">
                  {weekly.map((w) => (
                    <tr key={w.label} className="border-b border-slate-100">
                      <td className="py-2 text-slate-700">{w.label}</td>
                      <td className="py-2 text-right">{formatTL0(w.fatura)}</td>
                      <td className="py-2 text-right">{formatTL0(w.soz)}</td>
                      <td className="py-2 text-right">{formatTL0(w.cek)}</td>
                      <td className="py-2 text-right font-semibold text-slate-900">{formatTL0(w.total)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <Suspense fallback={<ChartSkeleton height={240} />}>
              <ForecastChart days={forecast.days} />
            </Suspense>
          )}
        </Card>

        {/* En çok gecikme */}
        <Card icon={TriangleAlert} title="En yüksek gecikme" subtitle="Vadesi geçen bakiyeye göre ilk 5 müşteri" bodyClassName="!px-2 !pb-2">
          <ul className="stagger">
            {topRisk.map(({ c, i }) => (
              <li key={c.id}>
                <Link to={`/musteriler/${c.id}`} className="flex items-center gap-3 rounded-xl px-3 py-2.5 hover:bg-slate-50">
                  <ScoreRing score={i.score} segment={i.segment} size={40} />
                  <div className="min-w-0 flex-1">
                    <p className="flex items-center gap-1.5 truncate text-sm font-medium text-slate-900">
                      {c.shortName} <SegmentBadge segment={i.segment} />
                    </p>
                    <p className="text-xs text-slate-500">{i.maxOverdueDays} gün gecikme · {i.openCount} açık fatura</p>
                  </div>
                  <p className="text-sm font-semibold tabular text-rose-700">{formatTLCompact(i.overdue)}</p>
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      </div>

      {/* Ajan ve ekip hareketleri */}
      <Card icon={Bot} title="Son hareketler" subtitle="Ajan ve ekip ne yaptı?" action={<Link to="/denetim-kaydi" className="text-xs font-medium text-brand-700 hover:underline">Tüm denetim kaydı</Link>}>
        <ol className="relative space-y-3 border-l border-slate-200 pl-5">
          {audit.slice(0, 6).map((a) => (
            <li key={a.id} className="relative">
              <span className={`absolute -left-[27px] top-1 flex h-3 w-3 items-center justify-center rounded-full ring-4 ring-white ${a.actorId === 'agent' ? 'bg-accent-500' : 'bg-brand-500'}`} aria-hidden />
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm">
                {a.actorId === 'agent' ? (
                  <span className="inline-flex items-center gap-1 font-medium text-accent-700"><Bot className="h-3.5 w-3.5" aria-hidden /> Arly ajanı</span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 font-medium text-slate-900"><Avatar name={memberName(a.actorId)} id={a.actorId} size="xs" /> {memberName(a.actorId)}</span>
                )}
                <span className="text-slate-600">{a.action.toLocaleLowerCase('tr-TR')}</span>
                <span className="text-xs text-slate-400">· {formatRelative(a.at)}</span>
              </div>
              <p className="text-xs text-slate-500">{a.detail}</p>
            </li>
          ))}
        </ol>
      </Card>
      <p className="text-center text-xs text-slate-400">Veriler {formatDate(addDays(today, 0))} itibarıyla hesaplanmıştır · Tüm veriler örnek veridir.</p>
    </div>
  )
}
