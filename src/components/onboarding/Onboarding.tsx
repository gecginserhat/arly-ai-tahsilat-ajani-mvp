import { ArrowLeft, ArrowRight, Bot, ClipboardCheck, FlaskConical, ShieldCheck, X } from 'lucide-react'
import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react'
import { createPortal } from 'react-dom'
import { useLocation, useNavigate } from 'react-router-dom'
import { TOUR_STEPS } from '../../lib/onboarding'
import { useOnboarding } from '../../store/onboarding'
import { useStore } from '../../store/useStore'
import { Button } from '../ui/Button'
import { Logo } from '../ui/Logo'

/** Karşılama penceresi + rehberli tur. AppLayout içinde bir kez yer alır. */
export function Onboarding() {
  const welcomeSeen = useOnboarding((s) => s.welcomeSeen)
  const step = useOnboarding((s) => s.step)
  const markVisited = useOnboarding((s) => s.markVisited)
  const { pathname } = useLocation()

  useEffect(() => {
    if (step === null) markVisited(pathname)
  }, [pathname, step, markVisited])

  if (step !== null) return <Tour step={step} />
  if (!welcomeSeen) return <Welcome />
  return null
}

// ───────────────────────── Karşılama ─────────────────────────

function Welcome() {
  const { startTour, skipWelcome } = useOnboarding.getState()
  const user = useStore((s) => s.team.find((t) => t.id === s.settings.currentUserId))
  const navigate = useNavigate()

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && skipWelcome()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [skipWelcome])

  const points = [
    { icon: Bot, title: 'Ajan hazırlar', text: 'Vadesi geçen alacakları tarar, hatırlatma taslağı yazar, cevapları okur, banka hareketlerini eşleştirir.' },
    { icon: ClipboardCheck, title: 'Siz karar verirsiniz', text: 'Hiçbir mesaj onayınız olmadan gönderilmez. Her işlem denetim kaydına yazılır.' },
    { icon: ShieldCheck, title: 'Kurallar korur', text: 'Gönderim saati, sıklık sınırı, açık itiraz ve baskı içeren dil otomatik kontrol edilir.' },
  ]

  return createPortal(
    <div className="fixed inset-0 z-[90] flex items-end justify-center bg-night-950/60 p-0 sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-labelledby="welcome-title">
      <div className="w-full max-w-lg overflow-hidden rounded-t-2xl bg-white shadow-2xl animate-enter sm:rounded-2xl">
        <div className="bg-night-950 px-6 pb-6 pt-5 text-white">
          <div className="flex items-center justify-between">
            <Logo inverted />
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-2.5 py-1 text-[11px] font-medium text-brand-200 ring-1 ring-white/15">
              <FlaskConical className="h-3.5 w-3.5" aria-hidden /> Demo · örnek veri
            </span>
          </div>
          <h2 id="welcome-title" className="mt-5 text-xl font-semibold">Hoş geldiniz{user ? `, ${user.name.split(' ')[0]}` : ''}</h2>
          <p className="mt-1.5 text-sm leading-relaxed text-white/75">
            Arly, finans ekibinin tahsilat asistanıdır. Deneme Ambalaj A.Ş.’nin (hayali firma) 24 müşterisi ve son 6 aydaki faturalarıyla dolu bir demo sizi bekliyor.
          </p>
        </div>
        <ul className="space-y-3.5 px-6 py-5">
          {points.map(({ icon: Icon, title, text }) => (
            <li key={title} className="flex gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700"><Icon className="h-4.5 w-4.5" aria-hidden /></span>
              <span className="text-sm">
                <span className="block font-semibold text-slate-900">{title}</span>
                <span className="text-slate-600">{text}</span>
              </span>
            </li>
          ))}
        </ul>
        <div className="flex flex-col-reverse gap-2 border-t border-slate-100 bg-slate-50 px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
          <Button variant="ghost" onClick={skipWelcome}>Kendim keşfedeyim</Button>
          <Button variant="primary" iconRight={ArrowRight} onClick={() => { navigate('/'); startTour() }}>Turu başlat · 2 dakika</Button>
        </div>
      </div>
    </div>,
    document.body,
  )
}

