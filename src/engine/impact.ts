/**
 * "Arly'nin katkısı" ölçümleri. Yalnızca uygulamadaki kayıtlardan hesaplanır; tahmin ya da
 * iddia içermez. Demo'da bu kayıtlar örnek veri + o oturumdaki işlemlerdir.
 */
import type { BankTransaction, Customer, Draft, InboundReply, Invoice, PaymentPromise } from '../types'
import { matchLevel, suggestMatches } from './bankMatch'
import { riskyLanguage } from './compliance'

export interface ImpactInput {
  drafts: Draft[]
  replies: InboundReply[]
  promises: PaymentPromise[]
  bankTransactions: BankTransaction[]
  invoices: Invoice[]
  customers: Customer[]
}

export interface Impact {
  drafts: {
    total: number
    decided: number
    approvedAsIs: number
    approvedEdited: number
    rejected: number
    withdrawn: number
    /** Onaylananların düzenlenmeden gönderilme oranı (0–1); onay yoksa undefined */
    asIsRate?: number
  }
  safety: {
    /** Baskı/tehdit dili nedeniyle gönderilmeden duran (bekleyen ya da reddedilen) taslak */
    blockedLanguage: number
    /** Ödeme gelince ajanın gönderilmeden geri çektiği taslak */
    withdrawnAfterPayment: number
    /** Gönderilen mesajlar içinde baskı/tehdit dili bulunan (0 olmalı) */
    sentWithThreat: number
  }
  replies: {
    total: number
    handled: number
    corrected: number
    /** İşlenen cevaplarda ajan okumasının değiştirilmeden kabul edilme oranı */
    acceptedRate?: number
  }
  bank: {
    pending: number
    /** Bekleyen hareketlerden yüksek güvenli (tek tıkla onaylanabilir) önerisi olanlar */
    oneClickReady: number
    oneClickRate?: number
    /** Uygulamada yapılan eşleşmeler: ajanın ilk önerisiyle / elle */
    viaSuggestion: number
    viaManual: number
  }
  promises: {
    settled: number
    kept: number
    keepRate?: number
  }
}

const rate = (part: number, whole: number) => (whole > 0 ? part / whole : undefined)

export function agentImpact(input: ImpactInput): Impact {
  const d = input.drafts
  const sent = d.filter((x) => x.status === 'onaylandi' || x.status === 'planlandi')
  const approvedAsIs = sent.filter((x) => !x.edited).length
  const rejected = d.filter((x) => x.status === 'reddedildi').length
  const withdrawn = d.filter((x) => x.status === 'geri_cekildi').length

  const handled = input.replies.filter((r) => r.handled)
  const corrected = handled.filter((r) => r.userLabel && r.userLabel !== r.agent.label).length

  const pending = input.bankTransactions.filter((t) => t.status === 'eslesmedi')
  const oneClickReady = pending.filter((t) => {
    const top = suggestMatches(t, input.invoices, input.customers)[0]
    return !!top && matchLevel(top.confidence) === 'yuksek'
  }).length

  const settled = input.promises.filter((p) => p.status !== 'bekliyor')
  const kept = settled.filter((p) => p.status === 'tutuldu').length

  return {
    drafts: {
      total: d.length,
      decided: sent.length + rejected,
      approvedAsIs,
      approvedEdited: sent.length - approvedAsIs,
      rejected,
      withdrawn,
      asIsRate: rate(approvedAsIs, sent.length),
    },
    safety: {
      blockedLanguage: d.filter((x) => (x.status === 'bekliyor' || x.status === 'reddedildi') && riskyLanguage(x.body).threats.length > 0).length,
      withdrawnAfterPayment: withdrawn,
      sentWithThreat: sent.filter((x) => riskyLanguage(x.body).threats.length > 0).length,
    },
    replies: {
      total: input.replies.length,
      handled: handled.length,
      corrected,
      acceptedRate: rate(handled.length - corrected, handled.length),
    },
    bank: {
      pending: pending.length,
      oneClickReady,
      oneClickRate: rate(oneClickReady, pending.length),
      viaSuggestion: input.bankTransactions.filter((t) => t.matchedVia === 'oneri').length,
      viaManual: input.bankTransactions.filter((t) => t.matchedVia === 'elle').length,
    },
    promises: { settled: settled.length, kept, keepRate: rate(kept, settled.length) },
  }
}
