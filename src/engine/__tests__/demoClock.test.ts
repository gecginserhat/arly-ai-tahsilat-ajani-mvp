import { describe, expect, it } from 'vitest'
import { demoStart } from '../../lib/demoClock'

const fmt = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')} ${d.getHours()}:${d.getMinutes()}`

describe('demo saati', () => {
  it('hafta içi aynı gün 10:30', () => expect(fmt(demoStart(new Date(2026, 11, 18, 21, 5)))).toBe('2026-12-18 10:30'))
  it('cumartesi ve pazar pazartesiye alınır', () => {
    expect(fmt(demoStart(new Date(2026, 11, 19, 8, 0)))).toBe('2026-12-21 10:30')
    expect(fmt(demoStart(new Date(2026, 11, 20, 23, 59)))).toBe('2026-12-21 10:30')
  })
  it('ay sonunu doğru geçer', () => expect(fmt(demoStart(new Date(2027, 0, 31, 12, 0)))).toBe('2027-02-01 10:30'))
})
