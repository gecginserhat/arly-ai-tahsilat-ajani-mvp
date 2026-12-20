/**
 * Örnek veri üreticisi.
 * Sabit bir tohumla (seed) çalışır: her sıfırlamada aynı tablo çıkar, tarihler ise "bugün"e göre kayar.
 * Bütün firmalar, kişiler, mesajlar ve banka hareketleri hayalidir.
 */
import type {
  AuditEntry,
  BankTransaction,
  CallLog,
  Channel,
  Cheque,
  Customer,
  Dispute,
  Draft,
  DunningFlow,
  ForecastSnapshot,
  InboundReply,
  Invoice,
  ISODate,
  Message,
  MessageTemplate,
  PaymentMethod,
  PaymentPromise,
  Segment,
  Settings,
  Task,
  TeamMember,
} from '../types'
import { addDays, addMonths, diffDays, endOfMonth, startOfMonth } from '../engine/dates'
import { openAmount, round2 } from '../engine/invoices'
import { collectionsBetween } from '../engine/metrics'
import { classifyReply } from '../engine/replyParser'
import { paymentScore, scoreInputFor } from '../engine/scoring'
import { DEFAULT_TEMPLATES, generateMessage } from '../engine/templates'
import { DEFAULT_FLOWS, draftHold, draftReason, flowFor, nextDunningStep, relativeToDue } from '../engine/dunning'
import { CUSTOMER_SEEDS, SECTOR_PRODUCTS, TEAM, type Profile } from './customers'
import { demoToday } from '../lib/demoClock'

export interface DemoData {
  version: number
  seedDate: ISODate
  team: TeamMember[]
  customers: Customer[]
  invoices: Invoice[]
  cheques: Cheque[]
  promises: PaymentPromise[]
  disputes: Dispute[]
  bankTransactions: BankTransaction[]
  messages: Message[]
  drafts: Draft[]
  replies: InboundReply[]
  tasks: Task[]
  callLogs: CallLog[]
  audit: AuditEntry[]
  flows: DunningFlow[]
  templates: MessageTemplate[]
  settings: Settings
  forecastHistory: ForecastSnapshot[]
}

export const DATA_VERSION = 9

export const DEFAULT_SETTINGS: Settings = {
  sendWindowStart: '09:00',
  sendWindowEnd: '18:00',
  weekdaysOnly: true,
  maxMessagesPerWeek: 2,
  minHoursBetween: 48,
  aiEnabled: false,
  apiKey: '',
  aiModel: 'claude-opus-5-5',
  currentUserId: 'u1',
  senderSignature: 'Deneme Ambalaj Tahsilat Ekibi',
}

// ---------------------------------------------------------------- rastgelelik (tekrarlanabilir)

