/** Yedek: bütün veri tek JSON dosyasında. Geri yüklemeden önce içeriği baştan sona denetlenir. */
import { diffDays, localStamp } from '../engine/dates'
import type { ISODate } from '../types'
import { emptyData, type PilotData } from './model'

export class BackupError extends Error {}

export interface Backup {
  savedAt: string
  data: PilotData
}

export const backupText = ({ backup: _, ...data }: PilotData, now: Date) => JSON.stringify({ app: 'arly-pilot', version: 1, savedAt: localStamp(now), data })

/** İlk listeden sonra ve son yedeğin üstünden 7 gün geçince. Örnek veri için hatırlatılmaz. */
export const backupDue = ({ uploads, sample, backup }: PilotData, today: ISODate): boolean =>
  uploads.length > 0 && !sample && backup.later !== today && (!backup.at || diffDays(backup.at, today) >= 7)

export const backupName = (now: Date) => `arly-yedek-${localStamp(now).slice(0, 16).replace('T', '-').replace(':', '')}.json`

type Obj = Record<string, unknown>
const isObj = (x: unknown): x is Obj => typeof x === 'object' && x !== null && !Array.isArray(x)
const str = (o: Obj, ...keys: string[]) => keys.every((k) => typeof o[k] === 'string')
const strings = (x: unknown) => Array.isArray(x) && x.every((v) => typeof v === 'string')
const amount = (x: unknown) => typeof x === 'number' && Number.isFinite(x)
const day = (x: unknown) => typeof x === 'string' && /^\d{4}-\d{2}-\d{2}/.test(x)
const oneOf = (x: unknown, ...v: unknown[]) => v.includes(x)
const NAMES: Record<string, string> = { customers: 'müşteriler', invoices: 'faturalar', promises: 'sözler', disputes: 'itirazlar', messages: 'mesajlar', uploads: 'yüklenen listeler' }
const CHANNELS = ['whatsapp', 'email', 'sms', 'phone', 'diger']

export function parseBackup(text: string): Backup {
  let raw: unknown
  try {
    raw = JSON.parse(text.replace(/^\ufeff/, ''))
  } catch {
    throw new BackupError('Bu dosya bir Arly yedeği değil ya da yarım kalmış.')
  }
  if (!isObj(raw) || raw.app !== 'arly-pilot' || !isObj(raw.data)) throw new BackupError('Bu dosya bir Arly yedeği değil.')
  if (raw.version !== 1) throw new BackupError('Bu yedek uygulamanın başka bir sürümünden.')
  const d = raw.data
  const every = (key: string, test: (o: Obj) => boolean) => {
    const list = d[key]
    if (!Array.isArray(list) || !list.every((x) => isObj(x) && test(x))) throw new BackupError(`Yedek bozuk: ${NAMES[key]} bölümü okunamadı. Hiçbir şey değiştirilmedi.`)
    return list as Obj[]
  }
  const customers = every('customers', (c) => str(c, 'id', 'name', 'phone', 'email') && strings(c.aliases) && strings(c.codes) && Array.isArray(c.notes) && c.notes.every((n) => isObj(n) && str(n, 'id', 'at', 'text')))
  const ids = new Set(customers.map((c) => c.id))
  const own = (o: Obj) => ids.has(o.customerId)
  every('invoices', (i) => own(i) && str(i, 'id', 'no', 'issueDate') && day(i.dueDate) && amount(i.amount) && oneOf(i.currency, 'TRY', 'USD', 'EUR', 'GBP') && Array.isArray(i.payments) && i.payments.every((p) => isObj(p) && str(p, 'id') && day(p.date) && amount(p.amount)))
  every('promises', (p) => own(p) && str(p, 'id') && strings(p.invoiceIds) && day(p.promisedDate) && day(p.createdAt) && amount(p.amount) && (p.paidBefore === undefined || amount(p.paidBefore)) && oneOf(p.status, 'bekliyor', 'tutuldu', 'bozuldu'))
  every('disputes', (x) => own(x) && str(x, 'id', 'invoiceId', 'description') && oneOf(x.reason, 'fiyat', 'eksik_teslimat', 'kalite', 'fatura_hatasi', 'diger') && day(x.openedAt) && oneOf(x.status, 'acik', 'inceleniyor', 'cozuldu'))
  every('messages', (m) => own(m) && str(m, 'id', 'body') && day(m.at) && strings(m.invoiceIds) && oneOf(m.direction, 'giden', 'gelen') && oneOf(m.channel, ...CHANNELS))
  every('uploads', (u) => str(u, 'id', 'fileName') && day(u.at) && amount(u.invoiceCount))
  const s = d.settings
  if (!isObj(s) || !str(s, 'businessName', 'signature') || !oneOf(s.tone, 'nazik', 'net', 'resmi')) throw new BackupError('Yedek bozuk: ayarlar okunamadı. Hiçbir şey değiştirilmedi.')
  const p = d.pending
  const pending = isObj(p) && own(p) && str(p, 'body', 'at') && strings(p.invoiceIds) && oneOf(p.channel, ...CHANNELS) ? p : null
  const savedAt = day(raw.savedAt) ? (raw.savedAt as string) : ''
  // Geri yüklenen dosya zaten eldeki yedektir; hatırlatma onun tarihinden sayar
  return { savedAt, data: { ...emptyData(), ...(d as unknown as PilotData), backup: { at: savedAt, later: '' }, pending: pending as PilotData['pending'], sample: d.sample === true } }
}
