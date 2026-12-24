import { useMemo, useState } from 'react'
import { openAmount } from '../engine/invoices'
import { normalizeTR } from '../engine/text'
import { openTotals } from '../pilot/mergeList'
import type { PilotData } from '../pilot/model'
import { CURRENCIES, money } from './format'
import { go } from './route'

export function Customers({ data }: { data: PilotData }) {
  const [q, setQ] = useState('')
  const totals = useMemo(() => openTotals(data.invoices), [data.invoices])
  const list = useMemo(() => data.customers
    .map((c) => {
      const open = data.invoices.filter((i) => i.customerId === c.id && openAmount(i) > 0)
      return { c, count: open.length, totals: openTotals(open) }
    })
    .sort((a, b) => Number(b.count > 0) - Number(a.count > 0) || (b.totals.TRY ?? 0) - (a.totals.TRY ?? 0)), [data])
  const shown = list.filter((x) => normalizeTR(x.c.name).includes(normalizeTR(q)))
  return (
    <>
      <h1>Müşteriler</h1>
      <p className="lead">Açık toplam: {CURRENCIES.filter((c) => totals[c]).map((c) => money(totals[c]!, c)).join(' + ') || 'yok'}</p>
      <label className="field"><span>Müşteri ara</span><input type="search" value={q} onChange={(e) => setQ(e.target.value)} /></label>
      <ul className="rows">
        {shown.map(({ c, count, totals: t }) => (
          <li key={c.id}><button className="row" onClick={() => go(`musteri-${c.id}`)}>
            <span><b>{c.name}</b><small>{count ? `${count} açık fatura` : 'Açık borcu yok'}</small></span>
            <span className="amt">{CURRENCIES.filter((x) => t[x]).map((x) => <span key={x}>{money(t[x]!, x)}</span>)}</span>
          </button></li>
        ))}
      </ul>
      {!shown.length && <p className="small">Bu adla müşteri yok.</p>}
    </>
  )
}