// ───────────────────────── Rehberli tur ─────────────────────────

interface Rect { top: number; left: number; width: number; height: number }
const PAD = 8
const CARD_W = 360

/** Görünür ilk [data-tour=...] öğesi (masaüstü menü ile alt menü aynı adı taşır) */
function findTarget(id: string): HTMLElement | null {
  const all = document.querySelectorAll<HTMLElement>(`[data-tour="${id}"]`)
  for (const el of all) {
    const r = el.getBoundingClientRect()
    if (r.width > 0 && r.height > 0) return el
  }
  return null
}

function Tour({ step }: { step: number }) {
  const s = TOUR_STEPS[step]
  const { next, prev, endTour } = useOnboarding.getState()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  // Ölçüm hangi adıma aitse yalnızca o adımda kullanılır (adım değişirken eski konumda kart görünmez)
  const [measured, setMeasured] = useState<{ step: number; rect: Rect | null } | null>(null)
  const [vw, setVw] = useState(() => window.innerWidth)
  const cardRef = useRef<HTMLDivElement>(null)
  const isMobile = vw < 1024
  const ready = measured?.step === step
  const rect = ready ? measured.rect : null

  // Adımın ekranına git
  useEffect(() => {
    if (pathname !== s.path) navigate(s.path)
  }, [s.path, pathname, navigate])

  // Hedef ekran yüklenip yerleşince ölç: ekran açılmış, yükleniyor iskeleti kalkmış ve hedefin
  // konumu art arda üç ölçümde aynı kalmış olmalı (açılış animasyonu ve geç yüklenen içerik bitti).
  // Sonra da konum değişirse (kaydırma, yeniden boyutlanma) vurgu takip eder.
  useEffect(() => {
    if (pathname !== s.path) return
    let stable = 0
    let last = ''
    let scrolled = false
    let shown = false
    const started = Date.now()
    const timer = window.setInterval(() => {
      const loading = !!document.querySelector('main [aria-busy="true"]')
      if (!s.target) {
        if (!loading && !shown) {
          shown = true
          setMeasured({ step, rect: null })
        }
        return
      }
      const el = loading ? null : findTarget(s.target)
      if (!el) {
        if (!shown && Date.now() - started > 3000) {
          shown = true
          setMeasured({ step, rect: null }) // bulunamazsa kart ortada açılır
        }
        return
      }
      if (!scrolled) {
        const r0 = el.getBoundingClientRect()
        el.style.scrollMarginTop = '88px'
        el.scrollIntoView({ block: r0.height > window.innerHeight * 0.55 ? 'start' : 'center', behavior: 'instant' as ScrollBehavior })
        scrolled = true
        return
      }
      const r = el.getBoundingClientRect()
      const key = [r.top, r.left, r.width, r.height].map(Math.round).join(',')
      stable = key === last ? stable + 1 : 0
      last = key
      if (!shown && stable < 2) return
      if (!shown || stable === 0 || stable === 2) {
        shown = true
        setMeasured({ step, rect: { top: r.top, left: r.left, width: r.width, height: r.height } })
      }
    }, 100)
    return () => window.clearInterval(timer)
  }, [s.target, s.path, pathname, step])

  useEffect(() => {
    const onResize = () => setVw(window.innerWidth)
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') endTour(false)
      if (e.key === 'ArrowRight') next()
      if (e.key === 'ArrowLeft') prev()
    }
    window.addEventListener('resize', onResize)
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('resize', onResize)
      window.removeEventListener('keydown', onKey)
    }
  }, [next, prev, endTour])

  // Kartı her adımda odakla (klavye ve ekran okuyucu için)
  useEffect(() => {
    if (ready) cardRef.current?.focus()
  }, [ready, step])

  const place = useCallback((): CSSProperties => {
    if (isMobile || !rect) return {}
    const vh = window.innerHeight
    const right = rect.left + rect.width + PAD + 16
    const visibleTop = Math.max(rect.top, 80)
    if (right + CARD_W <= vw - 16) return { top: Math.min(Math.max(visibleTop, 80), vh - 300), left: right }
    const leftSide = rect.left - PAD - 16 - CARD_W
    if (leftSide >= 16) return { top: Math.min(Math.max(visibleTop, 80), vh - 300), left: leftSide }
    const below = rect.top + rect.height + PAD + 16
    if (below + 240 <= vh) return { top: below, left: Math.min(Math.max(rect.left, 16), vw - CARD_W - 16) }
    return { bottom: 24, right: 24 }
  }, [isMobile, rect, vw])

  const Icon = s.icon
  const last = step === TOUR_STEPS.length - 1
  const body = isMobile && s.mobileBody ? s.mobileBody : s.body
  const title = isMobile && s.mobileTitle ? s.mobileTitle : s.title
  const vh = typeof window !== 'undefined' ? window.innerHeight : 800
  // Telefonda vurgulanan öğe alttaysa kart üste açılır
  const sheetTop = isMobile && !!rect && rect.top + rect.height / 2 > vh / 2
  const pad = s.pad ?? PAD
  const spot = rect && {
    top: Math.max(rect.top - pad, 4),
    left: Math.max(rect.left - pad, pad ? 4 : 0),
    width: Math.min(rect.width + pad * 2, vw - 8),
    height: Math.min(rect.height + pad * 2, vh - Math.max(rect.top - pad, 4) - 4),
  }

  const card = (
    <div
      ref={cardRef}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-labelledby="tour-title"
      aria-describedby="tour-body"
      className={
        isMobile || !rect
          ? `fixed inset-x-3 ${sheetTop ? 'top-3' : 'bottom-3'} z-[92] mx-auto max-w-md rounded-2xl bg-white p-5 shadow-2xl outline-none ${rect || isMobile ? '' : 'sm:inset-x-auto sm:bottom-auto sm:left-1/2 sm:top-1/2 sm:w-[420px] sm:-translate-x-1/2 sm:-translate-y-1/2'}`
          : 'fixed z-[92] w-[360px] rounded-2xl bg-white p-5 shadow-2xl outline-none'
      }
      style={place()}
    >
      <div className="flex items-start justify-between gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-500 text-white"><Icon className="h-5 w-5" aria-hidden /></span>
        <button type="button" onClick={() => endTour(false)} className="-mr-1 -mt-1 rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600" aria-label="Turu kapat">
          <X className="h-4 w-4" />
        </button>
      </div>
      <p className="mt-3 text-[11px] font-semibold uppercase tracking-wide text-brand-600">Adım {step + 1} / {TOUR_STEPS.length}</p>
      <h2 id="tour-title" className="mt-0.5 text-base font-semibold text-slate-900">{title}</h2>
      <p id="tour-body" className="mt-1.5 text-sm leading-relaxed text-slate-600">{body}</p>
      <div className="mt-4 flex items-center justify-between gap-2">
        <div className="flex gap-1" aria-hidden>
          {TOUR_STEPS.map((x, i) => (
            <span key={x.id} className={`h-1.5 rounded-full transition-all ${i === step ? 'w-5 bg-brand-500' : i < step ? 'w-1.5 bg-brand-300' : 'w-1.5 bg-slate-200'}`} />
          ))}
        </div>
        <div className="flex gap-2">
          {step > 0 && <Button size="sm" variant="ghost" icon={ArrowLeft} onClick={prev}>Geri</Button>}
          <Button size="sm" variant="primary" iconRight={last ? undefined : ArrowRight} onClick={next}>{last ? 'Başlayalım' : 'İleri'}</Button>
        </div>
      </div>
    </div>
  )

  return createPortal(
    <div className="fixed inset-0 z-[90]" aria-live="polite">
      {/* Tıklamaları tutan katman; vurgulanan alanın dışı kararır */}
      <div className="absolute inset-0" onClick={(e) => e.stopPropagation()} />
      {spot ? (
        <div
          className="pointer-events-none fixed rounded-2xl transition-all duration-300"
          style={{ ...spot, boxShadow: '0 0 0 3px #a577ff, 0 0 18px 4px rgba(165, 119, 255, 0.55), 0 0 0 9999px rgba(14, 7, 38, 0.62)' }}
          aria-hidden
        />
      ) : (
        <div className="absolute inset-0 bg-night-950/60" aria-hidden />
      )}
      {ready && card}
    </div>,
    document.body,
  )
}
