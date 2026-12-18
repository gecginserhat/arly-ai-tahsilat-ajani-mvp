import { CalendarClock, CircleCheck, Circle, ListTodo, Plus, Search, UserCog, Wallet } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { CustomerSelect } from '../components/domain/pickers'
import { SegmentBadge } from '../components/domain/indicators'
import { Avatar } from '../components/ui/Avatar'
import { Badge, type BadgeTone } from '../components/ui/Badge'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { EmptyState } from '../components/ui/EmptyState'
import { Field, inputCls } from '../components/ui/form'
import { Modal } from '../components/ui/Modal'
import { PageHeader } from '../components/ui/PageHeader'
import { Segmented } from '../components/ui/Segmented'
import { nextBusinessDay } from '../engine/dates'
import { formatDate, formatDayDistance, formatTL, formatTLCompact, plural } from '../lib/format'
import { todayISO, useCustomerMap, useInsights } from '../store/selectors'
import { toast } from '../store/toast'
import { useStore } from '../store/useStore'
import type { TaskType } from '../types'

const TASK_LABEL: Record<TaskType, string> = { arama: 'Arama', takip: 'Takip', itiraz: 'İtiraz', cek_senet: 'Çek/senet', mutabakat: 'Mutabakat', inceleme: 'İnceleme' }
const TASK_TONE: Record<TaskType, BadgeTone> = { arama: 'info', takip: 'warning', itiraz: 'violet', cek_senet: 'danger', mutabakat: 'brand', inceleme: 'neutral' }
type StatusFilter = 'acik' | 'tamamlandi' | 'tumu'
const selCls = inputCls.replace('w-full', 'w-auto')

