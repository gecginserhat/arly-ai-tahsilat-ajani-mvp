import type { Invoice } from '../../types'

let n = 0
export function inv(p: Partial<Invoice> & Pick<Invoice, 'issueDate' | 'dueDate' | 'amount'>): Invoice {
  n++
  return { id: `i${n}`, no: `DNM2026${String(n).padStart(6, '0')}`, customerId: 'c1', description: 'test', payments: [], ...p }
}

export function pay(date: string, amount: number) {
  return { id: `p-${date}-${amount}`, date, amount, method: 'havale' as const }
}

export const customer = { name: 'Deneme Gıda' }

/** 18.12.2026 bir cuma */
export const TODAY = '2026-12-18'
