import { Clock, FlaskConical } from 'lucide-react'
import { useEffect, useState } from 'react'
import { demoNow } from '../../lib/demoClock'

const WEEKDAY = ['Pazar', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi']
const WEEKDAY_SHORT = ['Paz', 'Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt']
const two = (n: number) => String(n).padStart(2, '0')

/** Her ekranın en üstünde görünen demo bandı: örnek veri, simülasyon ve sabit demo saati */
export function DemoBanner() {
  const [now, setNow] = useState(demoNow)
  useEffect(() => {
    const t = window.setInterval(() => setNow(demoNow()), 30_000)
    return () => window.clearInterval(t)
  }, [])
  const time = `${two(now.getHours())}:${two(now.getMinutes())}`
  const date = `${two(now.getDate())}.${two(now.getMonth() + 1)}.${now.getFullYear()}`

  return (
    <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-0.5 bg-amber-50 px-4 py-1.5 text-center text-xs text-amber-900 ring-1 ring-amber-200/70">
      <span className="inline-flex items-center gap-2">
        <FlaskConical className="h-3.5 w-3.5 shrink-0" aria-hidden />
        <span>
          <strong className="font-semibold">Demo modu — örnek veri.</strong>{' '}
          <span className="hidden md:inline">Tüm veriler örnek veridir; firma ve kişi adları hayalidir. Mesaj gönderimi ve banka/ERP bağlantıları simülasyondur.</span>
          <span className="md:hidden">Gönderimler simülasyondur.</span>
        </span>
      </span>
      <span
        className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-2 py-0.5 font-medium ring-1 ring-amber-200"
        title="Sunum her zaman aynı akışı göstersin diye uygulama hafta içi 10:30'da açılmış gibi çalışır; saat açılıştan sonra ilerler."
      >
        <Clock className="h-3 w-3" aria-hidden /> Demo saati: <span className="tabular"><span className="hidden md:inline">{WEEKDAY[now.getDay()]} {date} </span><span className="md:hidden">{WEEKDAY_SHORT[now.getDay()]} </span>{time}</span>
      </span>
    </div>
  )
}
