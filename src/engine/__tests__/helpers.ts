import type { Customer, Invoice } from '../../types'

let n = 0
export function inv(p: Partial<Invoice> & Pick<Invoice, 'issueDate' | 'dueDate' | 'amount'>): Invoice {
  n++
  return { id: `i${n}`, no: `EGE2026${String(n).padStart(6, '0')}`, customerId: 'c1', description: 'test', payments: [], ...p }
}

export function pay(date: string, amount: number) {
  return { id: `p-${date}-${amount}`, date, amount, method: 'havale' as const }
}

export const customer: Customer = {
  id: 'c1', code: '120.01.001', name: 'Deneme Ambalaj Gıda San. ve Tic. A.Ş.', shortName: 'Deneme Gıda', sector: 'Gıda',
  city: 'İzmir', taxNo: '1234567890', contactName: 'Ayşe Örnek', contactTitle: 'Muhasebe', phone: '0530 000 00 00',
  email: 'a@deneme.example', preferredChannel: 'whatsapp', creditLimit: 100_000, paymentTermDays: 30, assignedTo: 'u2',
  customerSince: '2020-01-01',
}

/** 18.12.2026 bir cuma */
export const TODAY = '2026-12-18'
