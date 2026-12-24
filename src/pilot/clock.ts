/** Pilot gerçek tarih ve saatle çalışır */
import { toISODate } from '../engine/dates'

export const now = (): Date => new Date()
export const today = (): string => toISODate(now())
