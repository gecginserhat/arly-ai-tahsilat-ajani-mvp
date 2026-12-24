/**
 * Yeni listeyi eldeki kayıtlarla birleştirir.
 * Hiçbir fatura silinmez, not ve söz kaybolmaz; emin olunmayan müşteri eşleşmesi soru olarak döner.
 */
import type { Currency, ImportRow } from '../engine/importer'
import { openAmount, round2 } from '../engine/invoices'
import { nameSimilarity, normalizeTR } from '../engine/text'
import { localStamp, toISODate } from '../engine/dates'
import { makeId, type PilotCustomer, type PilotData, type PilotInvoice } from './model'

/** Yalnız harf büyüklüğü, noktalama, Türkçe harf ve kısaltma farkını giderir: "ABC San. ve Tic. A.Ş." = "abc sanayi ticaret as" */
export function nameKey(name: string): string {
  return ` ${normalizeTR(name)} `
    .replace(/ (limited|ltd) (sirketi|sti) | ltdsti | limited | ltd /g, ' ltd ')
    .replace(/ anonim sirketi | a s /g, ' as ')
    .replace(/ sanayi(i)? /g, ' san ')
    .replace(/ ticaret(i)? /g, ' tic ')
    .replace(/ ve /g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

const LEGAL = new Set(['ltd', 'as', 'san', 'tic', 'sti', 'sirketi'])
/** Şirket türü ve boşluklar atılmış ad */
const coreName = (key: string) => key.split(' ').filter((t) => !LEGAL.has(t)).join('')

/** İki metin en çok `max` harf farkıyla aynı mı? */
export function withinEdits(a: string, b: string, max: number): boolean {
  if (Math.abs(a.length - b.length) > max) return false
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    const row = [i]
    for (let j = 1; j <= b.length; j++) row[j] = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
    if (Math.min(...row) > max) return false
    prev = row
  }
  return prev[b.length] <= max
}

const phoneKey = (p: string) => p.replace(/\D/g, '').slice(-10)

interface Party {
  id: string
  name: string
  keys: string[]
  cores: string[]
  codes: string[]
  phone: string
  email: string
  nos: Set<string>
  rows: ImportRow[]
  existing?: PilotCustomer
}

export interface MergeQuestion {
  id: string
  a: { name: string; code: string; detail: string }
  b: { name: string; code: string; detail: string }
  reason: string
}
export type Answer = 'ayni' | 'farkli'

/** Dosyadaki satırları kesin aynı olan adlara göre gruplar: aynı yazım ve çelişmeyen cari kod */
function groupRows(rows: ImportRow[]): Party[] {
  const codesOf = new Map<string, Set<string>>()
  for (const r of rows) {
    const k = nameKey(r.name)
    if (!codesOf.has(k)) codesOf.set(k, new Set())
    if (r.code) codesOf.get(k)!.add(r.code)
  }
  const groups = new Map<string, Party>()
  for (const r of rows) {
    const k = nameKey(r.name)
    const codes = codesOf.get(k)!
    const code = codes.size === 1 ? [...codes][0] : r.code
    const id = `${k}|${code.replace(/~/g, '-')}`
    let g = groups.get(id)
    if (!g) groups.set(id, (g = { id, name: r.name, keys: [k], cores: [coreName(k)], codes: code ? [code] : [], phone: '', email: '', nos: new Set(), rows: [] }))
    g.rows.push(r)
    g.phone ||= r.phone
    g.email ||= r.email
    if (r.no.length >= 5) g.nos.add(normalizeTR(r.no))
  }
  return [...groups.values()]
}

const compatible = (a: Party, b: Party) => !a.codes.length || !b.codes.length || a.codes.some((c) => b.codes.includes(c))

/** Aynı olabilirler mi? Sebebi döner; şüphe yoksa undefined */
function suspicion(a: Party, b: Party): string | undefined {
  if (a.codes.some((c) => b.codes.includes(c))) return 'Cari kodları aynı, adları farklı yazılmış.'
  if (a.keys.some((k) => b.keys.includes(k))) return compatible(a, b) ? 'Adları aynı.' : 'Adları aynı, cari kodları farklı.'
  if (phoneKey(a.phone).length === 10 && phoneKey(a.phone) === phoneKey(b.phone)) return 'Telefon numaraları aynı.'
  if (a.email && a.email.toLowerCase() === b.email.toLowerCase()) return 'E-posta adresleri aynı.'
  for (const n of a.nos) if (b.nos.has(n)) return 'Aynı fatura numarası ikisinde de var.'
  for (const x of a.cores)
    for (const y of b.cores) {
      if (x && x === y) return 'Adları aynı, yalnız şirket türü ya da boşluk farklı.'
      const len = Math.min(x.length, y.length)
      if (len >= 5 && withinEdits(x, y, len >= 10 ? 2 : 1)) return 'Adları birkaç harf dışında aynı.'
    }
  if (nameSimilarity(a.name, b.name) >= 0.6) return 'Adları birbirine benziyor.'
  return undefined
}

interface Matching {
  groups: Party[]
  existing: Party[]
  /** Kesin eşleşme: grup id → müşteri id */
  certain: Map<string, string>
  questions: MergeQuestion[]
}

const CUR: Record<Currency, string> = { TRY: 'TL', USD: 'USD', EUR: 'EUR', GBP: 'GBP' }
const describeSum = (items: { amount: number; currency: Currency }[]) => {
  const by = new Map<Currency, number>()
  for (const i of items) by.set(i.currency, round2((by.get(i.currency) ?? 0) + i.amount))
  return `${items.length} fatura, ${[...by].map(([c, n]) => `${n.toLocaleString('tr-TR', { minimumFractionDigits: 2 })} ${CUR[c]}`).join(' + ') || '0 TL'}`
}

export function matchCustomers(data: PilotData, rows: ImportRow[]): Matching {
  const groups = groupRows(rows)
  const existing = data.customers.map((c): Party => {
    const own = data.invoices.filter((i) => i.customerId === c.id)
    return {
      id: c.id, name: c.name, keys: c.aliases, cores: c.aliases.map(coreName), codes: c.codes, phone: c.phone, email: c.email,
      nos: new Set(own.filter((i) => i.no.length >= 5).map((i) => normalizeTR(i.no))), rows: [], existing: c,
    }
  })
  const certain = new Map<string, string>()
  for (const g of groups) {
    const hits = existing.filter((e) => e.keys.includes(g.keys[0]) && compatible(e, g))
    if (hits.length === 1) certain.set(g.id, hits[0].id)
  }
  const label = (p: Party) => ({
    name: p.name,
    code: p.codes.join(', '),
    detail: p.existing
      ? `Kayıtlı müşteri: ${describeSum(data.invoices.filter((i) => i.customerId === p.id && openAmount(i) > 0).map((i) => ({ amount: openAmount(i), currency: i.currency })))}`
      : `Bu listede: ${describeSum(p.rows.map((r) => ({ amount: r.remaining!, currency: r.currency })))}`,
  })
  const questions: MergeQuestion[] = []
  const ask = (a: Party, b: Party) => {
    const reason = suspicion(a, b)
    if (reason) questions.push({ id: `${a.id}~${b.id}`, a: label(a), b: label(b), reason })
  }
  const fresh = groups.filter((g) => !certain.has(g.id))
  fresh.forEach((g, i) => {
    for (const e of existing) ask(g, e)
    for (const h of fresh.slice(i + 1)) ask(g, h)
  })
  return { groups, existing, certain, questions }
}

class Sets {
  private parent = new Map<string, string>()
  find(x: string): string {
    const p = this.parent.get(x)
    if (p === undefined || p === x) return x
    const root = this.find(p)
    this.parent.set(x, root)
    return root
  }
  join(a: string, b: string) {
    this.parent.set(this.find(a), this.find(b))
  }
}

function connect(m: Matching, answers: Record<string, Answer>): Sets {
  const sets = new Sets()
  for (const [g, c] of m.certain) sets.join(g, c)
  for (const q of m.questions) if (answers[q.id] === 'ayni') sets.join(...(q.id.split('~') as [string, string]))
  return sets
}

/** A=B ve B=C denip A≠C denmişse o soruları döner */
export function conflicts(m: Matching, answers: Record<string, Answer>): string[] {
  const sets = connect(m, answers)
  return m.questions.filter((q) => {
    const [a, b] = q.id.split('~')
    return answers[q.id] === 'farkli' && sets.find(a) === sets.find(b)
  }).map((q) => q.id)
}

export interface ApplyReport {
  created: number
  unchanged: number
  /** Kalanı değişen faturalar */
  changed: number
  /** Listede 0 kalanla gelen ya da böylece kapanan faturalar */
  closed: number
  newCustomers: number
  /** Listede olmayan, "ödendi mi?" diye sorulacak faturalar */
  missing: string[]
  /** Dosyada görülen ama satırı okunamadığı için güncellenmeyen faturalar */
  untouched: string[]
  notes: string[]
}

export interface ApplyInput {
  rows: ImportRow[]
  /** acceptedRows çıktısı */
  accepted: ImportRow[]
  answers: Record<string, Answer>
  fileName: string
  now: Date
  newId?: () => string
}

/** Kalan tutarı listedekine eşitler. Azaldıysa ödeme yazılır; arttıysa önce tahmini ödemeler geri alınır. */
export function setRemaining(inv: PilotInvoice, target: number, date: string, newId: () => string): PilotInvoice {
  const open = openAmount(inv)
  if (target < open) return { ...inv, payments: [...inv.payments, { id: newId(), date, amount: round2(open - target) }] }
  let extra = round2(target - open)
  const payments = [...inv.payments]
  while (extra > 0 && payments.length) {
    const last = payments.pop()!
    if (last.amount > extra) payments.push({ ...last, amount: round2(last.amount - extra) })
    extra = round2(Math.max(0, extra - last.amount))
  }
  return { ...inv, payments, amount: round2(inv.amount + extra) }
}

/** Listeyi uygular ve yeni veriyi döner; verilen veri değişmez */
export function applyList(data: PilotData, input: ApplyInput): { data: PilotData; report: ApplyReport } {
  const newId = input.newId ?? makeId
  const day = toISODate(input.now)
  const m = matchCustomers(data, input.accepted)
  const sets = connect(m, input.answers)
  const report: ApplyReport = { created: 0, unchanged: 0, changed: 0, closed: 0, newCustomers: 0, missing: [], untouched: [], notes: [] }

  // ---- müşteriler
  const customers = new Map<string, PilotCustomer>()
  const idOf = new Map<string, string>() // grup ya da eski müşteri id → kalan müşteri id
  const rootTo = new Map<string, string>()
  for (const e of m.existing) {
    const root = sets.find(e.id)
    const into = rootTo.get(root)
    if (!into) {
      rootTo.set(root, e.id)
      customers.set(e.id, { ...e.existing! })
      idOf.set(e.id, e.id)
    } else {
      // Kullanıcı iki kayıtlı müşterinin aynı olduğunu söyledi: notlar ve sözler korunarak birleşir
      const keep = customers.get(into)!
      const old = e.existing!
      customers.set(into, {
        ...keep, aliases: union(keep.aliases, old.aliases), codes: union(keep.codes, old.codes),
        phone: keep.phone || old.phone, email: keep.email || old.email, notes: [...keep.notes, ...old.notes],
      })
      idOf.set(e.id, into)
      report.notes.push(`"${old.name}" kaydı "${keep.name}" ile birleştirildi.`)
    }
  }
  for (const g of m.groups) {
    const root = sets.find(g.id)
    let id = rootTo.get(root)
    if (!id) {
      id = newId()
      rootTo.set(root, id)
      customers.set(id, { id, name: g.name, aliases: [], codes: [], phone: '', email: '', notes: [] })
      report.newCustomers++
    }
    const c = customers.get(id)!
    if (c.phone && g.phone && phoneKey(c.phone) !== phoneKey(g.phone)) report.notes.push(`${c.name}: listede farklı bir telefon var (${g.phone}); kayıtlı olan korundu.`)
    if (c.email && g.email && c.email.toLowerCase() !== g.email.toLowerCase()) report.notes.push(`${c.name}: listede farklı bir e-posta var (${g.email}); kayıtlı olan korundu.`)
    customers.set(id, { ...c, aliases: union(c.aliases, g.keys), codes: union(c.codes, g.codes), phone: c.phone || g.phone, email: c.email || g.email })
    idOf.set(g.id, id)
  }
  const move = <T extends { customerId: string }>(list: T[]) => list.map((x) => (idOf.get(x.customerId) ?? x.customerId) === x.customerId ? x : { ...x, customerId: idOf.get(x.customerId)! })

  // ---- faturalar
  const invoices = new Map<string, PilotInvoice>(move(data.invoices).map((i) => [i.id, i]))
  const wasOpen = [...invoices.values()].filter((i) => openAmount(i) > 0).map((i) => i.id)
  const seen = new Set<string>()
  const aliasToId = new Map<string, string[]>()
  for (const c of customers.values()) for (const a of c.aliases) aliasToId.set(a, [...(aliasToId.get(a) ?? []), c.id])

  const update = (inv: PilotInvoice, row: ImportRow) => {
    seen.add(inv.id)
    const before = openAmount(inv)
    const next = { ...setRemaining(inv, row.remaining!, day, newId), dueDate: row.dueDate, issueDate: row.issueDate || inv.issueDate, no: inv.no || row.no, missingSince: undefined }
    invoices.set(inv.id, next)
    if (row.remaining === 0) report.closed += before > 0 ? 1 : 0
    else if (Math.abs(before - row.remaining!) < 0.005) report.unchanged++
    else report.changed++
  }

  const byCustomer = new Map<string, ImportRow[]>()
  for (const g of m.groups) byCustomer.set(idOf.get(g.id)!, [...(byCustomer.get(idOf.get(g.id)!) ?? []), ...g.rows])
  // Kalanı 0 gelen satır yalnız kayıtlı faturayı kapatır, yeni kayıt açmaz
  for (const r of input.rows) {
    if (r.kind !== 'kapali') continue
    const ids = aliasToId.get(nameKey(r.name))
    if (ids?.length === 1) byCustomer.set(ids[0], [...(byCustomer.get(ids[0]) ?? []), r])
  }

  for (const [customerId, rows] of byCustomer) {
    let left = rows
    const pool = () => [...invoices.values()].filter((i) => i.customerId === customerId && !seen.has(i.id))
      .sort((a, b) => Number(openAmount(b) > 0) - Number(openAmount(a) > 0))
    const no = (x: { no: string }) => normalizeTR(x.no)
    const pass = (test: (i: PilotInvoice, r: ImportRow) => boolean, unique = false) => {
      left = left.filter((r) => {
        const hits = pool().filter((i) => i.currency === r.currency && test(i, r))
        if (!hits.length || (unique && (hits.length > 1 || left.filter((x) => x.currency === r.currency && test(hits[0], x)).length > 1))) return true
        update(hits[0], r)
        return false
      })
    }
    // 1: aynı numara, vade ve kalan · 2: aynı numara ve vade · 3: aynı numara, vadesi değişmiş
    pass((i, r) => !!r.no && no(i) === no(r) && i.dueDate === r.dueDate && openAmount(i) === r.remaining)
    pass((i, r) => !!r.no && no(i) === no(r) && i.dueDate === r.dueDate)
    pass((i, r) => !!r.no && no(i) === no(r), true)
    // Numara yoksa: aynı vade ve tutar; sonra aynı vadede tek aday kalmışsa kısmi ödeme sayılır
    pass((i, r) => (!r.no || !i.no) && i.dueDate === r.dueDate && openAmount(i) === r.remaining)
    pass((i, r) => (!r.no || !i.no) && i.dueDate === r.dueDate && i.amount === r.remaining)
    pass((i, r) => (!r.no || !i.no) && i.dueDate === r.dueDate && openAmount(i) > r.remaining!, true)
    for (const r of left) {
      if (r.kind === 'kapali') continue
      const id = newId()
      invoices.set(id, { id, no: r.no, customerId, issueDate: r.issueDate, dueDate: r.dueDate, amount: r.remaining!, currency: r.currency, description: '', payments: [] })
      seen.add(id)
      report.created++
    }
  }

  // ---- listede artık olmayanlar: silinmez, sorulur
  const badNos = new Set(input.rows.filter((r) => r.kind === 'hatali' && r.no).map((r) => normalizeTR(r.no)))
  for (const id of wasOpen) {
    if (seen.has(id)) continue
    const inv = invoices.get(id)!
    if (inv.no && badNos.has(normalizeTR(inv.no))) report.untouched.push(id)
    else {
      report.missing.push(id)
      invoices.set(id, { ...inv, missingSince: inv.missingSince ?? day })
    }
  }

  return {
    data: {
      ...data,
      pending: data.pending && { ...data.pending, customerId: idOf.get(data.pending.customerId) ?? data.pending.customerId },
      customers: [...customers.values()],
      invoices: [...invoices.values()],
      promises: move(data.promises),
      disputes: move(data.disputes),
      messages: move(data.messages),
      uploads: [...data.uploads, { id: newId(), at: localStamp(input.now), fileName: input.fileName, invoiceCount: input.accepted.length }],
    },
    report,
  }
}

/** "Ödendi mi?" cevabı: evet → kalan kadar ödeme yazılır; hayır → fatura açık kalır */
export function answerMissing(data: PilotData, ids: string[], paid: boolean, now: Date, newId = makeId): PilotData {
  const set = new Set(ids)
  return {
    ...data,
    invoices: data.invoices.map((i) => !set.has(i.id) ? i : { ...(paid ? setRemaining(i, 0, toISODate(now), newId) : i), missingSince: undefined }),
  }
}

/** Ekrandaki açık toplam, para birimine göre ayrı */
export function openTotals(invoices: PilotInvoice[]): Partial<Record<Currency, number>> {
  const out: Partial<Record<Currency, number>> = {}
  for (const i of invoices) if (openAmount(i) > 0) out[i.currency] = round2((out[i.currency] ?? 0) + openAmount(i))
  return out
}

const union = (a: string[], b: string[]) => [...new Set([...a, ...b])]
