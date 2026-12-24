import { useState } from 'react'
import { diffDays } from '../engine/dates'
import { backupDue, backupName, backupText } from '../pilot/backup'
import { now } from '../pilot/clock'
import type { PilotData } from '../pilot/model'
import { useStore } from '../pilot/store'

function download(name: string, text: string) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }))
  a.download = name
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000)
}

/** Dosyanın gerçekten indiğini sayfa bilemez; kullanıcı "indi" demeden yedek alınmış sayılmaz */
export function TakeBackup({ data, disabled }: { data: PilotData; disabled?: boolean }) {
  const markBackup = useStore((s) => s.markBackup)
  const [asking, setAsking] = useState<Date | null>(null)
  const [failed, setFailed] = useState(false)
  const take = () => {
    const at = now()
    download(backupName(at), backupText(data, at))
    setAsking(at)
    setFailed(false)
  }
  return (
    <>
      <button className="main" disabled={disabled} onClick={take}>{asking ? 'Yeniden indir' : 'Yedek al'}</button>
      {asking && (
        <div className="note ok" role="status">
          <b>Yedek dosyası indi mi?</b>
          <p className="file">{backupName(asking)}, İndirilenler klasöründe olmalı.</p>
          <div className="pair"><button onClick={() => { markBackup(asking); setAsking(null) }}>Evet, indi</button><button onClick={() => { setAsking(null); setFailed(true) }}>Hayır</button></div>
        </div>
      )}
      {failed && <p className="note" role="status">Bu sayfayı WhatsApp ya da başka bir uygulamanın içinde açtıysanız dosya inmeyebilir. Safari ya da Chrome'da açıp yeniden deneyin.</p>}
    </>
  )
}

export const lastBackup = (at: string, today: string) => {
  const n = at ? diffDays(at, today) : -1
  return !at ? 'Henüz yedek almadınız.' : n <= 0 ? 'Son yedek bugün alındı.' : `Son yedek ${n} gün önce alındı.`
}

/** İlk listeden sonra ve haftada bir */
export function BackupReminder({ data, today }: { data: PilotData; today: string }) {
  const later = useStore((s) => s.remindLater)
  if (!backupDue(data, today)) return null
  return (
    <section className="ask remind" aria-label="Yedek hatırlatması">
      <h2>Yedek alma zamanı</h2>
      <p>{lastBackup(data.backup.at, today)} Listeniz yalnız bu tarayıcıda; tarayıcı verisi silinirse o da gider.</p>
      <TakeBackup data={data} />
      <button className="link" onClick={later}>Yarın hatırlat</button>
    </section>
  )
}
