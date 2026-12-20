import { describe, expect, it } from 'vitest'
import { DEFAULT_FLOWS, draftReason, flowFor, nextDunningStep, relativeToDue } from '../dunning'
import { TODAY } from './helpers'

const flowA = flowFor(DEFAULT_FLOWS, 'A')

describe('hatırlatma planı', () => {
  it('vadeden 3 gün önce nazik hatırlatma üretir', () => {
    const r = nextDunningStep(flowA, { dueDate: '2026-12-21' }, TODAY)
    expect(r?.step.id).toBe('A1')
    expect(r?.date).toBe(TODAY)
    expect(r?.timing).toBe('bugun')
  })

  it('henüz zamanı gelmeyen adım için tarih verir', () => {
    const r = nextDunningStep(flowA, { dueDate: '2027-01-10' }, TODAY)
    expect(r?.step.id).toBe('A1')
    expect(r?.date).toBe('2027-01-07')
    expect(r?.timing).toBe('yaklasan')
  })

  it('vadesi 20 gün geçmiş faturada eski adımları atlayıp en güncel adımı seçer', () => {
    const r = nextDunningStep(flowA, { dueDate: '2026-11-28' }, TODAY)
    expect(r?.step.id).toBe('A4') // +15 gün arama
    expect(r?.step.action).toBe('arama')
    expect(r?.timing).toBe('gecikti')
  })

  it('yapılmış adımdan sonra bir sonrakini bekler', () => {
    const r = nextDunningStep(flowA, { dueDate: '2026-12-08' }, TODAY, ['A1', 'A2', 'A3'])
    expect(r?.step.id).toBe('A4')
    expect(r?.date).toBe('2026-12-23')
  })

  it('D segmentinde akış daha erken sertleşir', () => {
    const r = nextDunningStep(flowFor(DEFAULT_FLOWS, 'D'), { dueDate: '2026-12-08' }, TODAY)
    expect(r?.step.action).toBe('resmi_yazi')
  })
})

describe('taslak etiketi gerçek güne uyar', () => {
  const step = DEFAULT_FLOWS.find((f) => f.segment === 'B')!.steps.find((s) => s.id === 'B3')!
  it('adım günüyle aynıysa adım etiketini kullanır', () => {
    expect(draftReason('B', step, '2026-12-13', '2026-12-18')).toBe('Akış B: Vade +5 gün: gecikme bildirimi')
  })
  it('farklıysa gerçek gecikmeyi yazar, adımı parantezde gösterir', () => {
    expect(draftReason('B', step, '2026-12-07', '2026-12-18')).toBe('Akış B · Vade +11 gün: gecikme bildirimi (akış adımı: vade +5 gün)')
  })
  it('vade öncesi ve vade günü', () => {
    expect(relativeToDue('2026-12-21', '2026-12-18')).toBe('vadeden 3 gün önce')
    expect(relativeToDue('2026-12-18', '2026-12-18')).toBe('vade günü')
  })
})

it('iki nokta içermeyen adım adında gün tekrarlanmaz', () => {
  const step = DEFAULT_FLOWS.find((f) => f.segment === 'A')!.steps.find((s) => s.id === 'A1')!
  expect(draftReason('A', step, '2026-12-22', '2026-12-20')).toBe('Akış A · Vadeden 2 gün önce: nazik hatırlatma (akış adımı: vadeden 3 gün önce)')
})
