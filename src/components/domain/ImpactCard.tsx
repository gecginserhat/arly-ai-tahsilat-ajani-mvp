import { ArrowRightLeft, ClipboardCheck, FlaskConical, Inbox, ShieldCheck, Sparkles } from 'lucide-react'
import { useMemo, type ReactNode } from 'react'
import { agentImpact } from '../../engine/impact'
import { numberPossessiveSuffix } from '../../engine/text'
import { formatPercent } from '../../lib/format'
import { useStore } from '../../store/useStore'
import { useShallow } from 'zustand/react/shallow'
import { Card } from '../ui/Card'

const pct = (r?: number) => (r === undefined ? '—' : formatPercent(r * 100))
/** "10 bekleyen hareketin 4'ü" */
const ofCount = (n: number) => `${n}'${numberPossessiveSuffix(n)}`

/**
 * "Arly'nin katkısı": ajanın işini ne kadar doğru ve güvenli yaptığını gösteren ölçümler.
 * Yalnızca kayıtlardan hesaplanır; zaman tasarrufu gibi ölçülemeyen tahminler gösterilmez.
 */
export function ImpactCard() {
  const s = useStore(useShallow((st) => ({ drafts: st.drafts, replies: st.replies, promises: st.promises, bankTransactions: st.bankTransactions, invoices: st.invoices, customers: st.customers })))
  const m = useMemo(() => agentImpact(s), [s])
  const session = m.bank.viaSuggestion + m.bank.viaManual

  return (
    <Card
      icon={Sparkles}
      title="Arly'nin katkısı"
      subtitle="Örnek veri ve bu oturumdaki işlemlerden hesaplanır"
      action={
        <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-900 ring-1 ring-amber-200">
          <FlaskConical className="h-3 w-3" aria-hidden /> simülasyon
        </span>
      }
    >
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Tile
          icon={ClipboardCheck}
          label="Taslaklar düzenlenmeden onaylandı"
          value={pct(m.drafts.asIsRate)}
          detail={`${m.drafts.approvedAsIs + m.drafts.approvedEdited} onaylanan taslağın ${ofCount(m.drafts.approvedAsIs)} olduğu gibi gitti · ${m.drafts.approvedEdited} düzenlendi · ${m.drafts.rejected} reddedildi`}
        />
        <Tile
          icon={ShieldCheck}
          label="Riskli mesaj durduruldu"
          value={String(m.safety.blockedLanguage + m.safety.withdrawnAfterPayment)}
          detail={`${m.safety.blockedLanguage} taslak baskı dili nedeniyle onaylanamadı · ${m.safety.withdrawnAfterPayment} taslak ödeme gelince geri çekildi · gönderilen mesajlarda baskı dili: ${m.safety.sentWithThreat}`}
        />
        <Tile
          icon={Inbox}
          label="Cevap okuması değiştirilmeden kabul"
          value={pct(m.replies.acceptedRate)}
          detail={`${m.replies.handled} işlenen cevabın ${ofCount(m.replies.handled - m.replies.corrected)} ajanın okumasıyla işlendi · ${m.replies.corrected} düzeltme`}
        />
        <Tile
          icon={ArrowRightLeft}
          label="Banka hareketi tek tıkla hazır"
          value={pct(m.bank.oneClickRate)}
          detail={`${m.bank.pending} bekleyen hareketin ${ofCount(m.bank.oneClickReady)} için yüksek güvenli öneri var${session ? ` · bu oturumda ${m.bank.viaSuggestion} öneriyle, ${m.bank.viaManual} elle eşleşti` : ''}`}
        />
      </div>
      <p className="mt-3 rounded-lg bg-slate-50 px-3 py-2 text-[11px] leading-relaxed text-slate-500">
        Pilotta ölçülecekler: ortalama gecikme (gün) ve DSO değişimi, ekibin tahsilata ayırdığı süre, söz tutulma oranı (şu an {pct(m.promises.keepRate)}, {m.promises.settled} sonuçlanan söz). Bu demoda zaman ya da para tasarrufu tahmini gösterilmez.
      </p>
    </Card>
  )
}

function Tile({ icon: Icon, label, value, detail }: { icon: typeof Sparkles; label: string; value: string; detail: ReactNode }) {
  return (
    <div className="rounded-xl border border-slate-100 bg-slate-50/60 p-3.5">
      <p className="flex items-center gap-1.5 text-xs font-medium text-slate-500"><Icon className="h-3.5 w-3.5 text-brand-600" aria-hidden /> {label}</p>
      <p className="mt-1 text-2xl font-semibold tabular text-slate-900">{value}</p>
      <p className="mt-1 text-[11px] leading-snug text-slate-500">{detail}</p>
    </div>
  )
}
