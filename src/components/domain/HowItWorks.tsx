import { CircleHelp, Info, X } from 'lucide-react'
import { useEffect, useId, useRef, useState } from 'react'
import { useStore } from '../../store/useStore'

/** Ürünün nasıl çalıştığına dair tek ve sabit açıklama (sahte çıktı ya da görüşme iddiası içermez) */
export const HOW_IT_WORKS =
  'Bu demo çevrimdışı çalışsın diye kural motoruyla çalışır. Üründe dil modeli müşteri mesajını okur ve taslak yazar; kural katmanı her mesajı göndermeden önce denetler; son karar insandadır.'

/** Kullanıcı kendi anahtarıyla yapay zekâyı açtıysa eklenen bilgi notu */
export const AI_ON_NOTE = 'Bu tarayıcıda yapay zekâ açık: istediğinizde taslak yazma ve cevap okumada Claude kullanılır. Kural denetimi ve onay adımı aynen geçerlidir.'

/** Kenar çubuğu için: "Nasıl çalışır?" düğmesi ve yukarı açılan kısa açıklama.
 * Kutu, en yakın konumlu kapsayıcının (ajan durum kutusu) genişliğinde açılır. */
export function HowItWorksPopover() {
  const [open, setOpen] = useState(false)
  const ai = useStore((s) => s.settings.aiEnabled && s.settings.apiKey.trim().length > 0)
  const ref = useRef<HTMLSpanElement>(null)
  const id = useId()

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    const onDown = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setOpen(false)
    window.addEventListener('keydown', onKey)
    window.addEventListener('mousedown', onDown)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('mousedown', onDown)
    }
  }, [open])

  return (
    <span ref={ref} className="inline-flex">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-controls={id}
        className="inline-flex items-center gap-0.5 rounded text-[11px] font-normal text-brand-200 underline decoration-brand-200/40 underline-offset-2 hover:text-white"
      >
        <CircleHelp className="h-3 w-3" aria-hidden /> Nasıl çalışır?
      </button>
      {open && (
        <span
          id={id}
          role="dialog"
          aria-label="Arly nasıl çalışır"
          className="absolute bottom-full left-0 right-0 z-50 mb-2 block rounded-xl bg-white p-3 text-left text-xs font-normal leading-relaxed text-slate-700 shadow-xl ring-1 ring-slate-200"
        >
          <span className="mb-1 flex items-center justify-between">
            <span className="font-semibold text-slate-900">Nasıl çalışır?</span>
            <button type="button" onClick={() => setOpen(false)} className="rounded p-0.5 text-slate-400 hover:text-slate-600" aria-label="Kapat">
              <X className="h-3.5 w-3.5" />
            </button>
          </span>
          <span className="block">{HOW_IT_WORKS}</span>
          {ai && <span className="mt-2 block text-slate-500">{AI_ON_NOTE}</span>}
        </span>
      )}
    </span>
  )
}

/** Ayarlar ekranı için açık kutu */
export function HowItWorksBox() {
  const ai = useStore((s) => s.settings.aiEnabled && s.settings.apiKey.trim().length > 0)
  return (
    <section className="flex gap-3 rounded-2xl border border-brand-200 bg-brand-50 p-4 text-sm text-brand-950" aria-labelledby="nasil-calisir">
      <Info className="mt-0.5 h-4 w-4 shrink-0 text-brand-700" aria-hidden />
      <div>
        <h2 id="nasil-calisir" className="font-semibold">Nasıl çalışır?</h2>
        <p className="mt-1 leading-relaxed text-slate-700">{HOW_IT_WORKS}</p>
        {ai && <p className="mt-1.5 text-xs text-slate-600">{AI_ON_NOTE}</p>}
      </div>
    </section>
  )
}
