import { date, fail, integer } from './validation.mjs'

const DAY = 86400000

export function today() {
  const value = new Date()
  const y = value.getFullYear()
  const m = String(value.getMonth() + 1).padStart(2, '0')
  const d = String(value.getDate()).padStart(2, '0')
  return y + '-' + m + '-' + d
}

export function dayNumber(value) {
  return Date.parse(date(value) + 'T00:00:00Z') / DAY
}

export function fromDayNumber(number) {
  return new Date(number * DAY).toISOString().slice(0, 10)
}

export function addDays(value, amount) {
  return fromDayNumber(dayNumber(value) + amount)
}

export function dayOfWeek(value) {
  return new Date(dayNumber(value) * DAY).getUTCDay()
}

export function monday(value) {
  return addDays(value, -((dayOfWeek(value) + 6) % 7))
}

export function monthStart(value) {
  return date(value).slice(0, 7) + '-01'
}

export function monthEnd(value) {
  const first = new Date(monthStart(value) + 'T00:00:00Z')
  first.setUTCMonth(first.getUTCMonth() + 1)
  first.setUTCDate(0)
  return first.toISOString().slice(0, 10)
}

export function daysInRange(start, end, limit = 366) {
  const a = dayNumber(start)
  const b = dayNumber(end)
  if (b < a || b - a + 1 > limit) {
    fail('Date range must be between 1 and ' + limit + ' days')
  }
  const result = []
  for (let number = a; number <= b; number++) {
    result.push(fromDayNumber(number))
  }
  return result
}

export function rangeFromQuery(params, defaults = {}) {
  const start = date(params.get('start') || defaults.start || today(), 'Start date')
  const end = date(params.get('end') || defaults.end || addDays(start, 6), 'End date')
  daysInRange(start, end, defaults.limit || 366)
  return { start, end }
}

export function positiveLimit(value, fallback = 100, max = 1000) {
  if (value === null || value === undefined || value === '') return fallback
  if (!/^\d+$/.test(String(value))) fail('Limit must be a positive integer')
  return integer(Number(value), 'Limit', { min: 1, max })
}
