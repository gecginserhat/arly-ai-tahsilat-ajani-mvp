/**
 * Ekranlardan çağrılan yapay zekâ işlemleri. Her biri hata durumunda kural
 * tabanlı sonucu yerinde bırakır ve kullanıcıya nedenini söyler.
 * Yapay zekâ çıktısı hiçbir zaman doğrudan gönderilmez: taslak onay kuyruğunda kalır.
 */
import { generateMessage } from '../engine/templates'
import { openAmount } from '../engine/invoices'
import { todayISO } from '../store/selectors'
import { toast } from '../store/toast'
import { useStore } from '../store/useStore'
import type { Channel, Tone } from '../types'

export const useAiReady = () => useStore((s) => s.settings.aiEnabled && s.settings.apiKey.trim().length > 0)

function fail(e: unknown, what: string) {
  const msg = e instanceof Error ? e.message : String(e)
  toast(`${what} yapılamadı`, `${msg} Kural tabanlı sonuç geçerli kalmaya devam ediyor.`, 'uyari')
}

export async function rewriteDraftWithAi(draftId: string, tone: Tone, channel: Channel): Promise<boolean> {
  const s = useStore.getState()
  const d = s.drafts.find((x) => x.id === draftId)
  const customer = d && s.customers.find((c) => c.id === d.customerId)
  if (!d || !customer) return false
  const invoices = s.invoices.filter((i) => d.invoiceIds.includes(i.id))
  const ctx = { customer, invoices, today: todayISO(), sender: s.settings.senderSignature }
  // Kural tabanlı metin hem yedek hem de modele "doğru bilgi" referansıdır
  const reference = generateMessage(ctx, tone, channel, s.templates)
  if (d.tone !== tone || d.channel !== channel) s.regenerateDraft(draftId, tone, channel)
  try {
    const { aiWriteDraft } = await import('./claude')
    const out = await aiWriteDraft(useStore.getState().settings, ctx, tone, channel, reference.body)
    useStore.getState().applyAiDraft(draftId, out)
    toast(
      'Yapay zekâ taslağı yazdı',
      out.notes.length ? `${out.notes.length} kontrol uyarısı var; onaylamadan önce okuyun.` : 'Fatura numaraları, tutar ve imza kontrolden geçti. Onayınız bekleniyor.',
      out.notes.length ? 'uyari' : 'basari',
    )
    return true
  } catch (e) {
    fail(e, 'Yapay zekâ ile yazma')
    return false
  }
}

export async function readReplyWithAi(replyId: string): Promise<boolean> {
  const s = useStore.getState()
  const r = s.replies.find((x) => x.id === replyId)
  const customer = r && s.customers.find((c) => c.id === r.customerId)
  if (!r || !customer) return false
  const invoices = s.invoices.filter((i) => r.invoiceIds.includes(i.id))
  try {
    const { aiClassifyReply } = await import('./claude')
    const agent = await aiClassifyReply(s.settings, {
      body: r.body,
      today: r.receivedAt.slice(0, 10),
      customerName: customer.name,
      openAmount: invoices.reduce((sum, i) => sum + openAmount(i), 0) || undefined,
      invoiceNos: invoices.map((i) => i.no),
    })
    useStore.getState().setReplyClassification(replyId, agent)
    toast('Yapay zekâ cevabı okudu', 'Önerilen işlem yine sizin onayınızla uygulanır.', 'basari')
    return true
  } catch (e) {
    fail(e, 'Yapay zekâ ile okuma')
    return false
  }
}
