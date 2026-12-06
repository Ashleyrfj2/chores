import { test } from 'node:test'
import assert from 'node:assert/strict'
import { addDays, dayNumber, daysInRange, monday, monthEnd, rangeFromQuery } from '../server/dates.mjs'
import { normalizeSchedule, occursOn, occurrenceDates } from '../server/schedule.mjs'
import { date } from '../server/validation.mjs'

test('date validation rejects invalid leap days and malformed dates',()=>{
  assert.equal(date('2024-02-29'),'2024-02-29')
  assert.throws(()=>date('2025-02-29'))
  assert.throws(()=>date('2026-2-01'))
  assert.throws(()=>date('2026-04-31'))
})

test('calendar arithmetic works across leap days, month and year boundaries',()=>{
  assert.equal(addDays('2024-02-28',1),'2024-02-29')
  assert.equal(addDays('2024-02-29',1),'2024-03-01')
  assert.equal(addDays('2026-01-01',-1),'2025-12-31')
  assert.equal(monthEnd('2024-02-01'),'2024-02-29')
  assert.equal(monthEnd('2026-02-01'),'2026-02-28')
  assert.equal(monday('2026-01-04'),'2025-12-29')
  assert.equal(dayNumber('2024-03-10')-dayNumber('2024-03-09'),1)
})

test('date ranges are inclusive and limited',()=>{
  assert.deepEqual(daysInRange('2026-01-30','2026-02-02'),[
    '2026-01-30','2026-01-31','2026-02-01','2026-02-02'
  ])
  assert.throws(()=>daysInRange('2026-02-02','2026-02-01'))
  assert.throws(()=>daysInRange('2024-01-01','2026-01-01'))
})

test('one-time schedules occur only on their start date',()=>{
  const schedule=normalizeSchedule({frequency:'once',start:'2026-01-05'})
  assert.equal(occursOn(schedule,'2026-01-04'),false)
  assert.equal(occursOn(schedule,'2026-01-05'),true)
  assert.equal(occursOn(schedule,'2026-01-06'),false)
})

test('daily schedule respects interval and end date',()=>{
  const schedule=normalizeSchedule({
    frequency:'daily',
    start:'2026-01-01',
    interval:3,
    end:'2026-01-08'
  })
  assert.deepEqual(occurrenceDates(schedule,'2025-12-30','2026-01-15'),[
    '2026-01-01','2026-01-04','2026-01-07'
  ])
})

test('weekly schedules anchor to Monday and support multiple days',()=>{
  const schedule=normalizeSchedule({
    frequency:'weekly',
    start:'2026-01-07',
    interval:2,
    weekdays:[1,3,1]
  })
  assert.deepEqual(schedule.weekdays,[1,3])
  assert.deepEqual(occurrenceDates(schedule,'2026-01-01','2026-01-25'),[
    '2026-01-07','2026-01-19','2026-01-21'
  ])
})

test('weekly schedule defaults to the start weekday',()=>{
  const schedule=normalizeSchedule({frequency:'weekly',start:'2026-01-08'})
  assert.deepEqual(schedule.weekdays,[4])
  assert.equal(occursOn(schedule,'2026-01-15'),true)
  assert.equal(occursOn(schedule,'2026-01-16'),false)
})

test('monthly recurrence clamps or skips short months by preference',()=>{
  const clamped=normalizeSchedule({
    frequency:'monthly',start:'2026-01-31',monthDay:31,clampMonthEnd:true
  })
  assert.deepEqual(occurrenceDates(clamped,'2026-01-01','2026-04-30'),[
    '2026-01-31','2026-02-28','2026-03-31','2026-04-30'
  ])
  const strict={...clamped,clampMonthEnd:false}
  assert.deepEqual(occurrenceDates(strict,'2026-01-01','2026-04-30'),[
    '2026-01-31','2026-03-31'
  ])
})

test('monthly interval counts month boundaries rather than elapsed days',()=>{
  const schedule=normalizeSchedule({
    frequency:'monthly',start:'2025-12-15',interval:2,monthDay:15
  })
  assert.deepEqual(occurrenceDates(schedule,'2025-12-01','2026-06-30'),[
    '2025-12-15','2026-02-15','2026-04-15','2026-06-15'
  ])
})

test('invalid recurrence rules are rejected',()=>{
  const base={frequency:'daily',start:'2026-01-01'}
  for(const change of [
    {interval:0},
    {interval:53},
    {frequency:'hourly'},
    {end:'2025-12-31'},
    {weekdays:[7]},
    {monthDay:32}
  ]) {
    assert.throws(()=>normalizeSchedule({...base,...change}))
  }
})

test('query ranges reject invalid dates and oversized ranges',()=>{
  assert.deepEqual(rangeFromQuery(new URLSearchParams('start=2026-01-02')),{
    start:'2026-01-02',
    end:'2026-01-08'
  })
  assert.throws(()=>rangeFromQuery(new URLSearchParams('start=2026-02-30')))
  assert.throws(()=>rangeFromQuery(new URLSearchParams('start=2024-01-01&end=2026-01-01')))
})
