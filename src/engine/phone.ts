/** Telefon numarasını WhatsApp bağlantısının istediği ülke kodlu biçime çevirir */
export type Phone = { ok: true; digits: string; display: string; note?: string } | { ok: false; reason: string }

const fail = (reason: string): Phone => ({ ok: false, reason })

function one(raw: string): Phone {
  if (/[a-zçğıöşü]/i.test(raw.replace(/^\s*(tel|cep|gsm)\s*[:.]?/i, ''))) return fail(`Telefon numarası okunamadı: "${raw.trim()}".`)
  const international = /^\s*(\+|00)/.test(raw)
  let d = raw.replace(/\D/g, '')
  if (international) d = d.replace(/^00/, '')
  // "+90 (0) 532…" yazımındaki fazladan sıfır
  d = d.replace(/^900(?=\d{10}$)/, '90')
  if (international && !d.startsWith('90'))
    return d.length >= 8 && d.length <= 15 ? { ok: true, digits: d, display: `+${d}` } : fail('Yurt dışı numarasının hane sayısı yanlış.')
  let local = d
  if (d.length === 12 && d.startsWith('90')) local = d.slice(2)
  else if (d.length === 11 && d.startsWith('0')) local = d.slice(1)
  if (local.length !== 10) {
    if (local.length < 10) return fail('Telefon numarasında eksik hane var.')
    return fail('Numarada fazla hane var. Yurt dışı numarasıysa başına + ve ülke kodunu yazın.')
  }
  if (local[0] !== '5') return fail(/^[234]/.test(local) ? 'Bu bir sabit hat. WhatsApp için cep numarası gerekiyor.' : 'Bu bir cep numarası değil. Cep numaraları 5 ile başlar.')
  return { ok: true, digits: `90${local}`, display: `+90 ${local.slice(0, 3)} ${local.slice(3, 6)} ${local.slice(6, 8)} ${local.slice(8)}` }
}

export function normalizePhone(raw: string): Phone {
  if (!raw.trim()) return fail('Telefon numarası yok.')
  if (/\dE\+\d/i.test(raw)) return fail(`Telefon numarası okunamadı: Excel "${raw.trim()}" diye kısaltmış.`)
  // Bir hücrede birden çok numara olabilir: "0212 … / 0532 …". İlk geçerli cep kullanılır ve söylenir.
  const parts = raw.split(/[/;,|\n]|\s-\s/).filter((p) => /\d/.test(p))
  if (parts.length < 2) return one(raw)
  const results = parts.map(one)
  const hit = results.find((r) => r.ok)
  return hit ? { ...hit, note: `Kayıtta birden çok numara var, ${hit.display} kullanılacak.` } : results[0]
}

export const isEmail = (s: string) => /^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]{2,}$/.test(s.trim())
