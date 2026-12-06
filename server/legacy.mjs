import { fail } from './validation.mjs'

export function readWeek(db, weekId) {
  const row = db.prepare('SELECT document FROM legacy_weeks WHERE week_id = ?').get(weekId)
  if (row) return JSON.parse(row.document)
  return {
    todayIndex: 0,
    completedSteps: {},
    parentApproved: {},
    requiredStatus: {},
    optionalStatus: {}
  }
}

export function patchWeek(db, weekId, body) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(weekId)) fail('Invalid week ID')
  const current = readWeek(db, weekId)
  const { field, key, value } = body
  if (field === 'todayIndex') {
    if (!Number.isInteger(value) || value < 0 || value > 6) fail('Invalid day index')
    current.todayIndex = value
  } else {
    if (!['completedSteps', 'parentApproved', 'requiredStatus', 'optionalStatus'].includes(field)) fail('Invalid field')
    if (typeof key !== 'string' || !/^[a-z0-9-]{1,120}$/i.test(key)) fail('Invalid key')
    if (field === 'requiredStatus') {
      if (value !== null && !['great', 'not-great', 'done', 'poor', 'not-done'].includes(value)) fail('Invalid weekly status')
    } else if (typeof value !== 'boolean' && value !== null) {
      fail('Expected a boolean')
    }
    if (value === null || value === false) delete current[field][key]
    else current[field][key] = value
  }
  db.prepare('INSERT INTO legacy_weeks(week_id, document) VALUES (?, ?) ON CONFLICT(week_id) DO UPDATE SET document = excluded.document').run(weekId, JSON.stringify(current))
  return current
}