export default function TeamPage() {
  const team = useStore((s) => s.team)
  const tasks = useStore((s) => s.tasks)
  const customers = useStore((s) => s.customers)
  const callLogs = useStore((s) => s.callLogs)
  const audit = useStore((s) => s.audit)
  const insights = useInsights()
  const customerMap = useCustomerMap()
  const today = todayISO()
  const [who, setWho] = useState('')
  const [status, setStatus] = useState<StatusFilter>('acik')
  const [type, setType] = useState<TaskType | ''>('')
  const [adding, setAdding] = useState(false)
  const [assignQ, setAssignQ] = useState('')

  const stats = useMemo(
    () =>
      new Map(
        team.map((m) => {
          const own = customers.filter((c) => c.assignedTo === m.id)
          const open = tasks.filter((t) => t.assigneeId === m.id && t.status === 'acik')
          return [m.id, {
            customers: own.length,
            portfolio: own.reduce((s, c) => s + (insights.get(c.id)?.open ?? 0), 0),
            overdue: own.reduce((s, c) => s + (insights.get(c.id)?.overdue ? 1 : 0), 0),
            openTasks: open.length,
            lateTasks: open.filter((t) => t.dueDate < today).length,
            callsToday: callLogs.filter((c) => c.byId === m.id && c.at.startsWith(today)).length,
            actionsToday: audit.filter((a) => a.actorId === m.id && a.at.startsWith(today)).length,
          }]
        }),
      ),
    [team, customers, tasks, insights, callLogs, audit, today],
  )

  const list = tasks
    .filter((t) => !who || t.assigneeId === who)
    .filter((t) => status === 'tumu' || t.status === status)
    .filter((t) => !type || t.type === type)
    .sort((a, b) => (a.status !== b.status ? (a.status === 'acik' ? -1 : 1) : a.dueDate < b.dueDate ? -1 : 1))
    .slice(0, 60)

  const assignList = customers
    .filter((c) => !assignQ || c.shortName.toLocaleLowerCase('tr').includes(assignQ.toLocaleLowerCase('tr')))
    .sort((a, b) => (insights.get(b.id)?.open ?? 0) - (insights.get(a.id)?.open ?? 0))

  return (
    <div className="space-y-5">
      <PageHeader title="Ekip ve görevler" description="Dört kişilik finans ekibinin portföyü ve iş yükü. Ajanın açtığı görevler (bozulan söz, karşılıksız çek, belirsiz cevap) sorumlu kişiye düşer." actions={<Button variant="primary" icon={Plus} onClick={() => setAdding(true)}>Görev ekle</Button>} />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4 stagger">
        {team.map((m) => {
          const s = stats.get(m.id)!
          const active = who === m.id
          return (
            <button key={m.id} type="button" onClick={() => setWho(active ? '' : m.id)} aria-pressed={active}
              className={`rounded-2xl border bg-white p-4 text-left shadow-[0_1px_2px_rgba(21,10,53,0.04)] transition hover:-translate-y-0.5 hover:shadow-md ${active ? 'border-brand-300 ring-2 ring-brand-100' : 'border-slate-200/80'}`}>
              <div className="flex items-center gap-3">
                <Avatar name={m.name} id={m.id} size="lg" />
                <div className="min-w-0">
                  <p className="truncate font-semibold text-slate-900">{m.name}</p>
                  <p className="truncate text-xs text-slate-500">{m.title}</p>
                </div>
              </div>
              <dl className="mt-4 grid grid-cols-3 gap-2 text-center">
                <div className="rounded-lg bg-slate-50 py-2"><dt className="text-[10.5px] text-slate-500">Müşteri</dt><dd className="font-semibold tabular text-slate-900">{s.customers}</dd></div>
                <div className="rounded-lg bg-slate-50 py-2"><dt className="text-[10.5px] text-slate-500">Açık görev</dt><dd className={`font-semibold tabular ${s.lateTasks ? 'text-rose-600' : 'text-slate-900'}`}>{s.openTasks}</dd></div>
                <div className="rounded-lg bg-slate-50 py-2"><dt className="text-[10.5px] text-slate-500">Bugün işlem</dt><dd className="font-semibold tabular text-slate-900">{s.actionsToday}</dd></div>
              </dl>
              <p className="mt-3 flex items-center gap-1.5 text-xs text-slate-500"><Wallet className="h-3.5 w-3.5" /> Portföy {formatTLCompact(s.portfolio)} · {s.overdue} müşteride gecikme</p>
              {s.lateTasks > 0 && <p className="mt-1 text-xs font-medium text-rose-600">{plural(s.lateTasks, 'görev')} gecikmiş</p>}
            </button>
          )
        })}
      </div>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_380px]">
        <Card flush>
          <div className="flex flex-col gap-3 border-b border-slate-100 p-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-50 text-brand-700"><ListTodo className="h-4 w-4" /></span>
              <div><h2 className="text-sm font-semibold text-slate-900">Görevler</h2><p className="text-xs text-slate-500">{who ? `${team.find((t) => t.id === who)?.name} · ` : 'Tüm ekip · '}{plural(list.length, 'görev')}</p></div>
            </div>
            <div className="flex flex-wrap gap-2">
              <Segmented size="sm" value={status} onChange={setStatus} ariaLabel="Görev durumu" options={[{ value: 'acik', label: 'Açık' }, { value: 'tamamlandi', label: 'Tamamlanan' }, { value: 'tumu', label: 'Tümü' }]} />
              <select value={type} onChange={(e) => setType(e.target.value as TaskType | '')} className={`${selCls} h-8 text-xs`} aria-label="Görev türü">
                <option value="">Tüm türler</option>
                {(Object.keys(TASK_LABEL) as TaskType[]).map((t) => <option key={t} value={t}>{TASK_LABEL[t]}</option>)}
              </select>
            </div>
          </div>
          {list.length === 0 ? <EmptyState icon={CircleCheck} title="Görev yok" description="Bu filtrede bekleyen iş bulunmuyor." /> : (
            <ul className="divide-y divide-slate-100">
              {list.map((t) => {
                const member = team.find((m) => m.id === t.assigneeId)
                const late = t.status === 'acik' && t.dueDate < today
                const done = t.status === 'tamamlandi'
                return (
                  <li key={t.id} className="flex items-start gap-3 px-4 py-3 hover:bg-slate-50/60">
                    <button type="button" onClick={() => { useStore.getState().toggleTask(t.id); if (!done) toast('Görev tamamlandı') }} className={`mt-0.5 shrink-0 rounded-full transition ${done ? 'text-emerald-500' : 'text-slate-300 hover:text-brand-500'}`} aria-label={done ? 'Görevi yeniden aç' : 'Görevi tamamla'}>
                      {done ? <CircleCheck className="h-5 w-5" /> : <Circle className="h-5 w-5" />}
                    </button>
                    <div className="min-w-0 flex-1">
                      <p className={`text-sm ${done ? 'text-slate-400 line-through' : 'text-slate-800'}`}>{t.title}</p>
                      <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-slate-500">
                        <Badge tone={TASK_TONE[t.type]}>{TASK_LABEL[t.type]}</Badge>
                        {t.customerId && <Link to={`/musteriler/${t.customerId}`} className="hover:text-brand-700">{customerMap.get(t.customerId)?.shortName}</Link>}
                        <span className={`flex items-center gap-1 ${late ? 'font-medium text-rose-600' : ''}`}><CalendarClock className="h-3 w-3" />{formatDate(t.dueDate)} · {formatDayDistance(t.dueDate, today)}</span>
                        <span className="text-slate-400">· {t.source}</span>
                      </div>
                    </div>
                    {member && <Avatar name={member.name} id={member.id} size="xs" />}
                  </li>
                )
              })}
            </ul>
          )}
        </Card>

        <Card title="Müşteri atamaları" subtitle="Sorumlu değişikliği denetim kaydına yazılır" icon={UserCog} bodyClassName="!pb-3">
          <div className="relative mb-3">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input value={assignQ} onChange={(e) => setAssignQ(e.target.value)} placeholder="Müşteri ara" className={`${inputCls} pl-9`} aria-label="Atama listesinde ara" />
          </div>
          <ul className="max-h-[520px] divide-y divide-slate-100 overflow-y-auto pr-1 scrollbar-thin">
            {assignList.map((c) => {
              const i = insights.get(c.id)!
              return (
                <li key={c.id} className="flex items-center gap-2 py-2">
                  <SegmentBadge segment={i.segment} />
                  <div className="min-w-0 flex-1">
                    <Link to={`/musteriler/${c.id}`} className="block truncate text-sm font-medium text-slate-800 hover:text-brand-700">{c.shortName}</Link>
                    <p className="text-[11px] tabular text-slate-400">{formatTL(i.open)}</p>
                  </div>
                  <select value={c.assignedTo} onChange={(e) => { useStore.getState().reassignCustomer(c.id, e.target.value); toast('Sorumlu değiştirildi', `${c.shortName} → ${team.find((m) => m.id === e.target.value)?.name}`) }} className={`${selCls} h-8 max-w-[150px] text-xs`} aria-label={`${c.shortName} sorumlusu`}>
                    {team.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
                  </select>
                </li>
              )
            })}
          </ul>
        </Card>
      </div>

      {adding && <AddTaskModal onClose={() => setAdding(false)} defaultAssignee={who} />}
    </div>
  )
}

