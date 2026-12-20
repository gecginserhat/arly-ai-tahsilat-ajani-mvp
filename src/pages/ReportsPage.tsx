import { ChartColumn, Clock, Download, Gauge, Target, TrendingUp, Users } from 'lucide-react'
import { lazy, Suspense, useMemo, useState, type ReactNode } from 'react'
import { ACCURACY_SERIES, FLOW_SERIES, SINGLE_SERIES_COLOR } from '../components/charts/series'
import { ImpactCard } from '../components/domain/ImpactCard'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { tdCls, thCls } from '../components/ui/form'
import { PageHeader } from '../components/ui/PageHeader'
import { Segmented } from '../components/ui/Segmented'
import { ChartSkeleton } from '../components/ui/Skeleton'
import { addDays } from '../engine/dates'
import { collectionsBetween } from '../engine/metrics'
import { delayByCustomer, forecastAccuracy, monthlySeries } from '../engine/reports'
import { downloadCSV } from '../lib/csv'
import { formatPercent, formatTL, formatTLCompact } from '../lib/format'
import { todayISO, useKpis } from '../store/selectors'
import { useStore } from '../store/useStore'

const CollectionsChart = lazy(() => import('../components/charts/ReportCharts').then((m) => ({ default: m.CollectionsChart })))
const DsoChart = lazy(() => import('../components/charts/ReportCharts').then((m) => ({ default: m.DsoChart })))
const DelayChart = lazy(() => import('../components/charts/ReportCharts').then((m) => ({ default: m.DelayChart })))
const AccuracyChart = lazy(() => import('../components/charts/ReportCharts').then((m) => ({ default: m.AccuracyChart })))

type View = 'grafik' | 'tablo'

