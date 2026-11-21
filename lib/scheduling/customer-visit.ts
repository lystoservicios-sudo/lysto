import { TIME_WINDOWS } from '../domain/constants'
import { SCHEDULING_TIMEZONE } from './availability'

const HOUR_MS = 60 * 60 * 1000
const DAY_MS = 24 * HOUR_MS
const MINIMUM_NOTICE_MS = 30 * HOUR_MS
const dateFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: SCHEDULING_TIMEZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit'
})

function localDate(timestamp: number) {
  const parts = Object.fromEntries(
    dateFormatter.formatToParts(timestamp).map(({ type, value }) => [type, value])
  )
  return `${parts.year}-${parts.month}-${parts.day}`
}

export function visitWindowStartsAt(date: string, timeWindow: string) {
  return `${date}T${timeWindow.slice(0, 5)}:00-03:00`
}

export function isCustomerVisitWindowAvailable(startsAt: string, now: Date) {
  return Date.parse(startsAt) >= now.getTime() + MINIMUM_NOTICE_MS
}

export function getCustomerVisitWindows(date: string, now: Date) {
  if (!date) return []
  return TIME_WINDOWS.filter((timeWindow) =>
    isCustomerVisitWindowAvailable(visitWindowStartsAt(date, timeWindow), now)
  )
}

export function getCustomerVisitDates(now: Date) {
  const tomorrow = localDate(now.getTime() + DAY_MS)
  const cutoff = now.getTime() + MINIMUM_NOTICE_MS
  const cutoffDate = localDate(cutoff)
  const earliestDate = getCustomerVisitWindows(cutoffDate, now).length
    ? cutoffDate
    : localDate(cutoff + DAY_MS)
  return { tomorrow, earliestDate }
}
