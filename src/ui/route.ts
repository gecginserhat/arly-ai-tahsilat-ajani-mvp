import { useEffect, useState } from 'react'

/** Ekranlar adres çubuğundaki # ile açılır; telefonun geri tuşu bir önceki ekrana döner */
export type Page = 'bugun' | 'musteriler' | 'yukle' | 'dosya' | 'ayarlar' | 'musteri' | 'mesaj' | 'cevap'
const PAGES: string[] = ['bugun', 'musteriler', 'yukle', 'dosya', 'ayarlar']
let moves = 0

const read = (): { page: Page; id: string } => {
  const h = location.hash.slice(1)
  const m = h.match(/^(musteri|mesaj|cevap)-(.+)$/)
  if (m) return { page: m[1] as Page, id: m[2] }
  return { page: (PAGES.includes(h) ? h : 'bugun') as Page, id: '' }
}

export const go = (to: string) => {
  if (location.hash === `#${to}`) return scrollTo(0, 0)
  moves++
  location.hash = to
}
export const back = (fallback = 'bugun') => {
  if (!moves) return go(fallback)
  moves--
  history.back()
}

export function useRoute() {
  const [route, setRoute] = useState(read)
  useEffect(() => {
    const on = () => { setRoute(read()); scrollTo(0, 0) }
    addEventListener('hashchange', on)
    return () => removeEventListener('hashchange', on)
  }, [])
  return route
}
