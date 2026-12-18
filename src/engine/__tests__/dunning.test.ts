import { describe, expect, it } from 'vitest'
import { DEFAULT_FLOWS, flowFor, nextDunningStep } from '../dunning'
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