function AddTaskModal({ onClose, defaultAssignee }: { onClose: () => void; defaultAssignee: string }) {
  const team = useStore((s) => s.team)
  const me = useStore((s) => s.settings.currentUserId)
  const [title, setTitle] = useState('')
  const [type, setType] = useState<TaskType>('arama')
  const [customerId, setCustomerId] = useState('')
  const [assigneeId, setAssigneeId] = useState(defaultAssignee || me)
  const [dueDate, setDueDate] = useState(nextBusinessDay(todayISO()))
  const save = () => {
    useStore.getState().addTask({ title: title.trim(), type, customerId: customerId || undefined, assigneeId, dueDate, source: 'Elle eklendi' })
    useStore.getState().log('Görev eklendi', 'Görev', title.trim())
    toast('Görev eklendi', `${team.find((m) => m.id === assigneeId)?.name} · ${formatDate(dueDate)}`)
    onClose()
  }
  return (
    <Modal open onClose={onClose} title="Yeni görev" footer={<><Button variant="ghost" onClick={onClose}>Vazgeç</Button><Button variant="primary" icon={Plus} onClick={save} disabled={title.trim().length < 3}>Ekle</Button></>}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Görev" className="sm:col-span-2"><input value={title} onChange={(e) => setTitle(e.target.value)} className={inputCls} placeholder="Örn. Kordonboyu'ndan ekstre mutabakatı iste" autoFocus /></Field>
        <Field label="Tür">
          <select value={type} onChange={(e) => setType(e.target.value as TaskType)} className={inputCls}>
            {(Object.keys(TASK_LABEL) as TaskType[]).map((t) => <option key={t} value={t}>{TASK_LABEL[t]}</option>)}
          </select>
        </Field>
        <Field label="Son tarih"><input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} className={inputCls} /></Field>
        <Field label="Sorumlu">
          <select value={assigneeId} onChange={(e) => setAssigneeId(e.target.value)} className={inputCls}>
            {team.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
          </select>
        </Field>
        <Field label="Müşteri (isteğe bağlı)"><CustomerSelect value={customerId} onChange={setCustomerId} placeholder="Müşteri yok" /></Field>
      </div>
    </Modal>
  )
}

