import { FlaskConical } from 'lucide-react'

/** Her ekranın en üstünde görünen demo bandı */
export function DemoBanner() {
  return (
    <div className="flex items-center justify-center gap-2 bg-gradient-to-r from-amber-50 via-amber-100/70 to-amber-50 px-4 py-1.5 text-center text-xs text-amber-900 ring-1 ring-amber-200/70">
      <FlaskConical className="h-3.5 w-3.5 shrink-0" aria-hidden />
      <span>
        <strong className="font-semibold">Demo modu — örnek veri.</strong>{' '}
        <span className="hidden md:inline">Tüm veriler örnek veridir; firma ve kişi adları hayalidir. Mesaj gönderimi ve banka/ERP bağlantıları simülasyondur.</span>
        <span className="md:hidden">Tüm veriler örnek veridir.</span>
      </span>
    </div>
  )
}