function mulberry32(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const pad = (n: number, w = 2) => String(n).padStart(w, '0')
const at = (date: ISODate, h: number, m: number) => `${date}T${pad(h)}:${pad(m)}:00`

const BANKS = ['Halkbank', 'Ziraat Bankası', 'VakıfBank', 'İş Bankası', 'Garanti BBVA', 'Akbank', 'Yapı Kredi']
const upperFirst = (s: string) => s.charAt(0).toLocaleUpperCase('tr-TR') + s.slice(1)

const THIRD_PARTY_DRAWERS = ['Yamanlar Yapı Malz. Ltd. Şti.', 'Kuzey Ege Nakliyat A.Ş.', 'Sarnıç Hırdavat Ltd. Şti.', 'Doğanbey Tarım Koop. (örnek)']

export function generateDemoData(today: ISODate = demoToday(), seed = 20261218): DemoData {
  const rnd = mulberry32(seed)
  const randInt = (min: number, max: number) => Math.floor(rnd() * (max - min + 1)) + min
  const pick = <T,>(arr: T[]): T => arr[Math.floor(rnd() * arr.length)]
  let idCounter = 0
  const uid = (prefix: string) => `${prefix}-${(++idCounter).toString(36)}`

  // ------------------------------------------------------------ müşteriler
  const keyAccounts = new Set([0, 7, 14, 16])
  const customers: Customer[] = CUSTOMER_SEEDS.map((s, i) => {
    const mobile = `05${randInt(30, 59)} 000 ${pad(randInt(10, 99))} ${pad(randInt(10, 99))}`
    return {
      id: `c${pad(i + 1)}`,
      code: `120.01.${pad(i + 1, 3)}`,
      name: s.name,
      shortName: s.shortName,
      sector: s.sector,
      city: s.city,
      taxNo: String(randInt(1000000000, 9999999999)),
      contactName: s.contactName,
      contactTitle: s.contactTitle,
      phone: mobile,
      email: `muhasebe@${s.domain}.example`,
      preferredChannel: s.preferredChannel,
      creditLimit: s.creditLimit,
      paymentTermDays: s.paymentTermDays,
      assignedTo: keyAccounts.has(i) ? 'u1' : i % 2 === 0 ? 'u2' : 'u3',
      customerSince: s.sinceYear === 2026 ? '2026-05-04' : `${s.sinceYear}-${pad(randInt(1, 9))}-${pad(randInt(1, 28))}`,
      notes: s.notes,
    }
  })
  const profileOf = new Map(customers.map((c, i) => [c.id, CUSTOMER_SEEDS[i].profile]))
  const seedOf = new Map(customers.map((c, i) => [c.id, CUSTOMER_SEEDS[i]]))
  const byShort = (short: string) => customers.find((c) => c.shortName === short)!

  // ------------------------------------------------------------ faturalar
  type Draftish = Omit<Invoice, 'no'>
  const raw: Draftish[] = []
  for (const c of customers) {
    const s = seedOf.get(c.id)!
    const n = s.creditLimit >= 900_000 ? 8 : s.creditLimit >= 400_000 ? 6 : 5
    const firstDay = s.sinceYear === 2026 ? -150 : -178
    for (let k = 0; k < n; k++) {
      const offset = Math.min(-2, firstDay + Math.floor((k + rnd() * 0.8) * (-firstDay - 2) / n))
      const issueDate = addDays(today, offset)
      const net = Math.round((s.creditLimit * (0.06 + rnd() * 0.14)) / 10) * 10
      const products = SECTOR_PRODUCTS[s.sector] ?? SECTOR_PRODUCTS.default
      raw.push({
        id: '',
        customerId: c.id,
        issueDate,
        dueDate: addDays(issueDate, s.paymentTermDays),
        amount: round2(net * 1.2),
        description: `${pick(products)} — ${(randInt(4, 60) * 500).toLocaleString('tr-TR')} adet`,
        payments: [],
      })
    }
  }
  raw.sort((a, b) => (a.issueDate < b.issueDate ? -1 : 1))
  let seq = 4120
  const invoices: Invoice[] = raw.map((r) => {
    seq += randInt(3, 9)
    const no = `DNM${r.issueDate.slice(0, 4)}${pad(seq, 6)}`
    return { ...r, id: `inv-${no.slice(-6)}`, no }
  })
  const invoicesOf = (cid: string) => invoices.filter((i) => i.customerId === cid)

  // ------------------------------------------------------------ tahsilatlar ve çek/senetler
  const cheques: Cheque[] = []
  const sampleDelay = (p: Profile) =>
    ({ dakik: randInt(-3, 3), hafif_gec: randInt(3, 16), gec: randInt(12, 40), kronik: randInt(30, 90), itirazci: randInt(6, 26), yeni: randInt(0, 22) })[p]

  for (const inv of invoices) {
    const profile = profileOf.get(inv.customerId)!
    const s = seedOf.get(inv.customerId)!
    const payDate = addDays(inv.dueDate, sampleDelay(profile))
    if (payDate >= today) continue
    if (profile === 'kronik' && rnd() < 0.45) continue
    if (profile === 'gec' && rnd() < 0.2) continue
    if (profile === 'hafif_gec' && inv.dueDate > addDays(today, -45) && rnd() < 0.25) continue
    const method: PaymentMethod = s.paysBy ?? (rnd() < 0.08 ? 'kredi_karti' : 'havale')
    const pay = (date: ISODate, amount: number) => inv.payments.push({ id: uid('pay'), date, amount: round2(amount), method })
    if (['gec', 'kronik', 'itirazci', 'yeni'].includes(profile) && rnd() < 0.25) {
      const first = round2(inv.amount * (0.4 + rnd() * 0.2))
      pay(payDate, first)
      const second = addDays(payDate, randInt(10, 40))
      if (second < today && rnd() < 0.55) pay(second, inv.amount - first)
    } else {
      pay(payDate, inv.amount)
    }
    if (s.paysBy) {
      for (const p of inv.payments) {
        const due = addDays(p.date, randInt(30, 60))
        const thirdParty = s.paysBy === 'cek' && rnd() < 0.3
        cheques.push({
          id: uid('cek'),
          kind: s.paysBy,
          no: s.paysBy === 'cek' ? String(randInt(1000000, 9999999)) : `S-${randInt(100, 999)}`,
          customerId: inv.customerId,
          bank: s.paysBy === 'cek' ? pick(BANKS) : undefined,
          drawer: thirdParty ? pick(THIRD_PARTY_DRAWERS) : customers.find((c) => c.id === inv.customerId)!.name,
          amount: p.amount,
          issueDate: p.date,
          dueDate: due,
          status: due < today ? (rnd() < 0.2 ? 'ciro_edildi' : 'tahsil_edildi') : diffDays(today, due) <= 3 ? 'tahsilde' : 'portfoyde',
          invoiceIds: [inv.id],
          note: thirdParty ? 'Müşteri cirolu çek' : undefined,
        })
      }
    }
  }

  // Birkaç müşteride vadesi bugün / yakın günlerde dolan fatura olsun (vade öncesi hatırlatma örnekleri)
  const shiftDue = (short: string, k: number) => {
    const c = byShort(short)
    const inv = invoicesOf(c.id)
      .filter((i) => !i.payments.length && i.dueDate > addDays(today, k))
      .sort((a, b) => (a.dueDate < b.dueDate ? -1 : 1))[0]
    if (inv) inv.dueDate = addDays(today, k)
  }
  shiftDue('Başkent Medikal', 2)
  shiftDue('Menemen Toprak Seramik', 0)
  shiftDue('Konak Dijital', 3)
  shiftDue('Marmarin Kimya', 1)

  const oldestOpen = (cid: string, overdueOnly = true) =>
    invoicesOf(cid)
      .filter((i) => openAmount(i) > 0 && (!overdueOnly || i.dueDate < today))
      .sort((a, b) => (a.dueDate < b.dueDate ? -1 : 1))
  const clearPayments = (inv: Invoice) => {
    inv.payments = []
    for (let i = cheques.length - 1; i >= 0; i--) if (cheques[i].invoiceIds.includes(inv.id)) cheques.splice(i, 1)
  }

  // Karşılıksız çek ve protestolu senet
  const bounce = (short: string, kind: 'cek' | 'senet', daysAgo: number) => {
    const c = byShort(short)
    const target = invoicesOf(c.id).filter((i) => i.dueDate < addDays(today, -daysAgo)).pop()
    if (!target) return
    clearPayments(target)
    cheques.push({
      id: uid('cek'),
      kind,
      no: kind === 'cek' ? String(randInt(1000000, 9999999)) : `S-${randInt(100, 999)}`,
      customerId: c.id,
      bank: kind === 'cek' ? 'Ziraat Bankası' : undefined,
      drawer: c.name,
      amount: target.amount,
      issueDate: target.dueDate,
      dueDate: addDays(today, -daysAgo),
      status: kind === 'cek' ? 'karsiliksiz' : 'protestolu',
      invoiceIds: [target.id],
      note: kind === 'cek' ? 'Karşılıksız — banka kaşeli' : 'Protesto edildi',
    })
  }
  bounce('Torbalı Ahşap', 'cek', 24)
  bounce('Gaziemir Yedek Parça', 'senet', 38)

  // Vadesi henüz gelmemiş faturalar için alınmış ileri tarihli çek/senetler (portföy ve vade takvimi için).
  // Diğer örnek verileri kaydırmamak için ayrı bir rastgele sayı üreteci kullanılır.
  {
    const r2 = mulberry32(seed + 101)
    const offsets = [-2, 2, 1, 6, 9, 13, 17, 24, 31, 38, 47, 54]
    let k = 0
    for (const cs of CUSTOMER_SEEDS.filter((x) => x.paysBy)) {
      const c = byShort(cs.shortName)
      const upcoming = invoicesOf(c.id).filter((i) => !i.payments.length && i.dueDate >= today).slice(0, 3)
      for (const inv of upcoming) {
        const off = offsets[k++ % offsets.length]
        const issue = addDays(today, -Math.floor(r2() * 15) - 3)
        const kind = cs.paysBy!
        inv.payments.push({ id: uid('pay'), date: issue, amount: inv.amount, method: kind })
        const thirdParty = kind === 'cek' && r2() < 0.35
        cheques.push({
          id: uid('cek'),
          kind,
          no: kind === 'cek' ? String(1000000 + Math.floor(r2() * 8999999)) : `S-${100 + Math.floor(r2() * 899)}`,
          customerId: c.id,
          bank: kind === 'cek' ? BANKS[Math.floor(r2() * BANKS.length)] : undefined,
          drawer: thirdParty ? THIRD_PARTY_DRAWERS[Math.floor(r2() * THIRD_PARTY_DRAWERS.length)] : c.name,
          amount: inv.amount,
          issueDate: issue,
          dueDate: addDays(today, off),
          status: off >= 0 && off <= 1 ? 'tahsilde' : 'portfoyde',
          invoiceIds: [inv.id],
          note: thirdParty ? 'Müşteri cirolu çek' : off < 0 ? 'Vadesi geçti, bankaya verilmesi unutulmuş' : undefined,
        })
      }
    }
  }

  // ------------------------------------------------------------ itirazlar
  const disputes: Dispute[] = []
  const openDispute = (short: string, reason: Dispute['reason'], ownerId: string, status: Dispute['status'], description: string, share: number, pickIndex = 0) => {
    const c = byShort(short)
    const candidates = invoicesOf(c.id).filter((i) => i.dueDate < addDays(today, -5) && i.dueDate > addDays(today, -80))
    const inv = candidates[candidates.length - 1 - pickIndex] ?? candidates[0]
    if (!inv) return
    if (status !== 'cozuldu') clearPayments(inv)
    disputes.push({
      id: uid('itr'),
      customerId: c.id,
      invoiceId: inv.id,
      reason,
      amount: round2(inv.amount * share),
      description,
      ownerId,
      status,
      openedAt: addDays(inv.dueDate, randInt(-6, 4)),
      resolvedAt: status === 'cozuldu' ? addDays(inv.dueDate, 12) : undefined,
      resolution: status === 'cozuldu' ? 'Düzeltme faturası kesildi, fark cari hesaba yansıtıldı.' : undefined,
    })
  }
  openDispute('Uludağ Örme', 'fiyat', 'u4', 'inceleniyor', 'Sipariş teyidindeki birim fiyat yerine eski liste fiyatı uygulanmış; yaklaşık %6 fark.', 0.06)
  openDispute('Menemen Toprak Seramik', 'eksik_teslimat', 'u2', 'acik', '1.200 adet ağır yük kolisi eksik teslim edildi; irsaliye ile sayım tutanağı arasında fark var.', 0.18)
  openDispute('Menemen Toprak Seramik', 'fatura_hatasi', 'u4', 'cozuldu', 'Faturada KDV oranı hatalı uygulanmıştı.', 0.1, 2)
  openDispute('Pamukkale Zeytinyağı', 'kalite', 'u3', 'acik', 'Şişe ayırıcılı kolilerin bir kısmı nem nedeniyle deforme olmuş; müşteri fotoğraf gönderdi.', 0.25)
  openDispute('Konak Dijital', 'fatura_hatasi', 'u4', 'inceleniyor', 'Fatura unvanı hatalı düzenlenmiş; e-fatura müşteri tarafından reddedildi.', 1)
  openDispute('Bornova Sütçüleri', 'fiyat', 'u2', 'cozuldu', 'Dönem iskontosu uygulanmamıştı.', 0.04, 3)
  const disputedInvoiceIds = new Set(disputes.filter((d) => d.status !== 'cozuldu').map((d) => d.invoiceId))

  // ------------------------------------------------------------ ödeme sözleri
  const promises: PaymentPromise[] = []
  const tasks: Task[] = []
  const assignee = (cid: string) => customers.find((c) => c.id === cid)!.assignedTo

  // Tutulmuş sözler (geçmiş)
  for (const short of ['Bornova Sütçüleri', 'Kemalpaşa Bahçe', 'Gediz Ovası Tarım', 'Çamlık Havlu', 'Mersinli Narenciye', 'Efes Kuruyemiş', 'Urla Bağevi']) {
    const c = byShort(short)
    const paid = invoicesOf(c.id).filter((i) => i.payments.length && i.payments[0].date < addDays(today, -10)).pop()
    if (!paid) continue
    const p0 = paid.payments[0]
    promises.push({
      id: uid('soz'), customerId: c.id, invoiceIds: [paid.id], promisedDate: p0.date, amount: p0.amount,
      createdAt: at(addDays(p0.date, -randInt(3, 9)), randInt(9, 16), randInt(0, 59)), source: pick(['whatsapp', 'phone', 'email'] as const),
      status: 'tutuldu', createdBy: assignee(c.id),
    })
  }

  // Bozulmuş sözler (takip görevi açılmış)
  for (const [short, daysAgo] of [['Torbalı Ahşap', 9], ['Ödemiş Yayla', 15], ['Efes Kuruyemiş', 6], ['Karşıyaka Fırıncılık', 21]] as const) {
    const c = byShort(short)
    const inv = oldestOpen(c.id).filter((i) => !disputedInvoiceIds.has(i.id))[0]
    if (!inv) continue
    const promisedDate = addDays(today, -daysAgo)
    const taskId = uid('gorev')
    promises.push({
      id: uid('soz'), customerId: c.id, invoiceIds: [inv.id], promisedDate, amount: openAmount(inv),
      createdAt: at(addDays(promisedDate, -7), 11, 20), source: 'phone', status: 'bozuldu', createdBy: assignee(c.id),
      note: 'Telefonda verilen söz', followUpTaskId: taskId,
    })
    tasks.push({
      id: taskId, type: 'takip', customerId: c.id, title: `Bozulan söz: ${c.shortName} — yeniden ara, yeni tarih al`,
      dueDate: addDays(promisedDate, 2), assigneeId: assignee(c.id), status: daysAgo > 14 ? 'tamamlandi' : 'acik',
      createdAt: at(addDays(promisedDate, 2), 8, 0), source: 'Bozulan ödeme sözü (otomatik)',
    })
  }

  // Bekleyen sözler: biri bugün, biri ileride, biri 3 gün önce geçmiş (açılışta otomatik bozulacak)
  const pendingDefs: [string, number, ISODate | null][] = [
    ['Kemalpaşa Bahçe', 4, null],
    ['Çamlık Havlu', 0, null],
    ['Gediz Ovası Tarım', -3, null],
    ['Spil Komponent', 9, null],
  ]
  for (const [short, offset] of pendingDefs) {
    const c = byShort(short)
    const inv = oldestOpen(c.id).filter((i) => !disputedInvoiceIds.has(i.id))[0]
    if (!inv) continue
    promises.push({
      id: uid('soz'), customerId: c.id, invoiceIds: [inv.id], promisedDate: addDays(today, offset),
      amount: openAmount(inv), createdAt: at(addDays(today, Math.min(-2, offset - 6)), 10, 5),
      source: c.preferredChannel === 'email' ? 'email' : 'whatsapp', status: 'bekliyor', createdBy: assignee(c.id),
    })
  }
  const promisedInvoiceIds = new Set(promises.filter((p) => p.status === 'bekliyor').flatMap((p) => p.invoiceIds))

  // ------------------------------------------------------------ banka hareketleri
  const bankTransactions: BankTransaction[] = []
  const custOf = (inv: Invoice) => customers.find((c) => c.id === inv.customerId)!
  const upperTR = (s: string) => s.toLocaleUpperCase('tr-TR')
  // Geçmişte eşleştirilmiş havaleler
  for (const inv of invoices) {
    for (const p of inv.payments) {
      if (p.method !== 'havale' || p.date < addDays(today, -30)) continue
      const c = custOf(inv)
      const tx: BankTransaction = {
        id: uid('bnk'), date: p.date, amount: p.amount, senderName: upperTR(c.name),
        description: rnd() < 0.6 ? `EFT ${upperTR(c.shortName)} FT ${inv.no}` : `${upperTR(c.shortName)} CARİ ÖDEME`,
        bank: 'Halkbank', matchedInvoiceIds: [inv.id], status: 'eslesti',
      }
      p.bankTxId = tx.id
      bankTransactions.push(tx)
    }
  }
  // Henüz eşleştirilmemiş hareketler (mutabakat ekranında iş çıkarır)
  const usedForBank = new Set<string>()
  const openFor = (short: string, overdue = true) => {
    const c = byShort(short)
    return (overdue ? oldestOpen(c.id) : oldestOpen(c.id, false)).filter(
      (i) => !disputedInvoiceIds.has(i.id) && !promisedInvoiceIds.has(i.id) && !usedForBank.has(i.id),
    )
  }
  const addTx = (date: ISODate, amount: number, senderName: string, description: string) =>
    bankTransactions.push({ id: uid('bnk'), date, amount: round2(amount), senderName, description, bank: 'Halkbank', matchedInvoiceIds: [], status: 'eslesmedi' })

  const k1 = openFor('Kordonboyu Gıda', false)[0]
  if (k1) { usedForBank.add(k1.id); addTx(addDays(today, -1), openAmount(k1), 'KORDONBOYU GIDA SAN.VE TIC.A.S.', `FT NO ${k1.no} ODEMESI`) }
  const l1 = openFor('Lavinya Kozmetik', false)[0]
  if (l1) { usedForBank.add(l1.id); addTx(addDays(today, -2), openAmount(l1), 'LAVINYA KOZMETIK URUNLERI AS', 'CARI HESAP ODEMESI') }
  const spil = openFor('Spil Komponent', false).slice(0, 2)
  if (spil.length === 2) { spil.forEach((i) => usedForBank.add(i.id)); addTx(addDays(today, -1), openAmount(spil[0]) + openAmount(spil[1]), 'SPIL BEYAZ ESYA KOMPONENT A.S.', 'FATURA ODEMELERI ARALIK') }
  const b1 = openFor('Bornova Sütçüleri')[0]
  if (b1) { usedForBank.add(b1.id); addTx(addDays(today, -3), Math.round(openAmount(b1) * 0.5), 'BORNOVA SUTCULERI LTD STI', `KISMI ODEME ${b1.no.slice(-5)}`) }
  const t1 = openFor('Trakya Parlak', false)[0]
  if (t1) { usedForBank.add(t1.id); addTx(addDays(today, -2), openAmount(t1), 'TRAKYA PARLAK DETERJAN', `TRAKYA PARLAK DETERJ FT${t1.no.slice(-6)}`) }
  const cd = openFor('Çiğli Devre', false)[0]
  if (cd) { usedForBank.add(cd.id); addTx(addDays(today, -4), cd.amount, 'CIGLI DEVRE ELK.MONTAJ', 'SIPARIS ODEMESI') }
  const al = openFor('Aliağa Liman Kimya', false)[0]
  if (al) { usedForBank.add(al.id); addTx(addDays(today, -1), openAmount(al), 'ALIAGA LIMAN KIMYA DEP.A.S.', 'ODEME') }
  addTx(addDays(today, -2), 18_500, 'Z. ÖZTÜRK', 'HAVALE')
  addTx(addDays(today, -3), 250, 'HALKBANK', 'HESAP İŞLETİM ÜCRETİ İADESİ')

  // ------------------------------------------------------------ mesaj geçmişi
  const messages: Message[] = []
  const channelFor = (c: Customer): Channel => (c.preferredChannel === 'phone' ? 'whatsapp' : c.preferredChannel)
  const senderName = (uidStr: string) => TEAM.find((t) => t.id === uidStr)!.name
  for (const c of customers) {
    const overdue = oldestOpen(c.id).filter((i) => !disputedInvoiceIds.has(i.id))
    for (const inv of overdue.slice(0, 2)) {
      for (const off of [0, 7]) {
        const date = addDays(inv.dueDate, off)
        if (date >= today || date < addDays(today, -40)) continue
        const tone = off === 0 ? 'nazik' : 'net'
        const ch = channelFor(c)
        const gen = generateMessage({ customer: c, invoices: [inv], today: date, sender: senderName(c.assignedTo) }, tone, ch)
        messages.push({
          id: uid('msj'), customerId: c.id, invoiceIds: [inv.id], direction: 'giden', channel: ch,
          at: at(date, randInt(9, 11), randInt(0, 59)), body: gen.body, subject: gen.subject, authorId: c.assignedTo,
        })
      }
    }
  }
  // Sıklık sınırı örneği: Ödemiş Yayla'ya son 7 günde 2 mesaj
  {
    const c = byShort('Ödemiş Yayla')
    const inv = oldestOpen(c.id)[0]
    if (inv) {
      for (const d of [5, 2]) {
        const date = addDays(today, -d)
        const gen = generateMessage({ customer: c, invoices: [inv], today: date, sender: senderName(c.assignedTo) }, 'net', 'whatsapp')
        messages.push({ id: uid('msj'), customerId: c.id, invoiceIds: [inv.id], direction: 'giden', channel: 'whatsapp', at: at(date, 10, 15), body: gen.body, authorId: c.assignedTo })
      }
    }
  }

  // ------------------------------------------------------------ gelen cevaplar
  const replies: InboundReply[] = []
  const customerOpen = (cid: string) => round2(invoicesOf(cid).reduce((s, i) => s + openAmount(i), 0))
  const addReply = (short: string, daysAgo: number, h: number, m: number, channel: Channel, body: (inv?: Invoice) => string, handled?: { label?: InboundReply['userLabel']; action: string }) => {
    const c = byShort(short)
    const inv = oldestOpen(c.id)[0] ?? oldestOpen(c.id, false)[0]
    // cevaptan önce bir giden mesaj olsun
    const date = addDays(today, -daysAgo)
    const text = body(inv)
    const agent = classifyReply(text, { today: date, openAmount: customerOpen(c.id) })
    replies.push({
      id: uid('cvp'), customerId: c.id, channel, receivedAt: at(date, h, m), body: text, invoiceIds: inv ? [inv.id] : [],
      agent, userLabel: handled?.label, handled: !!handled, handledAction: handled?.action,
    })
    messages.push({ id: uid('msj'), customerId: c.id, invoiceIds: inv ? [inv.id] : [], direction: 'gelen', channel, at: at(date, h, m), body: text })
  }

  addReply('Gediz Ovası Tarım', 0, 8, 42, 'whatsapp', () => 'Merhaba, geciken faturanın ödemesini cuma günü yapacağız. Kolay gelsin.')
  addReply('Efes Kuruyemiş', 0, 8, 5, 'whatsapp', () => "Bu ay nakit sıkıntımız var. Yarısını ayın 26'sında gönderebiliriz, kalanını da ocak başında kapatırız.")
  addReply('Uludağ Örme', 1, 16, 20, 'email', () => 'Son sevkiyatta anlaştığımız fiyat uygulanmamış, faturada eski liste fiyatı var. Düzeltilmiş fatura gelmeden ödeme talimatı veremiyoruz.')
  addReply('Kemalpaşa Bahçe', 0, 9, 3, 'email', (inv) => `Merhaba, ${inv?.no ?? ''} numaralı faturanın kopyasını ve güncel cari hesap ekstresini gönderir misiniz? Sistemimizde göremiyoruz.`)
  addReply('Torbalı Ahşap', 1, 17, 48, 'whatsapp', () => 'Muhasebeye ilettim, dönüş yapacağız.')
  addReply('Pamukkale Zeytinyağı', 1, 11, 30, 'email', () => 'Teslim aldığımız şişe ayırıcılı kolilerin bir kısmı ezik ve kullanılamaz durumda, fotoğraflar ekte. Bu kısmı iade etmek istiyoruz.')
  addReply('Bornova Sütçüleri', 0, 7, 55, 'whatsapp', () => 'Ödeme talimatını verdik, yarın hesabınıza geçer.')
  addReply('Ödemiş Yayla', 0, 8, 30, 'whatsapp', () => 'Haftaya salı 40.000 TL gönderebiliriz, kalanı için de bir plan yapalım.')
  addReply('Karşıyaka Fırıncılık', 1, 19, 12, 'whatsapp', () => 'Tamam bakacağız.')
  addReply('Mersinli Narenciye', 1, 14, 40, 'whatsapp', () => "İhracat bedeli gelince ayın 28'inde tamamını kapatacağız.")
  addReply('Gaziemir Yedek Parça', 2, 15, 5, 'email', () => 'Hangi faturalar açık görünüyor? Bizde bakiye farklı, mutabakat yapalım. Ekstre gönderir misiniz?')
  addReply('Urla Bağevi', 0, 9, 20, 'whatsapp', () => "%50'sini bu hafta içinde gönderiyoruz, kalanı ay sonunda.")
  // Daha önce işlenmiş cevaplar
  addReply('Çamlık Havlu', 4, 10, 10, 'whatsapp', () => 'Merhaba, ödeme planımıza aldık, belirttiğiniz tarihte ödenecek.', { action: 'Ödeme sözü kaydedildi' })
  addReply('Spil Komponent', 6, 13, 25, 'email', () => 'Ödemeniz ayın sonundaki ödeme programımızda yer alıyor.', { action: 'Ödeme sözü kaydedildi' })
  addReply('Menemen Toprak Seramik', 8, 12, 0, 'whatsapp', () => 'Gelen kolilerde eksik var, sayım tutanağını gönderiyorum.', { label: 'itiraz', action: 'İtiraz kaydı açıldı' })

  // İtiraz kaydı, itirazı getiren müşteri mesajının günü açılmış olsun; mesaj da itiraz edilen faturaya bağlansın
  for (const r of replies) {
    if ((r.userLabel ?? r.agent.label) !== 'itiraz') continue
    const reason = r.agent.extracted.disputeReason
    const open = disputes.filter((d) => d.customerId === r.customerId && d.status !== 'cozuldu')
    const d = open.find((x) => x.reason === reason) ?? open[0]
    if (!d) continue
    d.openedAt = r.receivedAt.slice(0, 10)
    r.invoiceIds = [d.invoiceId]
    const msg = messages.find((m) => m.direction === 'gelen' && m.customerId === r.customerId && m.at === r.receivedAt)
    if (msg) msg.invoiceIds = [d.invoiceId]
  }

  // ------------------------------------------------------------ segmentler (taslaklar için)
  const segments = new Map<string, Segment>()
  for (const c of customers) segments.set(c.id, paymentScore(scoreInputFor(c, invoices, promises, cheques, today)).segment)

  // ------------------------------------------------------------ ajan taslakları (onay kuyruğu)
  const drafts: Draft[] = []
  // Aktif sözü, açık bilgi isteği ya da işlenmemiş cevabı olan müşteriye taslak üretilmez
  const held = (customerId: string) => !!draftHold(customerId, { promises, replies, today })
  const draftCandidates: { c: Customer; invs: Invoice[]; priority: number }[] = []
  for (const c of customers) {
    if (held(c.id)) continue
    const relevant = oldestOpen(c.id, false).filter(
      (i) => !disputedInvoiceIds.has(i.id) && !promisedInvoiceIds.has(i.id) && !usedForBank.has(i.id) && i.dueDate <= addDays(today, 7),
    )
    if (!relevant.length) continue
    const overdue = relevant.filter((i) => i.dueDate < today)
    draftCandidates.push({ c, invs: overdue.length ? overdue : [relevant[0]], priority: overdue.length ? diffDays(overdue[0].dueDate, today) : -1 })
  }
  const draftTime = (i: number) => at(today, 7, 10 + i * 4)

  draftCandidates
    .sort((a, b) => b.priority - a.priority)
    .forEach(({ c, invs }) => {
      if (drafts.length >= 9 || !invs.length) return
      const seg = segments.get(c.id) ?? 'B'
      const planned = nextDunningStep(flowFor(DEFAULT_FLOWS, seg), invs[0], today)
      if (!planned || planned.step.action === 'arama') return
      // Ajan, 3 gün içinde yapılacak adımların taslağını önceden hazırlar; onaylanınca o güne planlanır
      const ahead = diffDays(today, planned.date)
      if (planned.timing === 'yaklasan' && ahead > 3) return
      const channel = planned.step.channel ?? channelFor(c)
      // Metin gönderim gününe göre yazılır (ileri tarihli adımda "vadesi bugün" gibi ifadeler o güne göre)
      const sendDay = ahead > 0 ? planned.date : today
      const gen = generateMessage({ customer: c, invoices: invs, today: sendDay, sender: DEFAULT_SETTINGS.senderSignature }, planned.step.tone, channel)
      drafts.push({
        id: uid('tsl'), customerId: c.id, invoiceIds: invs.map((i) => i.id), channel, tone: planned.step.tone,
        subject: gen.subject, body: gen.body, createdAt: draftTime(drafts.length),
        reason: draftReason(seg, planned.step, invs[0].dueDate, sendDay), stepId: planned.step.id, status: 'bekliyor',
        scheduledFor: ahead > 0 ? at(planned.date, 9, 30) : undefined,
      })
    })
  // Bir uzmanın düzenlediği ve uyum kontrolüne takılan taslak (dil kontrolü örneği).
  // Kurala takılmayan, taslağı olmayan ve vadesi geçmiş faturası olan en riskli müşteri seçilir.
  {
    const rank = { D: 0, C: 1, B: 2, A: 3 } as const
    const overdueOf = (id: string) => oldestOpen(id).filter((i) => i.dueDate < today && !disputedInvoiceIds.has(i.id) && !promisedInvoiceIds.has(i.id))
    const multi = (x: Customer) => (overdueOf(x.id).length > 1 ? 1 : 0)
    const c = customers
      .filter((x) => !held(x.id) && !drafts.some((d) => d.customerId === x.id) && oldestOpen(x.id).some((i) => i.dueDate < today && !disputedInvoiceIds.has(i.id)))
      // Birden çok gecikmiş faturası olan önce gelir (fatura listesi demoda görünsün), sonra risk sırası
      .sort((a, b) => multi(b) - multi(a) || rank[segments.get(a.id) ?? 'B'] - rank[segments.get(b.id) ?? 'B'])[0]
    const invs = c ? oldestOpen(c.id).filter((i) => i.dueDate < today && !disputedInvoiceIds.has(i.id) && !promisedInvoiceIds.has(i.id)).slice(0, 2) : []
    if (c && invs.length) {
      const gen = generateMessage({ customer: c, invoices: invs, today, sender: DEFAULT_SETTINGS.senderSignature }, 'resmi', 'email')
      drafts.push({
        id: uid('tsl'), customerId: c.id, invoiceIds: invs.map((i) => i.id), channel: 'email', tone: 'resmi', subject: gen.subject,
        body: gen.body.replace('Saygılarımızla', 'Aksi halde dosyanız avukatımıza iletilecek ve icra takibi başlatılacaktır.\n\nSaygılarımızla'),
        createdAt: draftTime(drafts.length), reason: `Akış ${segments.get(c.id)} · ${upperFirst(relativeToDue(invs[0].dueDate, today))}: resmi ödeme talebi · Burak Tunalı düzenledi`,
        status: 'bekliyor', edited: true,
      })
    }
  }

  // Geçmiş: son 14 günde gönderilen her mesaj, onaylanmış bir taslaktan geldi (denetim kaydındaki
  // "Taslak onaylandı" kayıtlarıyla aynı). Ayrı bir rastgele dizi kullanılır; diğer veri kaymaz.
  {
    const r3 = mulberry32(seed + 202)
    const sentRecent = messages.filter((m) => m.direction === 'giden' && m.channel !== 'phone' && m.at >= addDays(today, -14))
    for (const m of sentRecent) {
      const at = m.at
      drafts.push({
        id: uid('tsl'), customerId: m.customerId, invoiceIds: m.invoiceIds, channel: m.channel as Channel, tone: 'net',
        subject: m.subject, body: m.body, createdAt: `${at.slice(0, 11)}07:${String(10 + Math.floor(r3() * 40)).padStart(2, '0')}:00`,
        reason: 'Akış: hatırlatma (geçmiş kayıt)', status: 'onaylandi', decidedBy: m.authorId ?? 'u2', decidedAt: at,
        edited: r3() < 0.2,
      })
    }
    const uludag = byShort('Uludağ Örme')
    const inv = oldestOpen(uludag.id)[0]
    if (inv) {
      const gen = generateMessage({ customer: uludag, invoices: [inv], today: addDays(today, -4), sender: DEFAULT_SETTINGS.senderSignature }, 'net', 'whatsapp')
      drafts.push({
        id: uid('tsl'), customerId: uludag.id, invoiceIds: [inv.id], channel: 'whatsapp', tone: 'net', body: gen.body,
        createdAt: at(addDays(today, -4), 7, 30), reason: 'Akış: gecikme bildirimi (geçmiş kayıt)', status: 'reddedildi',
        decidedBy: 'u2', decidedAt: at(addDays(today, -4), 17, 50), rejectReason: 'Açık itiraz varken hatırlatma gönderilmemeli',
      })
    }
  }

  // ------------------------------------------------------------ görevler
  for (const d of disputes.filter((x) => x.status !== 'cozuldu')) {
    const c = customers.find((x) => x.id === d.customerId)!
    tasks.push({
      id: uid('gorev'), type: 'itiraz', customerId: c.id, title: `İtiraz incele: ${c.shortName}`, dueDate: addDays(d.openedAt, 7),
      assigneeId: d.ownerId, status: 'acik', createdAt: at(d.openedAt, 9, 0), source: 'İtiraz kaydı',
    })
  }
  for (const ch of cheques.filter((x) => x.status === 'portfoyde' && diffDays(today, x.dueDate) <= 7)) {
    const c = customers.find((x) => x.id === ch.customerId)!
    tasks.push({
      id: uid('gorev'), type: 'cek_senet', customerId: c.id, title: `${ch.kind === 'cek' ? 'Çeki' : 'Senedi'} tahsile ver: ${c.shortName}`,
      dueDate: addDays(ch.dueDate, -2), assigneeId: 'u4', status: 'acik', createdAt: at(addDays(today, -1), 8, 0), source: 'Çek/senet vade takvimi',
    })
  }
  tasks.push(
    { id: uid('gorev'), type: 'mutabakat', customerId: byShort('Gaziemir Yedek Parça').id, title: 'Cari hesap mutabakatı gönder: Gaziemir Yedek Parça', dueDate: addDays(today, 1), assigneeId: 'u4', status: 'acik', createdAt: at(addDays(today, -2), 15, 30), source: 'Gelen cevap' },
    { id: uid('gorev'), type: 'inceleme', title: 'Aralık ayı yaşlandırma raporunu yönetime sun', dueDate: addDays(today, 3), assigneeId: 'u1', status: 'acik', createdAt: at(addDays(today, -5), 9, 0), source: 'Manuel' },
    { id: uid('gorev'), type: 'arama', customerId: byShort('Torbalı Ahşap').id, title: 'Torbalı Ahşap: karşılıksız çek için yüz yüze görüşme ayarla', dueDate: addDays(today, 2), assigneeId: 'u1', status: 'acik', createdAt: at(addDays(today, -3), 14, 0), source: 'Manuel' },
    { id: uid('gorev'), type: 'inceleme', title: 'Yeni müşteri limit değerlendirmesi: Konak Dijital', dueDate: addDays(today, -2), assigneeId: 'u1', status: 'tamamlandi', createdAt: at(addDays(today, -9), 9, 0), source: 'Manuel' },
  )

  // ------------------------------------------------------------ arama kayıtları
  const callLogs: CallLog[] = []
  const addCall = (short: string, daysAgo: number, outcome: CallLog['outcome'], note: string) => {
    const c = byShort(short)
    const date = addDays(today, -daysAgo)
    callLogs.push({ id: uid('arm'), customerId: c.id, at: at(date, randInt(10, 16), randInt(0, 59)), byId: c.assignedTo === 'u1' ? 'u2' : c.assignedTo, outcome, note })
    messages.push({ id: uid('msj'), customerId: c.id, invoiceIds: [], direction: 'giden', channel: 'phone', at: at(date, 12, 0), body: `Telefon görüşmesi: ${note}`, authorId: c.assignedTo })
  }
  addCall('Torbalı Ahşap', 16, 'soz_verdi', 'Recep Bey haftaya ödeyeceğini söyledi. Karşılıksız çek konusu konuşuldu.')
  addCall('Ödemiş Yayla', 22, 'soz_verdi', 'Kısmi ödeme sözü alındı.')
  addCall('Gaziemir Yedek Parça', 11, 'ulasilamadi', 'Santral bağladı, yetkili toplantıdaydı.')
  addCall('Gaziemir Yedek Parça', 7, 'itiraz', 'Bakiye farkı olduğunu iddia ediyor; mutabakat istendi.')
  addCall('Karşıyaka Fırıncılık', 5, 'tekrar_ara', 'İşletme sahibi pazartesi aranmasını istedi.')
  addCall('Efes Kuruyemiş', 13, 'soz_verdi', 'Kadir Bey hafta sonu öncesi ödeme yapacağını söyledi.')
  addCall('Kemalpaşa Bahçe', 3, 'soz_verdi', 'Mali işler müdürü 4 gün içinde ödeme yapılacağını teyit etti.')

  // ------------------------------------------------------------ denetim kaydı
  const audit: AuditEntry[] = []
  const log = (date: ISODate, h: number, m: number, actorId: string, action: string, entity: string, detail: string, entityId?: string) =>
    audit.push({ id: uid('log'), at: at(date, h, m), actorId, action, entity, entityId, detail, seeded: true })
  for (const msg of messages.filter((x) => x.direction === 'giden' && x.channel !== 'phone' && x.at >= addDays(today, -14))) {
    const c = customers.find((x) => x.id === msg.customerId)!
    log(msg.at.slice(0, 10), Number(msg.at.slice(11, 13)), Math.max(0, Number(msg.at.slice(14, 16)) - 3), msg.authorId ?? 'u2', 'Taslak onaylandı', 'Mesaj', `${c.shortName} · ${msg.channel === 'email' ? 'E-posta' : msg.channel === 'sms' ? 'SMS' : 'WhatsApp'}`, msg.id)
  }
  for (const tx of bankTransactions.filter((t) => t.status === 'eslesti' && t.date >= addDays(today, -14))) {
    log(tx.date, 16, 40, 'u4', 'Banka hareketi eşleştirildi', 'Banka', `${tx.senderName} → ${tx.matchedInvoiceIds.length} fatura`, tx.id)
  }
  for (const p of promises.filter((x) => x.createdAt >= addDays(today, -20))) {
    const c = customers.find((x) => x.id === p.customerId)!
    log(p.createdAt.slice(0, 10), Number(p.createdAt.slice(11, 13)), 5, p.createdBy, 'Ödeme sözü kaydedildi', 'Ödeme sözü', `${c.shortName} · ${p.promisedDate}`, p.id)
  }
  log(addDays(today, -8), 12, 10, 'u3', 'Sınıflandırma düzeltildi', 'Gelen cevap', 'Menemen Toprak Seramik · Belirsiz → İtiraz')
  log(addDays(today, -6), 9, 30, 'u1', 'Hatırlatma akışı güncellendi', 'Akış', 'C segmenti: vade +3 gün adımı SMS olarak değiştirildi')
  log(addDays(today, -4), 17, 50, 'u2', 'Taslak reddedildi', 'Mesaj', 'Uludağ Örme · Açık itiraz varken hatırlatma gönderilmemeli')
  log(addDays(today, -1), 18, 5, 'u1', 'Ayar değiştirildi', 'Ayarlar', 'Haftalık mesaj sınırı 3 → 2')
  audit.sort((a, b) => (a.at < b.at ? 1 : -1))

  // ------------------------------------------------------------ geçmiş nakit tahmini / gerçekleşen
  const forecastHistory: ForecastSnapshot[] = []
  for (let k = 6; k >= 1; k--) {
    const monthStart = startOfMonth(addMonths(today, -k))
    const actual = collectionsBetween(invoices, addDays(monthStart, -1), endOfMonth(monthStart))
    // İlk aylarda tahsilat geçmişi oluşmadığı için boş ayları atla
    if (actual > 0) forecastHistory.push({ month: monthStart.slice(0, 7), actual, forecast: Math.round(actual * (0.86 + rnd() * 0.26)) })
  }

  return {
    version: DATA_VERSION,
    seedDate: today,
    team: TEAM,
    customers,
    invoices,
    cheques,
    promises,
    disputes,
    bankTransactions: bankTransactions.sort((a, b) => (a.date < b.date ? 1 : -1)),
    messages: messages.sort((a, b) => (a.at < b.at ? -1 : 1)),
    drafts,
    replies: replies.sort((a, b) => (a.receivedAt < b.receivedAt ? 1 : -1)),
    tasks,
    callLogs,
    audit,
    flows: DEFAULT_FLOWS,
    templates: DEFAULT_TEMPLATES,
    settings: { ...DEFAULT_SETTINGS },
    forecastHistory,
  }
}
