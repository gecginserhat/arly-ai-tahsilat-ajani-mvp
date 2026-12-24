import { openAmount } from '../engine/invoices'
import { formatDateTR } from '../engine/text'
import { useStore } from '../pilot/store'
import { money } from './format'

/** Yeni listede olmayan faturalar silinmez; ödenip ödenmediği sorulur */
export function MissingQuestion({ ids }: { ids: string[] }) {
  const { customers, invoices, answerMissing } = useStore()
  const list = invoices.filter((i) => ids.includes(i.id) && i.missingSince && openAmount(i) > 0)
  if (!list.length) return null
  return (
    <section className="ask">
      <h2>Bunlar ödendi mi?</h2>
      <p>{list.length} fatura son listede yok. Siz cevaplayana kadar açık sayılıyor.</p>
      <ul>
        {list.map((i) => (
          <li key={i.id}>
            <b>{customers.find((c) => c.id === i.customerId)?.name}</b>
            <span>{money(openAmount(i), i.currency)} · {i.no && `${i.no} · `}vade {formatDateTR(i.dueDate)}</span>
            <div className="pair">
              <button onClick={() => answerMissing([i.id], true)}>Ödendi</button>
              <button onClick={() => answerMissing([i.id], false)}>Hâlâ açık</button>
            </div>
          </li>
        ))}
      </ul>
      {list.length > 1 && (
        <div className="pair all">
          <button onClick={() => answerMissing(list.map((i) => i.id), true)}>Hepsi ödendi</button>
          <button onClick={() => answerMissing(list.map((i) => i.id), false)}>Hepsi açık</button>
        </div>
      )}
    </section>
  )
}
