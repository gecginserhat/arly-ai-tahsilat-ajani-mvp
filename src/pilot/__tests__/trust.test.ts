import { describe, expect, it, vi } from 'vitest'
import html from '../../../index.html?raw'
import netlify from '../../../netlify.toml?raw'
import pkg from '../../../package.json?raw'
import { backupDue, backupText } from '../backup'
import { emptyData, type PilotData } from '../model'

const today = '2026-12-24'
const real = (backup: Partial<PilotData['backup']> = {}): PilotData =>
  ({ ...emptyData(), uploads: [{ id: 'u', at: `${today}T10:00:00`, fileName: 'a.csv', invoiceCount: 1 }], backup: { at: '', later: '', ...backup } })

describe('yedek hatırlatması', () => {
  it('ilk listeden sonra ve 7 günde bir hatırlatır', () => {
    expect(backupDue(emptyData(), today)).toBe(false)
    expect(backupDue(real(), today)).toBe(true)
    expect(backupDue(real({ at: '2026-12-18T10:00:00' }), today)).toBe(false)
    expect(backupDue(real({ at: '2026-12-17T23:00:00' }), today)).toBe(true)
  })
  it('örnek veride hatırlatmaz, "yarın" denince o gün susar', () => {
    expect(backupDue({ ...real(), sample: true }, today)).toBe(false)
    expect(backupDue(real({ later: today }), today)).toBe(false)
    expect(backupDue(real({ later: today }), '2026-12-25')).toBe(true)
  })
  it('hatırlatma bilgisi yedek dosyasına yazılmaz', () => {
    expect(JSON.parse(backupText(real(), new Date())).data).not.toHaveProperty('backup')
  })
})

describe('dışarıya bağlantı', () => {
  const policy = /Content-Security-Policy" content="([^"]+)"/.exec(html)![1]
  it('politika her şeyi kapatır, yalnız sayfanın kendi dosyalarına izin verir', () => {
    expect(policy).toContain("default-src 'none'")
    expect(policy).toContain("connect-src 'none'")
    expect(policy).toContain("form-action 'none'")
    expect(policy).not.toMatch(/https?:|\*|unsafe|data:|blob:/)
    // Politikadan önce yüklenen bir dosya denetimsiz kalırdı
    expect(html.indexOf('Content-Security-Policy')).toBeLessThan(html.search(/<script|<link/))
  })
  it('Netlify başlığı sayfadakiyle aynıdır', () => {
    expect(netlify).toContain(`Content-Security-Policy = "${policy}; frame-ancestors 'none'"`)
  })
  it('kaynak kodda ağ isteği, izleme ya da yapay zekâ kütüphanesi yoktur', () => {
    const files = import.meta.glob<string>(['../../**/*.{ts,tsx}', '!../../**/__tests__/**'], { query: '?raw', import: 'default', eager: true })
    expect(Object.keys(files).length).toBeGreaterThan(20)
    for (const [name, text] of Object.entries(files)) {
      expect(text, name).not.toMatch(/\bfetch\(|XMLHttpRequest|WebSocket|sendBeacon|EventSource|gtag|analytics|yapay ?zek/i)
      expect([...text.matchAll(/https?:\/\/[^/`'"\s]+/g)].map((m) => m[0]).filter((u) => u !== 'https://wa.me'), name).toEqual([])
    }
    expect(Object.keys(JSON.parse(pkg).dependencies).sort()).toEqual(['@fontsource-variable/inter', 'react', 'react-dom', 'xlsx', 'zustand'])
  })
})

it('başka sekmede yapılan kayıt bu sekmeye geçer, üstüne yazılmaz', async () => {
  const mem = new Map<string, string>()
  const listeners: ((e: { key: string; newValue: string }) => void)[] = []
  vi.stubGlobal('localStorage', { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v), removeItem: (k: string) => void mem.delete(k) })
  vi.stubGlobal('addEventListener', (_: string, f: (typeof listeners)[number]) => listeners.push(f))
  vi.resetModules()
  const { useStore } = await import('../store')
  useStore.getState().loadSample()
  const other = JSON.parse(mem.get('arly-pilot')!)
  other.state.settings.businessName = 'Öteki sekme'
  mem.set('arly-pilot', JSON.stringify(other))
  listeners.forEach((f) => f({ key: 'arly-pilot', newValue: mem.get('arly-pilot')! }))
  useStore.getState().addNote('ornek-1', 'not')
  expect(JSON.parse(mem.get('arly-pilot')!).state.settings.businessName).toBe('Öteki sekme')
})

it('deneme dosyası gerçek listeyle karışmaz, gerçek liste sonraki gerçek listeyle birleşir', async () => {
  const { baseData } = await import('../store')
  const with_ = (fileName: string) => ({ ...real(), customers: [{ id: 'c', name: 'A', aliases: [], codes: [], phone: '', email: '', notes: [] }], uploads: [{ id: 'u', at: today, fileName, invoiceCount: 1 }] })
  expect(baseData(with_('01-basliksiz.csv'), 'alacaklar.xlsx').customers).toEqual([])
  expect(baseData(with_('01-basliksiz.csv'), '11-yeni-liste.csv').customers.length).toBe(1)
  expect(baseData(with_('alacaklar.xlsx'), 'alacaklar-2.xlsx').customers.length).toBe(1)
})

it('açılış sayfası kullanıcı sayısı, yorum ya da başarı oranı uydurmaz', async () => {
  const text = (await import('../../ui/Landing.tsx?raw')).default
  expect(text).not.toMatch(/%\s?\d|\d+\s?\+|kullanan|müşterimiz|yorum|güvenen|yapay zek|garanti/i)
})