function Legend({ items }: { items: readonly { label: string; color: string }[] }) {
  return (
    <div className="mb-2 flex flex-wrap gap-4 text-xs text-slate-600">
      {items.map((i) => <span key={i.label} className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-sm" style={{ background: i.color }} />{i.label}</span>)}
    </div>
  )
}

function ChartCard({ title, subtitle, icon, legend, chart, table, height = 240 }: { title: string; subtitle: string; icon: typeof ChartColumn; legend?: readonly { label: string; color: string }[]; chart: ReactNode; table: ReactNode; height?: number }) {
  const [view, setView] = useState<View>('grafik')
  return (
    <Card title={title} subtitle={subtitle} icon={icon} action={<Segmented size="sm" value={view} onChange={setView} ariaLabel={`${title} görünümü`} options={[{ value: 'grafik', label: 'Grafik' }, { value: 'tablo', label: 'Tablo' }]} />}>
      {view === 'grafik' ? (
        <>
          {legend && <Legend items={legend} />}
          <Suspense fallback={<ChartSkeleton height={height} />}>{chart}</Suspense>
        </>
      ) : (
        <div className="overflow-x-auto">{table}</div>
      )}
    </Card>
  )
}

export default function ReportsPage() {
  const invoices = useStore((s) => s.invoices)
  const customers = useStore((s) => s.customers)
  const history = useStore((s) => s.forecastHistory)
  const kpis = useKpis()
  const today = todayISO()
  const months = useMemo(() => monthlySeries(invoices, today, 6), [invoices, today])
  const delays = useMemo(() => delayByCustomer(customers, invoices, 10), [customers, invoices])
  const accuracy = useMemo(() => forecastAccuracy(history), [history])
  const last30 = collectionsBetween(invoices, addDays(today, -30), today)
  const prev30 = collectionsBetween(invoices, addDays(today, -60), addDays(today, -30))
  const change = prev30 ? ((last30 - prev30) / prev30) * 100 : 0
  const full = months.filter((m) => !m.partial)
  const rate = full.length ? full.reduce((s, m) => s + m.collected, 0) / Math.max(1, full.reduce((s, m) => s + m.invoiced, 0)) : 0

  const exportCsv = () =>
    downloadCSV(`arly-aylik-rapor-${today}.csv`, [
      ['Ay', 'Faturalanan', 'Tahsil edilen', 'DSO (gün)', 'CEI (%)'],
      ...months.map((m) => [m.label, m.invoiced, m.collected, m.dso, m.cei]),
    ])

  return (
    <div className="space-y-5">
      <PageHeader title="Raporlar" description="Tahsilat performansı, DSO eğilimi, müşteri bazında gecikme ve nakit tahmininin isabeti. * işaretli ay devam ediyor." actions={<Button variant="secondary" icon={Download} onClick={exportCsv}>Aylık özeti indir</Button>} />

      <section className="grid gap-4 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_2px_rgba(21,10,53,0.04)] lg:grid-cols-[1.4fr_1fr_1fr_1fr] lg:items-center">
        <div>
          <p className="text-sm font-medium text-slate-500">Son 30 günde tahsil edilen</p>
          <p className="mt-1 text-4xl font-bold tracking-tight tabular text-slate-900">{formatTLCompact(last30)}</p>
          <p className={`mt-1 text-xs ${change >= 0 ? 'text-emerald-700' : 'text-rose-600'}`}>Önceki 30 güne göre {change >= 0 ? '+' : ''}{formatPercent(change)} · {formatTL(prev30)}</p>
        </div>
        <Mini icon={Clock} label="DSO" value={`${Math.round(kpis.dso)} gün`} hint="son 90 gün satışlarına göre" />
        <Mini icon={Gauge} label="CEI · 90 gün" value={formatPercent(kpis.cei)} hint="tahsilat etkinliği" />
        <Mini icon={TrendingUp} label="Tahsilat / fatura" value={formatPercent(rate * 100)} hint={`tamamlanan ${full.length} ay`} />
      </section>

      <ImpactCard />

      <div className="grid gap-5 xl:grid-cols-2">
        <ChartCard title="Faturalanan ve tahsil edilen" subtitle="Aylık, KDV dahil" icon={ChartColumn} legend={FLOW_SERIES} height={260}
          chart={<CollectionsChart data={months} />}
          table={<MonthTable rows={months} />} />
        <ChartCard title="DSO eğilimi" subtitle="Ay sonu alacak devir süresi (gün) · düşük olması iyidir" icon={Clock} legend={[{ label: 'DSO (gün)', color: SINGLE_SERIES_COLOR }]} height={220}
          chart={<DsoChart data={months} />}
          table={<MonthTable rows={months} />} />
        <ChartCard title="En çok geciken müşteriler" subtitle="Ödenen faturalarda tutara göre ağırlıklı ortalama gecikme" icon={Users} height={300}
          chart={<DelayChart data={delays} />}
          table={
            <table className="w-full text-sm"><thead className="bg-slate-50/70"><tr><th className={thCls}>Müşteri</th><th className={`${thCls} text-right`}>Ort. gecikme</th><th className={`${thCls} text-right`}>Ödenen fatura</th></tr></thead>
              <tbody className="divide-y divide-slate-100">{delays.map((d) => <tr key={d.customerId}><td className={tdCls}>{d.name}</td><td className={`${tdCls} text-right tabular`}>{d.avgDelay} gün</td><td className={`${tdCls} text-right tabular`}>{d.paidCount}</td></tr>)}</tbody></table>
          } />
        <ChartCard title="Nakit tahmini isabeti" subtitle={`Ajanın ay başı tahmini ve gerçekleşen tahsilat · ortalama sapma ${formatPercent(accuracy.mape, 2)}`} icon={Target} legend={ACCURACY_SERIES} height={220}
          chart={<AccuracyChart data={accuracy.rows} />}
          table={
            <table className="w-full text-sm"><thead className="bg-slate-50/70"><tr><th className={thCls}>Ay</th><th className={`${thCls} text-right`}>Tahmin</th><th className={`${thCls} text-right`}>Gerçekleşen</th><th className={`${thCls} text-right`}>Sapma</th></tr></thead>
              <tbody className="divide-y divide-slate-100">{accuracy.rows.map((r) => <tr key={r.month}><td className={tdCls}>{r.label}</td><td className={`${tdCls} text-right tabular`}>{formatTL(r.forecast)}</td><td className={`${tdCls} text-right tabular`}>{formatTL(r.actual)}</td><td className={`${tdCls} text-right tabular`}>{formatPercent(r.errorPct, 2)}</td></tr>)}</tbody></table>
          } />
      </div>
    </div>
  )
}

function Mini({ icon: Icon, label, value, hint }: { icon: typeof Clock; label: string; value: string; hint: string }) {
  return (
    <div className="flex items-center gap-3 border-slate-100 lg:border-l lg:pl-5">
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700"><Icon className="h-5 w-5" /></span>
      <div><p className="text-xs text-slate-500">{label}</p><p className="text-lg font-semibold tabular text-slate-900">{value}</p><p className="text-[11px] text-slate-400">{hint}</p></div>
    </div>
  )
}

function MonthTable({ rows }: { rows: ReturnType<typeof monthlySeries> }) {
  return (
    <table className="w-full min-w-[480px] text-sm">
      <thead className="bg-slate-50/70"><tr><th className={thCls}>Ay</th><th className={`${thCls} text-right`}>Faturalanan</th><th className={`${thCls} text-right`}>Tahsil edilen</th><th className={`${thCls} text-right`}>DSO</th><th className={`${thCls} text-right`}>CEI</th></tr></thead>
      <tbody className="divide-y divide-slate-100">
        {rows.map((m) => <tr key={m.month}><td className={tdCls}>{m.label}</td><td className={`${tdCls} text-right tabular`}>{formatTL(m.invoiced)}</td><td className={`${tdCls} text-right tabular`}>{formatTL(m.collected)}</td><td className={`${tdCls} text-right tabular`}>{m.dso} gün</td><td className={`${tdCls} text-right tabular`}>%{m.cei}</td></tr>)}
      </tbody>
    </table>
  )
}
