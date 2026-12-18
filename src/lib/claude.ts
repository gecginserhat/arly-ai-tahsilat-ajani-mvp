/**
 * Claude API çağrıları (yalnız "Yapay zekâ ile oku/yaz" açıkken kullanılır).
 *
 * DEMO NOTU: API anahtarı kullanıcının Ayarlar ekranında girdiği değerdir ve
 * yalnız bu tarayıcının yerel deposunda durur; koda gömülü değildir. İstek
 * doğrudan tarayıcıdan Anthropic API'sine gider. Gerçek bir üründe anahtar
 * tarayıcıya verilmez, istekler sunucu üzerinden yapılır.
 *
 * SDK yalnız bu dosya ilk kez kullanıldığında yüklenir (ayrı paket parçası).
 */
import type Anthropic from '@anthropic-ai/sdk'
import {
  buildClassifyPrompt, buildDraftPrompt, CLASSIFY_SCHEMA, CLASSIFY_SYSTEM, DEFAULT_AI_MODEL, DRAFT_SCHEMA, DRAFT_SYSTEM,
  toClassification, toDraft, type ClassifyInput,
} from '../engine/ai'
import type { MessageContext } from '../engine/templates'
import type { Channel, Settings, Tone } from '../types'

export type AiErrorKind = 'anahtar_yok' | 'anahtar' | 'erisim' | 'kota' | 'ag' | 'cikti' | 'red' | 'diger'

export class AiError extends Error {
  kind: AiErrorKind
  constructor(message: string, kind: AiErrorKind) {
    super(message)
    this.kind = kind
  }
}

async function getClient(settings: Settings) {
  if (!settings.apiKey.trim()) throw new AiError('Ayarlar ekranında bir API anahtarı girilmemiş.', 'anahtar_yok')
  const { default: SDK } = await import('@anthropic-ai/sdk')
  // dangerouslyAllowBrowser: anahtar kullanıcının kendi tarayıcısında; yalnız demo için
  const client = new SDK({ apiKey: settings.apiKey.trim(), dangerouslyAllowBrowser: true, maxRetries: 1, timeout: 60_000 })
  return { SDK, client }
}

function toAiError(SDK: typeof Anthropic, e: unknown): AiError {
  if (e instanceof AiError) return e
  if (e instanceof SDK.AuthenticationError) return new AiError('API anahtarı geçersiz ya da süresi dolmuş.', 'anahtar')
  if (e instanceof SDK.PermissionDeniedError) return new AiError('Bu anahtarın seçilen modele erişim izni yok.', 'erisim')
  if (e instanceof SDK.NotFoundError) return new AiError('Seçilen model bu hesapta bulunamadı.', 'erisim')
  if (e instanceof SDK.RateLimitError) return new AiError('Hız ya da kota sınırına ulaşıldı; biraz sonra tekrar deneyin.', 'kota')
  if (e instanceof SDK.APIConnectionError) return new AiError('Anthropic API’sine bağlanılamadı (internet bağlantısı ya da ağ engeli).', 'ag')
  if (e instanceof SDK.BadRequestError) return new AiError(`İstek kabul edilmedi: ${e.message}`, 'diger')
  if (e instanceof SDK.APIError) return new AiError(`API hatası (${e.status ?? '?'}): ${e.message}`, 'diger')
  if (e instanceof SyntaxError) return new AiError('Modelin cevabı okunamadı.', 'cikti')
  return new AiError(e instanceof Error ? e.message : 'Bilinmeyen hata', 'diger')
}

/** Tek istek → şemaya uyan JSON. Opus/Sonnet'te ret durumunda sunucu tarafı yedek model devreye girer. */
async function callJSON(settings: Settings, system: string, prompt: string, schema: Record<string, unknown>, maxTokens: number): Promise<unknown> {
  const { SDK, client } = await getClient(settings)
  const model = settings.aiModel || DEFAULT_AI_MODEL
  const withFallback = model !== 'claude-haiku-5-5'
  try {
    const res = await client.beta.messages.create({
      model,
      max_tokens: maxTokens,
      system,
      messages: [{ role: 'user', content: prompt }],
      output_config: { effort: 'low', format: { type: 'json_schema', schema } },
      ...(withFallback ? { betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' as const } : {}),
    })
    if (res.stop_reason === 'refusal') throw new AiError('Model bu isteği yanıtlamadı.', 'red')
    if (res.stop_reason === 'max_tokens') throw new AiError('Modelin cevabı yarıda kaldı.', 'cikti')
    const text = res.content.flatMap((b) => (b.type === 'text' ? [b.text] : [])).join('')
    return JSON.parse(text)
  } catch (e) {
    throw toAiError(SDK, e)
  }
}

/** Ayarlar ekranındaki "Bağlantıyı test et": token harcamadan anahtarı ve model erişimini doğrular */
export async function testConnection(settings: Settings): Promise<string> {
  const { SDK, client } = await getClient(settings)
  try {
    const m = await client.models.retrieve(settings.aiModel || DEFAULT_AI_MODEL)
    return m.display_name
  } catch (e) {
    throw toAiError(SDK, e)
  }
}

export async function aiClassifyReply(settings: Settings, input: ClassifyInput) {
  const raw = await callJSON(settings, CLASSIFY_SYSTEM, buildClassifyPrompt(input), CLASSIFY_SCHEMA, 4000)
  const result = toClassification(raw, input)
  if (!result) throw new AiError('Modelin sınıflandırması geçerli değil.', 'cikti')
  return result
}

export async function aiWriteDraft(settings: Settings, ctx: MessageContext, tone: Tone, channel: Channel, reference: string) {
  const raw = await callJSON(settings, DRAFT_SYSTEM, buildDraftPrompt(ctx, tone, channel, reference), DRAFT_SCHEMA, 8000)
  const result = toDraft(raw, ctx, channel)
  if (!result) throw new AiError('Modelin yazdığı taslak kullanılamadı.', 'cikti')
  return result
}
