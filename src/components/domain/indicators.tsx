import { Mail, MessageCircle, MessageSquare, Phone } from 'lucide-react'
import type { ContactChannel, Segment } from '../../types'
import { Badge, type BadgeTone } from '../ui/Badge'

export const SEGMENT_TONE: Record<Segment, BadgeTone> = { A: 'success', B: 'info', C: 'warning', D: 'danger' }
const SEGMENT_TEXT: Record<Segment, string> = { A: 'Güvenilir', B: 'İzlenmeli', C: 'Riskli', D: 'Yüksek risk' }

export function SegmentBadge({ segment, withLabel = false }: { segment: Segment; withLabel?: boolean }) {
  return (
    <Badge tone={SEGMENT_TONE[segment]} title={`${segment} segmenti: ${SEGMENT_TEXT[segment]}`}>
      <span className="font-semibold">{segment}</span>
      {withLabel && <span className="font-normal">· {SEGMENT_TEXT[segment]}</span>}
    </Badge>
  )
}

export const CHANNEL_META: Record<ContactChannel, { label: string; icon: typeof Mail; cls: string }> = {
  whatsapp: { label: 'WhatsApp', icon: MessageCircle, cls: 'bg-emerald-50 text-emerald-700 ring-emerald-200' },
  email: { label: 'E-posta', icon: Mail, cls: 'bg-sky-50 text-sky-700 ring-sky-200' },
  sms: { label: 'SMS', icon: MessageSquare, cls: 'bg-violet-50 text-violet-700 ring-violet-200' },
  phone: { label: 'Telefon', icon: Phone, cls: 'bg-slate-100 text-slate-700 ring-slate-200' },
}

export function ChannelBadge({ channel, compact }: { channel: ContactChannel; compact?: boolean }) {
  const m = CHANNEL_META[channel]
  const Icon = m.icon
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${m.cls}`} title={m.label}>
      <Icon className="h-3 w-3" aria-hidden />
      {!compact && m.label}
    </span>
  )
}

/** 0–100 skor halkası; renk segmente göre */
export function ScoreRing({ score, segment, size = 44 }: { score: number; segment: Segment; size?: number }) {
  const r = (size - 6) / 2
  const c = 2 * Math.PI * r
  const color = { A: '#059669', B: '#0284c7', C: '#d97706', D: '#e11d48' }[segment]
  const track = { A: '#d1fae5', B: '#e0f2fe', C: '#fef3c7', D: '#ffe4e6' }[segment]
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }} title={`Ödeme skoru ${score}/100 · ${segment} segmenti`}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={track} strokeWidth="4" />
        <circle
          cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth="4" strokeLinecap="round"
          strokeDasharray={c} strokeDashoffset={c * (1 - score / 100)} style={{ transition: 'stroke-dashoffset .6s ease' }}
        />
      </svg>
      <span className="absolute inset-0 flex items-center justify-center text-xs font-semibold tabular text-slate-800">{score}</span>
    </div>
  )
}

/** Öncelik çubuğu (arama listesi) */
export function PriorityBar({ value }: { value: number }) {
  const tone = value >= 75 ? 'bg-rose-500' : value >= 55 ? 'bg-amber-500' : 'bg-brand-500'
  const track = value >= 75 ? 'bg-rose-100' : value >= 55 ? 'bg-amber-100' : 'bg-brand-100'
  return (
    <div className={`h-1.5 w-full overflow-hidden rounded-full ${track}`} role="meter" aria-valuenow={value} aria-valuemin={0} aria-valuemax={100} aria-label="Öncelik">
      <div className={`h-full rounded-full ${tone} transition-[width] duration-700`} style={{ width: `${value}%` }} />
    </div>
  )
}

/** Yüzde güven göstergesi */
export function ConfidenceMeter({ value }: { value: number }) {
  const pct = Math.round(value * 100)
  const tone = pct >= 80 ? 'bg-emerald-500' : pct >= 60 ? 'bg-amber-500' : 'bg-slate-400'
  return (
    <div className="flex items-center gap-2" title={`Ajanın güveni: %${pct}`}>
      <div className="h-1.5 w-16 overflow-hidden rounded-full bg-slate-100">
        <div className={`h-full rounded-full ${tone}`} style={{ width: `${pct}%` }} />
      </div>
      <span className="text-xs tabular text-slate-500">%{pct}</span>
    </div>
  )
}
