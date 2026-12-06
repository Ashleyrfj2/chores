import { boolean, choice, date, fail, integer, list, object } from './validation.mjs'
import { dayNumber, dayOfWeek, monday, daysInRange, monthEnd } from './dates.mjs'

export const frequencies = ['once', 'daily', 'weekly', 'monthly']

export function normalizeSchedule(value) {
  const input = object(value, 'Schedule')
  const frequency = choice(input.frequency, 'Frequency', frequencies, 'daily')
  const start = date(input.start, 'Schedule start')
  const end = input.end ? date(input.end, 'Schedule end') : null
  if (end && end < start) fail('Schedule end precedes start')
  const interval = integer(input.interval, 'Interval', { min: 1, max: 52, fallback: 1 })
  let weekdays = list(input.weekdays || [], 'Weekdays', 7).map(value =>
    integer(value, 'Weekday', { min: 0, max: 6 })
  )
  weekdays = [...new Set(weekdays)].sort((a,b) => a-b)
  if (frequency === 'weekly' && !weekdays.length) weekdays = [dayOfWeek(start)]
  const monthDay = integer(input.monthDay, 'Day of month', {
    min: 1,
    max: 31,
    fallback: Number(start.slice(8))
  })
  return {
    frequency,
    start,
    end,
    interval,
    weekdays,
    monthDay,
    clampMonthEnd: boolean(input.clampMonthEnd, 'Clamp to month end', true)
  }
}

function monthIndex(value) {
  return Number(value.slice(0,4)) * 12 + Number(value.slice(5,7)) - 1
}

export function occursOn(schedule, value) {
  const candidate = date(value)
  if (candidate < schedule.start || (schedule.end && candidate > schedule.end)) return false
  const offset = dayNumber(candidate) - dayNumber(schedule.start)
  switch (schedule.frequency) {
    case 'once':
      return offset === 0
    case 'daily':
      return offset % schedule.interval === 0
    case 'weekly': {
      const weekOffset = (dayNumber(monday(candidate)) - dayNumber(monday(schedule.start))) / 7
      return weekOffset % schedule.interval === 0 && schedule.weekdays.includes(dayOfWeek(candidate))
    }
    case 'monthly': {
      const offsetMonths = monthIndex(candidate) - monthIndex(schedule.start)
      if (offsetMonths % schedule.interval !== 0) return false
      const maxDay = Number(monthEnd(candidate).slice(8))
      const desired = schedule.monthDay || Number(schedule.start.slice(8))
      const expected = schedule.clampMonthEnd === false ? desired : Math.min(desired,maxDay)
      return Number(candidate.slice(8)) === expected
    }
    default:
      return false
  }
}

export function occurrenceDates(schedule, start, end) {
  return daysInRange(start,end).filter(value => occursOn(schedule,value))
}
