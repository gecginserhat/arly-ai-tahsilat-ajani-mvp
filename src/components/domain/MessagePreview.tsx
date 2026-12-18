import { CheckCheck, Mail } from 'lucide-react'
import type { Channel, Customer } from '../../types'

interface Props {
  channel: Channel
  subject?: string
  body: string
  customer: Customer
  sender: string
}

/** Mesajın müşteride nasıl görüneceğinin önizlemesi */
export function MessagePreview({ channel, subject, body, customer, sender }: Props) {
  if (channel === 'email') {
    return (
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white text-sm">
        <div className="space-y-1 border-b border-slate-100 bg-slate-50 px-4 py-3 text-xs text-slate-600">
          <p className="flex items-center gap-2"><Mail className="h-3.5 w-3.5 text-slate-400" aria-hidden /><span className="w-12 text-slate-400">Kimden</span> {sender} &lt;tahsilat@egeambalaj.example&gt;</p>
          <p className="flex items-center gap-2"><span className="w-[18px]" /><span className="w-12 text-slate-400">Kime</span> {customer.contactName} &lt;{customer.email}&gt;</p>
          <p className="flex items-center gap-2"><span className="w-[18px]" /><span className="w-12 text-slate-400">Konu</span> <span className="font-medium text-slate-900">{subject || '(konu yok)'}</span></p>
        </div>
        <div className="whitespace-pre-wrap px-4 py-4 leading-relaxed text-slate-800">{body}</div>
      </div>
    )
  }
  const wa = channel === 'whatsapp'
  return (
    <div
      className={`rounded-xl p-4 ${wa ? 'bg-[#efeae2]' : 'bg-slate-100'}`}
      style={wa ? { backgroundImage: 'radial-gradient(rgba(0,0,0,0.035) 1px, transparent 1px)', backgroundSize: '14px 14px' } : undefined}
    >
      <p className="mb-3 text-center text-[11px] text-slate-500">
        {wa ? 'WhatsApp Business' : 'SMS'} · {customer.contactName} · {customer.phone}
      </p>
      <div className="flex justify-end">
        <div className={`relative max-w-[85%] rounded-2xl rounded-tr-sm px-3.5 py-2.5 text-sm leading-relaxed shadow-sm ${wa ? 'bg-[#d9fdd3] text-slate-900' : 'bg-brand-600 text-white'}`}>
          <p className="whitespace-pre-wrap">{body}</p>
          <p className={`mt-1 flex items-center justify-end gap-1 text-[10px] ${wa ? 'text-slate-500' : 'text-brand-100'}`}>
            {new Date().toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })}
            {wa && <CheckCheck className="h-3 w-3 text-sky-500" aria-hidden />}
          </p>
        </div>
      </div>
      {!wa && <p className="mt-2 text-right text-[11px] text-slate-500">{body.length} karakter · {Math.max(1, Math.ceil(body.length / 153))} SMS</p>}
    </div>
  )
}
